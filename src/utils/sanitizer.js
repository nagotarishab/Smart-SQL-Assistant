/**
 * Utility for basic sanitization and security checks on incoming user inputs.
 */
class Sanitizer {
  /**
   * Sanitizes natural language input before sending to LLM.
   * @param {string} input - The raw user input.
   * @returns {string} - The sanitized input.
   * @throws {Error} - If input is deemed malicious or exceeds limits.
   */
  static sanitizeInput(input) {
    if (!input || typeof input !== 'string') {
      throw new Error('Input must be a valid string.');
    }

    let sanitized = input.trim();

    // Limit input length to prevent DOS via massive prompts
    if (sanitized.length > 500) {
      throw new Error('Input is too long. Please keep queries under 500 characters.');
    }

    // Basic check for obvious SQL injection attempts in the natural language itself.
    // While the LLM handles translation, preventing direct SQL injection commands 
    // reduces the risk of the LLM echoing them back.
    const forbiddenPatterns = [
      /DROP\\s+TABLE/i,
      /DELETE\\s+FROM/i,
      /UPDATE\\s+.*\\s+SET/i,
      /INSERT\\s+INTO/i,
      /TRUNCATE\\s+TABLE/i,
      /GRANT\\s+ALL/i,
      /REVOKE\\s+ALL/i
    ];

    for (const pattern of forbiddenPatterns) {
      if (pattern.test(sanitized)) {
        throw new Error('INJECTION_ATTACK_REJECTED: Malicious SQL patterns detected in input.');
      }
    }

    // Return the clean string
    return sanitized;
  }
}

module.exports = Sanitizer;
