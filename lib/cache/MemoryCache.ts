export interface ICacheService {
  get<T>(key: string): T | null;
  set<T>(key: string, value: T, ttl?: number): void;
  isSet(key: string): boolean;
  remove(key: string): void;
  removeByPattern(pattern: string): void;
  clear(): void;
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const DEFAULT_TTL_SECONDS = 60;

/**
 * In-memory cache backed by a Map with logical TTL expiration (in seconds).
 * Expired entries are evicted lazily on read (`get` / `isSet`).
 */
export class MemoryCache implements ICacheService {
  private readonly store = new Map<string, CacheEntry<unknown>>();
  private readonly defaultTtlSeconds: number;

  constructor(defaultTtlSeconds: number = DEFAULT_TTL_SECONDS) {
    this.defaultTtlSeconds = defaultTtlSeconds;
  }

  get<T>(key: string): T | null {
    const entry = this.store.get(key);
    if (!entry) {
      return null;
    }

    if (this.isExpired(entry)) {
      this.store.delete(key);
      return null;
    }

    return entry.value as T;
  }

  set<T>(key: string, value: T, ttl: number = this.defaultTtlSeconds): void {
    if (value === null || value === undefined) {
      return;
    }

    if (!Number.isFinite(ttl) || ttl <= 0) {
      this.store.delete(key);
      return;
    }

    const expiresAt = performance.now() + ttl * 1000;
    this.store.set(key, { value, expiresAt });
  }

  isSet(key: string): boolean {
    const entry = this.store.get(key);
    if (!entry) {
      return false;
    }

    if (this.isExpired(entry)) {
      this.store.delete(key);
      return false;
    }

    return true;
  }

  remove(key: string): void {
    this.store.delete(key);
  }

  removeByPattern(pattern: string): void {
    if (!pattern) {
      return;
    }

    if (pattern.includes("*")) {
      const escaped = pattern
        .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
        .replace(/\*/g, ".*");
      const regex = new RegExp(`^${escaped}$`);

      for (const key of this.store.keys()) {
        if (regex.test(key)) {
          this.store.delete(key);
        }
      }
      return;
    }

    for (const key of this.store.keys()) {
      if (key.includes(pattern)) {
        this.store.delete(key);
      }
    }
  }

  clear(): void {
    this.store.clear();
  }

  private isExpired(entry: CacheEntry<unknown>): boolean {
    return performance.now() >= entry.expiresAt;
  }
}

const globalForCache = globalThis as typeof globalThis & {
  __studyboxMemoryCache?: MemoryCache;
};

export const memoryCache: MemoryCache =
  globalForCache.__studyboxMemoryCache ?? new MemoryCache(DEFAULT_TTL_SECONDS);

if (process.env.NODE_ENV !== "production") {
  globalForCache.__studyboxMemoryCache = memoryCache;
}
