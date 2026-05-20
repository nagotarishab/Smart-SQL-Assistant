const { adminPool } = require('../../config/database');

/**
 * Service responsible for dynamically fetching and caching database schema metadata.
 */
class SchemaService {
  constructor() {
    this.schemaCache = null;
    this.lastFetched = null;
    // Cache duration in milliseconds (e.g., 1 hour)
    this.CACHE_DURATION_MS = 60 * 60 * 1000;
  }

  /**
   * Fetches schema metadata from information_schema and formats it into a compact text string
   * to serve as a context map for the LLM.
   */
  async getSchemaMap() {
    if (this.schemaCache && (Date.now() - this.lastFetched < this.CACHE_DURATION_MS)) {
      return this.schemaCache;
    }

    try {
      // 1. Fetch tables and columns
      const columnsQuery = `
        SELECT 
          table_name, 
          column_name, 
          data_type 
        FROM information_schema.columns 
        WHERE table_schema = 'public' 
        ORDER BY table_name, ordinal_position;
      `;
      const columnsResult = await adminPool.query(columnsQuery);

      // 2. Fetch primary and foreign keys
      const keysQuery = `
        SELECT
            tc.table_name,
            kcu.column_name,
            tc.constraint_type,
            ccu.table_name AS foreign_table_name,
            ccu.column_name AS foreign_column_name
        FROM 
            information_schema.table_constraints AS tc
            JOIN information_schema.key_column_usage AS kcu
              ON tc.constraint_name = kcu.constraint_name
              AND tc.table_schema = kcu.table_schema
            LEFT JOIN information_schema.constraint_column_usage AS ccu
              ON ccu.constraint_name = tc.constraint_name
              AND ccu.table_schema = tc.table_schema
        WHERE tc.table_schema = 'public'
          AND tc.constraint_type IN ('PRIMARY KEY', 'FOREIGN KEY');
      `;
      const keysResult = await adminPool.query(keysQuery);

      // 3. Process and format into a compact map
      const tables = {};
      
      // Initialize tables and columns
      columnsResult.rows.forEach(row => {
        if (!tables[row.table_name]) {
          tables[row.table_name] = {
            columns: [],
            primaryKeys: [],
            foreignKeys: []
          };
        }
        tables[row.table_name].columns.push(`${row.column_name} (${row.data_type})`);
      });

      // Attach keys
      keysResult.rows.forEach(row => {
        if (tables[row.table_name]) {
          if (row.constraint_type === 'PRIMARY KEY') {
            tables[row.table_name].primaryKeys.push(row.column_name);
          } else if (row.constraint_type === 'FOREIGN KEY') {
            tables[row.table_name].foreignKeys.push(
              `${row.column_name} -> ${row.foreign_table_name}(${row.foreign_column_name})`
            );
          }
        }
      });

      // 4. Generate compact text representation
      let schemaText = "Database Schema Map:\\n";
      for (const [tableName, details] of Object.entries(tables)) {
        schemaText += `Table: ${tableName}\\n`;
        schemaText += `  Columns: ${details.columns.join(', ')}\\n`;
        if (details.primaryKeys.length > 0) {
          schemaText += `  Primary Keys: ${details.primaryKeys.join(', ')}\\n`;
        }
        if (details.foreignKeys.length > 0) {
          schemaText += `  Foreign Keys: ${details.foreignKeys.join(', ')}\\n`;
        }
        schemaText += "\\n";
      }

      this.schemaCache = schemaText.trim();
      this.lastFetched = Date.now();

      return this.schemaCache;
    } catch (error) {
      console.error('Error fetching schema map:', error);
      throw new Error('Failed to generate schema map.');
    }
  }
}

// Export as a singleton
module.exports = new SchemaService();
