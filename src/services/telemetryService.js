const fs = require('fs');
const path = require('path');

// Determine the path for the telemetry log file
const logFilePath = path.join(__dirname, '..', '..', 'telemetry.log');

/**
 * Service responsible for logging operational telemetry.
 * Logs are written in JSON Lines format to a local file.
 */
class TelemetryService {
  /**
   * Logs execution metrics for a single request.
   * 
   * @param {Object} data 
   * @param {string} data.natural_language_query - Original user string.
   * @param {string} data.generated_sql - The executed query string.
   * @param {number} data.llm_latency_ms - Time spent waiting for API.
   * @param {number} data.db_latency_ms - Time spent waiting for PostgreSQL.
   * @param {Object} data.tokens_used - Contains prompt_tokens, completion_tokens, etc.
   * @param {string} data.status - SUCCESS, SYNTAX_ERROR, INJECTION_ATTACK_REJECTED, HEALED_IN_RETRY
   */
  async logMetrics(data) {
    const logEntry = {
      timestamp: new Date().toISOString(),
      natural_language_query: data.natural_language_query || '',
      generated_sql: data.generated_sql || '',
      llm_latency_ms: data.llm_latency_ms || 0,
      db_latency_ms: data.db_latency_ms || 0,
      tokens_used: data.tokens_used || { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
      status: data.status || 'UNKNOWN'
    };

    const logString = JSON.stringify(logEntry) + '\\n';

    // Fire and forget writing to the log file (append mode)
    fs.appendFile(logFilePath, logString, (err) => {
      if (err) {
        console.error('Failed to write telemetry data:', err);
      }
    });
  }
}

module.exports = new TelemetryService();
