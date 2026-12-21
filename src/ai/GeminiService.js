import { GEMINI_CONFIG } from '../config.js';

/**
 * Communication service for Gemini API with rate limiting,
 * session caching, exponential backoff, and offline fallback.
 */
export class GeminiService {
  constructor(fallbackTexts) {
    this._fallbackTexts = fallbackTexts;
    this._enabled = !!GEMINI_CONFIG.apiKey;
    this._cache = new Map();
    this._requestCount = 0;
    this._lastRequestTime = 0;
    this._consecutiveFailures = 0;
    this._disabled = false; // set to true after max retries exceeded
    this._fallbackCounter = 0; // sequential counter to avoid repeats
    this._lastFallbackText = null;

    if (!this._enabled) {
      console.log('[GeminiService] API key non configurata, uso testi di fallback');
    }
  }

  /**
   * Generate text via Gemini API or fallback.
   * @param {string} systemPrompt - Instruction prompt
   * @param {string} userPrompt - Context-specific prompt
   * @param {object} context - { sectionId, sectionProgress }
   * @returns {{ it: string, en: string } | null}
   */
  async generateText(systemPrompt, userPrompt, context) {
    const cacheKey = this._getCacheKey(context.sectionId, context.sectionProgress);

    // Check cache first
    if (this._cache.has(cacheKey)) {
      return this._cache.get(cacheKey);
    }

    // Try API if enabled
    if (this._enabled && !this._disabled) {
      const result = await this._callAPI(systemPrompt, userPrompt);
      if (result) {
        this._cache.set(cacheKey, result);
        return result;
      }
    }

    // Fallback
    return this._getFallback(context.sectionId, context.sectionProgress);
  }

  async _callAPI(systemPrompt, userPrompt) {
    // Rate limiting
    const now = Date.now();
    const timeSinceLastRequest = now - this._lastRequestTime;
    const minInterval = GEMINI_CONFIG.minRequestInterval *
      Math.pow(GEMINI_CONFIG.backoffMultiplier, this._consecutiveFailures);

    if (timeSinceLastRequest < minInterval) {
      return null;
    }

    // Max requests per session
    if (this._requestCount >= GEMINI_CONFIG.maxRequestsPerSession) {
      return null;
    }

    this._lastRequestTime = now;
    this._requestCount++;

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), GEMINI_CONFIG.requestTimeout);

      const response = await fetch(
        `${GEMINI_CONFIG.endpoint}?key=${GEMINI_CONFIG.apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [
              { role: 'user', parts: [{ text: systemPrompt + '\n\n' + userPrompt }] }
            ],
            generationConfig: {
              temperature: 0.9,
              maxOutputTokens: 100,
            },
          }),
        }
      );

      clearTimeout(timeout);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) throw new Error('Empty response');

      const parsed = this._parseResponse(text);
      if (parsed) {
        this._consecutiveFailures = 0;
        return parsed;
      }

      throw new Error('Failed to parse response');
    } catch (e) {
      this._consecutiveFailures++;
      console.warn(`[GeminiService] Request failed (${this._consecutiveFailures}/${GEMINI_CONFIG.maxRetries}):`, e.message);

      if (this._consecutiveFailures >= GEMINI_CONFIG.maxRetries) {
        this._disabled = true;
        console.warn('[GeminiService] Max retries reached, switching to fallback only');
      }

      return null;
    }
  }

  _parseResponse(text) {
    // Try JSON parse
    try {
      const trimmed = text.trim();
      // Extract JSON if wrapped in markdown code block
      const jsonMatch = trimmed.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const obj = JSON.parse(jsonMatch[0]);
        if (typeof obj.it === 'string' && typeof obj.en === 'string') {
          return {
            it: this._truncateWords(obj.it, 15),
            en: this._truncateWords(obj.en, 15),
          };
        }
      }
    } catch (e) {
      // JSON parse failed
    }

    // Try extracting quoted strings
    const itMatch = text.match(/"it"\s*:\s*"([^"]+)"/);
    const enMatch = text.match(/"en"\s*:\s*"([^"]+)"/);
    if (itMatch && enMatch) {
      return {
        it: this._truncateWords(itMatch[1], 15),
        en: this._truncateWords(enMatch[1], 15),
      };
    }

    return null;
  }

  _truncateWords(text, maxWords) {
    const words = text.split(/\s+/);
    if (words.length <= maxWords) return text;
    return words.slice(0, maxWords).join(' ');
  }

  _getCacheKey(sectionId, progress) {
    const bucket = Math.floor(progress * 10);
    return `${sectionId}_${bucket}`;
  }

  _getFallback(sectionId, progress) {
    const texts = this._fallbackTexts?.sections?.[sectionId];
    if (!texts || texts.length === 0) return null;

    // Sequential counter: never repeat the same text consecutively
    let text = texts[this._fallbackCounter % texts.length];
    this._fallbackCounter++;

    // If same as last, skip to next
    if (text === this._lastFallbackText && texts.length > 1) {
      text = texts[this._fallbackCounter % texts.length];
      this._fallbackCounter++;
    }

    this._lastFallbackText = text;
    return text;
  }
}
