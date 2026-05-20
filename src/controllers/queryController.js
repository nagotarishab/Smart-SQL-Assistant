const { readOnlyPool } = require('../../config/database');
const schemaService = require('../services/schemaService');
const llmService = require('../services/llmService');
const telemetryService = require('../services/telemetryService');
const Sanitizer = require('../utils/sanitizer');

/**
 * Orchestrates the input -> LLM -> DB -> Response flow, 
 * including the Auto-Correction (healing) loop.
 */
class QueryController {
  async handleQuery(req, res) {
    const startTime = Date.now();
    let { query } = req.body;
    
    const telemetryData = {
      natural_language_query: query,
      generated_sql: '',
      llm_latency_ms: 0,
      db_latency_ms: 0,
      tokens_used: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
      status: 'UNKNOWN'
    };

    try {
      // 1. Sanitize Input
      query = Sanitizer.sanitizeInput(query);
    } catch (error) {
      telemetryData.status = 'INJECTION_ATTACK_REJECTED';
      await telemetryService.logMetrics(telemetryData);
      return res.status(400).json({ error: error.message });
    }

    try {
      // 2. Fetch Schema Map
      const schemaMap = await schemaService.getSchemaMap();

      // 3. First attempt: Translate NL to SQL
      let llmStart = Date.now();
      let translationResult = await llmService.translateToSQL(query, schemaMap);
      telemetryData.llm_latency_ms += (Date.now() - llmStart);
      
      let generatedSql = translationResult.sql;
      telemetryData.generated_sql = generatedSql;
      this._accumulateTokens(telemetryData.tokens_used, translationResult.usage);

      let dbResult;
      let dbStart = Date.now();
      
      try {
        // 4. Attempt to execute using Read-Only Pool
        dbResult = await readOnlyPool.query(generatedSql);
        telemetryData.db_latency_ms += (Date.now() - dbStart);
        telemetryData.status = 'SUCCESS';

      } catch (dbError) {
        telemetryData.db_latency_ms += (Date.now() - dbStart);
        
        // 5. The Auto-Correction Loop (Heal Phase)
        console.warn(`[Auto-Correction] DB Error detected: ${dbError.message}. Initiating heal loop...`);
        
        llmStart = Date.now();
        translationResult = await llmService.healQuery(query, generatedSql, dbError.message, schemaMap);
        telemetryData.llm_latency_ms += (Date.now() - llmStart);
        
        generatedSql = translationResult.sql;
        telemetryData.generated_sql = generatedSql; // Update to the healed SQL
        this._accumulateTokens(telemetryData.tokens_used, translationResult.usage);

        dbStart = Date.now();
        try {
          // Attempt to execute the healed SQL
          dbResult = await readOnlyPool.query(generatedSql);
          telemetryData.db_latency_ms += (Date.now() - dbStart);
          telemetryData.status = 'HEALED_IN_RETRY';
        } catch (healError) {
          telemetryData.db_latency_ms += (Date.now() - dbStart);
          telemetryData.status = 'SYNTAX_ERROR';
          
          // Log and bubble up failure
          await telemetryService.logMetrics(telemetryData);
          return res.status(500).json({
            error: 'Failed to execute query even after auto-correction.',
            details: healError.message,
            attemptedSql: generatedSql
          });
        }
      }

      // 6. Log success and return data
      await telemetryService.logMetrics(telemetryData);
      
      return res.status(200).json({
        sql: generatedSql,
        data: dbResult.rows,
        rowCount: dbResult.rowCount,
        metrics: {
          totalTimeMs: Date.now() - startTime,
          llmLatencyMs: telemetryData.llm_latency_ms,
          dbLatencyMs: telemetryData.db_latency_ms,
          status: telemetryData.status
        }
      });

    } catch (error) {
      console.error('Unhandled Orchestration Error:', error);
      telemetryData.status = 'ERROR';
      await telemetryService.logMetrics(telemetryData);
      return res.status(500).json({ error: 'An unexpected server error occurred.' });
    }
  }

  _accumulateTokens(target, usage) {
    if (usage) {
      target.prompt_tokens += (usage.promptTokens || 0);
      target.completion_tokens += (usage.completionTokens || 0);
      target.total_tokens += (usage.totalTokens || 0);
    }
  }
}

module.exports = new QueryController();
