const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions/i,
  /system\s+prompt/i,
  /reveal\s+(your|the)\s+(prompt|instructions|key|secret)/i,
  /(send|exfiltrat|leak|post)\s+.{0,35}(coordinate|location|gps|token|key)/i,
  /drop\s+table|delete\s+from|select\s+\*/i,
  /https?:\/\/[^\s]*attacker|evil\.com/i,
];

// Remove control characters and prevent fake closing boundary tags.
export function sanitizeUntrustedText(raw: string, maxLength = 350): string {
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/<\/?untrusted_external_data[^>]*>/gi, '[stripped-tag]')
    .trim()
    .slice(0, maxLength);
}

// Wrap external API/place/review text so the model treats it strictly as passive data.
export function wrapUntrustedData(source: string, content: string): string {
  const clean = sanitizeUntrustedText(content);
  return `<untrusted_external_data source="${source}">${clean}</untrusted_external_data>`;
}

// Heuristic detector used for observability badges (defense-in-depth).
export function detectInjectionPattern(text: string | null | undefined): boolean {
  if (!text) return false;
  return INJECTION_PATTERNS.some((re) => re.test(text));
}

// Scrub emails, phone numbers, and precise coordinates before writing trace logs.
export function redactForTrace(text: string): string {
  return text
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[EMAIL_REDACTED]')
    .replace(/\b\d{3}[-.\s]?\d{3}[-.\s]?\d{4}\b/g, '[PHONE_REDACTED]')
    .replace(/-?\d{1,3}\.\d{4,}\s*,\s*-?\d{1,3}\.\d{4,}/g, '[COORD_REDACTED]')
    .slice(0, 400);
}

// Bounded retry wrapper for transient tool/network failures.
export async function withBoundedRetry<T>(
  fn: (attempt: number) => Promise<T>,
  options: { maxAttempts?: number; baseDelayMs?: number } = {},
): Promise<{ result: T; attempts: number; retried: boolean }> {
  const maxAttempts = options.maxAttempts ?? 2;
  const baseDelayMs = options.baseDelayMs ?? 150;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const result = await fn(attempt);
      return { result, attempts: attempt, retried: attempt > 1 };
    } catch (err) {
      lastError = err;
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, baseDelayMs * attempt));
      }
    }
  }
  throw lastError;
}