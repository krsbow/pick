/**
 * Lightweight in-memory sliding-window rate limiter.
 * Works great on persistent Node.js hosts like Render; automatically prunes old entries
 * so memory stays tiny.
 */
interface Bucket {
  timestamps: number[];
}

const stores = new Map<string, Map<string, Bucket>>();
const MAX_KEYS_PER_STORE = 5000;

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
}

export function checkRateLimit(
  namespace: string,
  key: string,
  limit: number,
  windowMs: number,
): RateLimitResult {
  let store = stores.get(namespace);
  if (!store) {
    store = new Map();
    stores.set(namespace, store);
  }

  const now = Date.now();
  const cutoff = now - windowMs;

  // Periodic cleanup if many distinct IPs hit the server
  if (store.size > MAX_KEYS_PER_STORE) {
    for (const [k, b] of store) {
      const fresh = b.timestamps.filter((t) => t > cutoff);
      if (fresh.length === 0) store.delete(k);
      else b.timestamps = fresh;
    }
  }

  const bucket = store.get(key) ?? { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((t) => t > cutoff);

  if (bucket.timestamps.length >= limit) {
    const oldest = bucket.timestamps[0];
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    store.set(key, bucket);
    return { allowed: false, remaining: 0, retryAfterSec };
  }

  bucket.timestamps.push(now);
  store.set(key, bucket);
  return {
    allowed: true,
    remaining: Math.max(0, limit - bucket.timestamps.length),
    retryAfterSec: 0,
  };
}

/** Extracts the visitor IP safely behind Render, Cloudflare, or local dev proxies. */
export function getClientIp(headers: Headers): string {
  const cf = headers.get('cf-connecting-ip');
  if (cf) return cf.trim();
  const forwarded = headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  const real = headers.get('x-real-ip');
  if (real) return real.trim();
  return 'unknown';
}
