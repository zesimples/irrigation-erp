import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { AppLoggerService } from '../observability/app-logger.service';

export type RateLimitStoreMode = 'local' | 'redis';

@Injectable()
export class RateLimitStoreService implements OnModuleDestroy {
  private readonly localStore = new Map<string, number[]>();
  private readonly redisPrefix: string;
  private readonly fallbackToLocal: boolean;
  private readonly mode: RateLimitStoreMode;
  private readonly redisClient?: Redis;
  private redisAvailable = false;

  constructor(
    private readonly configService: ConfigService,
    private readonly logger: AppLoggerService,
  ) {
    this.mode = this.configService.get<RateLimitStoreMode>('RATE_LIMIT_STORE', 'local');
    this.redisPrefix = this.configService.get<string>('RATE_LIMIT_REDIS_PREFIX', 'irlim');
    this.fallbackToLocal = this.configService.get<boolean>('RATE_LIMIT_REDIS_FALLBACK_LOCAL', true);

    if (this.mode === 'redis') {
      const redisUrl = this.configService.get<string>('RATE_LIMIT_REDIS_URL');
      if (!redisUrl) {
        if (!this.fallbackToLocal) {
          throw new Error('RATE_LIMIT_STORE=redis but RATE_LIMIT_REDIS_URL is missing');
        }

        this.logger.logWithMeta(
          'warn',
          'Redis limiter selected without URL, falling back to local in-memory store',
          undefined,
          RateLimitStoreService.name,
        );
        return;
      }

      this.redisClient = new Redis(redisUrl, {
        lazyConnect: true,
        maxRetriesPerRequest: 1,
        enableReadyCheck: true,
      });

      void this.redisClient
        .connect()
        .then(() => {
          this.redisAvailable = true;
          this.logger.logWithMeta(
            'log',
            'Redis rate limiter store connected',
            {
              redisPrefix: this.redisPrefix,
            },
            RateLimitStoreService.name,
          );
        })
        .catch((error) => {
          this.redisAvailable = false;
          this.logger.logWithMeta(
            'error',
            'Failed to connect Redis rate limiter store, using fallback mode',
            {
              error: error instanceof Error ? error.message : String(error),
            },
            RateLimitStoreService.name,
          );
        });
    }
  }

  getMode(): RateLimitStoreMode {
    if (this.mode === 'redis' && this.redisAvailable) {
      return 'redis';
    }

    return 'local';
  }

  async consume(input: {
    namespace: string;
    key: string;
    windowSeconds: number;
    maxAttempts: number;
  }): Promise<{ allowed: boolean; attempts: number }> {
    if (this.mode === 'redis' && this.redisClient && this.redisAvailable) {
      const redisKey = `${this.redisPrefix}:${input.namespace}:${input.key}`;

      const attempts = await this.redisClient.incr(redisKey);
      if (attempts === 1) {
        await this.redisClient.expire(redisKey, input.windowSeconds);
      }

      return {
        allowed: attempts <= input.maxAttempts,
        attempts,
      };
    }

    return this.consumeLocal(input);
  }

  private consumeLocal(input: {
    namespace: string;
    key: string;
    windowSeconds: number;
    maxAttempts: number;
  }): { allowed: boolean; attempts: number } {
    const now = Date.now();
    const ttlMs = input.windowSeconds * 1000;
    const compositeKey = `${input.namespace}:${input.key}`;

    const previous = this.localStore.get(compositeKey) ?? [];
    const recent = previous.filter((timestamp) => now - timestamp < ttlMs);
    recent.push(now);

    this.localStore.set(compositeKey, recent);

    for (const [storedKey, timestamps] of this.localStore.entries()) {
      const filtered = timestamps.filter((timestamp) => now - timestamp < ttlMs);
      if (filtered.length === 0) {
        this.localStore.delete(storedKey);
      } else {
        this.localStore.set(storedKey, filtered);
      }
    }

    return {
      allowed: recent.length <= input.maxAttempts,
      attempts: recent.length,
    };
  }

  async onModuleDestroy(): Promise<void> {
    if (this.redisClient) {
      await this.redisClient.quit();
    }
  }
}
