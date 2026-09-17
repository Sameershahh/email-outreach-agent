import type { AIProvider } from "./provider";
import { GeminiProvider } from "./gemini";
import { GroqProvider } from "./groq";

let defaultProvider: AIProvider | null = null;

// Gemini-specific error patterns that should trigger fallback to Groq
const GEMINI_FALLBACK_ERRORS = [
  "quota",
  "rate limit",
  "429",
  "403",
  "401",
  "API key",
  "invalid",
  "timeout",
  "ECONNRESET",
  "ETIMEDOUT",
  "RESOURCE_EXHAUSTED",
  "PERMISSION_DENIED",
];

function isGeminiFallbackError(error: Error): boolean {
  const msg = (error?.message || "").toLowerCase();
  return GEMINI_FALLBACK_ERRORS.some(pattern => msg.includes(pattern.toLowerCase()));
}

/**
 * Get AI provider with Gemini primary + Groq fallback.
 * If apiKey is provided, uses that with Gemini.
 * If Gemini fails with quota/rate limit/timeout, falls back to Groq.
 */
export function getAIProvider(apiKey?: string, model?: string): AIProvider {
  const geminiKey = apiKey || process.env.GEMINI_API_KEY || "";
  const groqKey = process.env.GROQ_API_KEY || "";

  // If we have a Gemini key, create Gemini provider (with Groq fallback wrapping)
  if (geminiKey && geminiKey.trim().length > 0) {
    const geminiProvider = new GeminiProvider(geminiKey, model);
    
    // If we also have Groq key, wrap with fallback
    if (groqKey && groqKey.trim().length > 0) {
      const groqProvider = new GroqProvider(groqKey);
      return createFallbackProvider(geminiProvider, groqProvider, "Gemini", "Groq");
    }
    
    return geminiProvider;
  }

  // If no Gemini key but we have Groq key, use Groq directly
  if (groqKey && groqKey.trim().length > 0) {
    console.log('[AI] No GEMINI_API_KEY found. Using Groq as primary provider.');
    return new GroqProvider(groqKey);
  }

  throw new Error("No AI API keys configured. Set GEMINI_API_KEY or GROQ_API_KEY in .env to enable AI generation.");
}

/**
 * Create a fallback provider that tries primary first, then fallback on specific errors
 */
function createFallbackProvider(
  primary: AIProvider,
  fallback: AIProvider,
  primaryName: string,
  fallbackName: string
): AIProvider {
  return {
    async classifyLead(input) {
      try {
        return await primary.classifyLead(input);
      } catch (err: any) {
        if (isGeminiFallbackError(err)) {
          console.log(`[${primaryName}] Classification failed (${err.message}), falling back to ${fallbackName}`);
          return fallback.classifyLead(input);
        }
        throw err;
      }
    },

    async generateEmail(input) {
      try {
        return await primary.generateEmail(input);
      } catch (err: any) {
        if (isGeminiFallbackError(err)) {
          console.log(`[${primaryName}] Email generation failed (${err.message}), falling back to ${fallbackName}`);
          return fallback.generateEmail(input);
        }
        throw err;
      }
    },

    async classifyReply(input) {
      try {
        return await primary.classifyReply(input);
      } catch (err: any) {
        if (isGeminiFallbackError(err)) {
          console.log(`[${primaryName}] Reply classification failed (${err.message}), falling back to ${fallbackName}`);
          return fallback.classifyReply(input);
        }
        throw err;
      }
    },
  };
}

export function getDefaultAIProvider(): AIProvider {
  if (!defaultProvider) {
    defaultProvider = getAIProvider();
  }
  return defaultProvider;
}
