const { GoogleGenAI } = require('@google/genai');
require('dotenv').config();

// Initialize the Gemini SDK
// Note: We are using the correct @google/genai import based on our package.json.
// Fallback logic in case API key is missing during testing.
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || 'MOCK_API_KEY' });

class LLMService {
  constructor() {
    this.model = 'gemini-2.5-flash'; // Good balance of speed, cost, and coding ability
  }

  /**
   * Constructs the base system prompt including Persona, Business Logic, and Few-Shot Examples.
   */
  _buildSystemInstruction(schemaMap) {
    return `
You are a Senior PostgreSQL Database Administrator and an expert data analyst. 
Your sole purpose is to translate natural language questions into highly optimized, secure, and accurate PostgreSQL queries.

### CONSTRAINTS
1. Return ONLY the raw SQL query. 
2. Do NOT wrap the query in markdown blocks (no \`\`\`sql).
3. Do NOT provide any conversational fluff, explanations, or introductory text.
4. Use standard PostgreSQL syntax.

### DATABASE SCHEMA
${schemaMap}

### BUSINESS LOGIC DICTIONARY
- "active user": A user who has a last_login date within the last 30 days.
- "total revenue": The sum of order_items (quantity * unit_price) or sum of orders.total_amount for orders with status 'DELIVERED'.
- "best selling": Products ranked by the sum of quantity sold in order_items.

### FEW-SHOT EXAMPLES

Example 1:
User: "What is the email of the person who bought a 'Laptop Pro 15'?"
Response:
SELECT u.email FROM users u JOIN orders o ON u.user_id = o.user_id JOIN order_items oi ON o.order_id = oi.order_id JOIN products p ON oi.product_id = p.product_id WHERE p.name = 'Laptop Pro 15';

Example 2:
User: "Show me the top 3 best selling electronics categories."
Response:
SELECT p.name, SUM(oi.quantity) as total_sold FROM products p JOIN order_items oi ON p.product_id = oi.product_id WHERE p.category = 'Electronics' GROUP BY p.name ORDER BY total_sold DESC LIMIT 3;

Example 3:
User: "How many active users have never placed an order?"
Response:
SELECT COUNT(u.user_id) FROM users u LEFT JOIN orders o ON u.user_id = o.user_id WHERE u.last_login >= CURRENT_DATE - INTERVAL '30 days' AND o.order_id IS NULL;
`.trim();
  }

  /**
   * Translates a natural language query into SQL.
   */
  async translateToSQL(naturalLanguage, schemaMap) {
    const systemInstruction = this._buildSystemInstruction(schemaMap);
    
    try {
      const response = await ai.models.generateContent({
        model: this.model,
        contents: naturalLanguage,
        config: {
          systemInstruction: systemInstruction,
          temperature: 0.0, // Strict determinism for coding tasks
        }
      });
      
      let sql = response.text.trim();
      // Defensive parsing: in case the LLM disobeys and includes markdown
      sql = sql.replace(/^```sql\\n/i, '').replace(/\\n```$/i, '').trim();
      sql = sql.replace(/^```\\n/i, '').trim();
      
      return {
        sql,
        usage: {
          promptTokens: response.usageMetadata?.promptTokenCount || 0,
          completionTokens: response.usageMetadata?.candidatesTokenCount || 0,
          totalTokens: response.usageMetadata?.totalTokenCount || 0
        }
      };
    } catch (error) {
      console.error('LLM Translation Error:', error);
      throw new Error('Failed to translate query to SQL.');
    }
  }

  /**
   * The Auto-Correction Prompt. Used when the DB throws an error.
   */
  async healQuery(naturalLanguage, badSQL, errorMessage, schemaMap) {
    const systemInstruction = this._buildSystemInstruction(schemaMap);
    
    const prompt = `
You previously attempted to answer this question: "${naturalLanguage}"
You generated this SQL:
${badSQL}

However, PostgreSQL returned this execution error:
"${errorMessage}"

Please fix your mistake and return ONLY the corrected, raw PostgreSQL query. Do not include markdown formatting or explanations.
`.trim();

    try {
      const response = await ai.models.generateContent({
        model: this.model,
        contents: prompt,
        config: {
          systemInstruction: systemInstruction,
          temperature: 0.0,
        }
      });
      
      let sql = response.text.trim();
      sql = sql.replace(/^```sql\\n/i, '').replace(/\\n```$/i, '').trim();
      sql = sql.replace(/^```\\n/i, '').trim();
      
      return {
        sql,
        usage: {
          promptTokens: response.usageMetadata?.promptTokenCount || 0,
          completionTokens: response.usageMetadata?.candidatesTokenCount || 0,
          totalTokens: response.usageMetadata?.totalTokenCount || 0
        }
      };
    } catch (error) {
      console.error('LLM Healing Error:', error);
      throw new Error('Failed to heal SQL query.');
    }
  }
}

module.exports = new LLMService();
