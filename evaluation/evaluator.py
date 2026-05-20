import json
import os
import requests
import psycopg2
import pandas as pd
from dotenv import load_dotenv

# Load environment variables from ../.env
dotenv_path = os.path.join(os.path.dirname(__file__), '..', '.env')
load_dotenv(dotenv_path)

API_URL = "http://localhost:3000/api/query"

def get_db_connection():
    return psycopg2.connect(
        dbname=os.getenv("DB_NAME", "smart_sql_db"),
        user=os.getenv("READONLY_DB_USER", "app_readonly_user"),
        password=os.getenv("READONLY_DB_PASSWORD", "secure_readonly_password"),
        host=os.getenv("DB_HOST", "localhost"),
        port=os.getenv("DB_PORT", "5432")
    )

def run_evaluation():
    print("Starting Smart SQL Assistant Evaluation Pipeline...")
    
    suite_path = os.path.join(os.path.dirname(__file__), 'test_suite.json')
    with open(suite_path, 'r') as f:
        test_cases = json.load(f)

    total_cases = len(test_cases)
    matches = 0
    failures = []
    
    total_llm_latency = 0
    total_db_latency = 0
    api_calls = 0

    try:
        conn = get_db_connection()
    except Exception as e:
        print(f"Failed to connect to the database for golden queries: {e}")
        return

    for idx, case in enumerate(test_cases):
        print(f"\\n[{idx+1}/{total_cases}] Testing {case['tier'].upper()}: {case['prompt']}")
        
        # 1. Get Golden Data Matrix
        golden_sql = case['golden_sql']
        try:
            golden_df = pd.read_sql_query(golden_sql, conn)
            # Standardize for comparison
            golden_df = golden_df.fillna('').astype(str)
        except Exception as e:
            print(f"Error executing Golden SQL: {e}")
            continue

        # 2. Hit the API
        try:
            response = requests.post(API_URL, json={"query": case['prompt']}, timeout=30)
            if response.status_code != 200:
                failures.append({
                    "id": case['id'],
                    "reason": f"API Error {response.status_code}: {response.text}",
                    "prompt": case['prompt']
                })
                print(f" -> API FAILED")
                continue
                
            api_data = response.json()
            api_df = pd.DataFrame(api_data.get('data', []))
            
            # Standardize for comparison
            api_df = api_df.fillna('').astype(str)
            
            metrics = api_data.get('metrics', {})
            total_llm_latency += metrics.get('llmLatencyMs', 0)
            total_db_latency += metrics.get('dbLatencyMs', 0)
            api_calls += 1

        except Exception as e:
            failures.append({
                "id": case['id'],
                "reason": f"API Request Failed: {e}",
                "prompt": case['prompt']
            })
            print(f" -> API REQUEST ERROR")
            continue

        # 3. Compare Data Matrices
        # We compare shape first, then exact values (ignoring column order if possible, but exact match is stricter)
        try:
            if golden_df.shape != api_df.shape:
                raise ValueError(f"Shape mismatch: Golden {golden_df.shape} vs API {api_df.shape}")
                
            # For a highly robust comparison, we align columns and sort
            golden_df = golden_df.reindex(sorted(golden_df.columns), axis=1).sort_values(by=golden_df.columns.tolist()).reset_index(drop=True)
            if not api_df.empty:
                api_df = api_df.reindex(sorted(api_df.columns), axis=1).sort_values(by=api_df.columns.tolist()).reset_index(drop=True)
            
            # To handle column name mismatches from LLM aliases, we can just compare values if shape is identical
            if golden_df.values.tolist() == api_df.values.tolist():
                matches += 1
                print(f" -> MATCH (Success)")
            else:
                raise ValueError("Data values do not match.")
                
        except Exception as e:
            failures.append({
                "id": case['id'],
                "reason": f"Data Mismatch: {e}",
                "prompt": case['prompt'],
                "generated_sql": api_data.get('sql', 'N/A')
            })
            print(f" -> MISMATCH: {e}")

    conn.close()

    # 4. Output Summary Report
    print("\\n" + "="*50)
    print("EVALUATION SUMMARY")
    print("="*50)
    print(f"Total Test Cases: {total_cases}")
    
    accuracy = (matches / total_cases) * 100 if total_cases > 0 else 0
    print(f"Execution Data Accuracy: {matches}/{total_cases} ({accuracy:.2f}%)")
    
    if api_calls > 0:
        print(f"Average LLM Latency: {total_llm_latency / api_calls:.2f} ms")
        print(f"Average DB Latency: {total_db_latency / api_calls:.2f} ms")
        
    if failures:
        print("\\nFAILURE BREAKDOWN:")
        for f in failures:
            print(f" - [{f['id']}] {f['prompt']}")
            print(f"   Reason: {f['reason']}")
            if 'generated_sql' in f:
                print(f"   Generated SQL: {f['generated_sql']}")

if __name__ == "__main__":
    run_evaluation()
