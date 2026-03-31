import { RateLimitStoreService } from '../../src/auth/rate-limit-store.service';

describe('RateLimitStoreService', () => {
  it('enforces limits in local mode', async () => {
    const configService = {
      get: (key: string, defaultValue?: unknown) => {
        if (key === 'RATE_LIMIT_STORE') return 'local';
        if (key === 'RATE_LIMIT_REDIS_PREFIX') return 'test';
        if (key === 'RATE_LIMIT_REDIS_FALLBACK_LOCAL') return true;
        return defaultValue;
      },
    };

    const logger = {
      logWithMeta: jest.fn(),
    };

    const service = new RateLimitStoreService(configService as never, logger as never);

    const first = await service.consume({
      namespace: 'auth:test',
      key: '127.0.0.1',
      windowSeconds: 60,
      maxAttempts: 2,
    });

    const second = await service.consume({
      namespace: 'auth:test',
      key: '127.0.0.1',
      windowSeconds: 60,
      maxAttempts: 2,
    });

    const third = await service.consume({
      namespace: 'auth:test',
      key: '127.0.0.1',
      windowSeconds: 60,
      maxAttempts: 2,
    });

    expect(first.allowed).toBe(true);
    expect(second.allowed).toBe(true);
    expect(third.allowed).toBe(false);
    expect(service.getMode()).toBe('local');
  });

  it('falls back to local mode when redis is selected without url and fallback is enabled', () => {
    const configService = {
      get: (key: string, defaultValue?: unknown) => {
        if (key === 'RATE_LIMIT_STORE') return 'redis';
        if (key === 'RATE_LIMIT_REDIS_URL') return '';
        if (key === 'RATE_LIMIT_REDIS_PREFIX') return 'test';
        if (key === 'RATE_LIMIT_REDIS_FALLBACK_LOCAL') return true;
        return defaultValue;
      },
    };

    const logger = {
      logWithMeta: jest.fn(),
    };

    const service = new RateLimitStoreService(configService as never, logger as never);

    expect(service.getMode()).toBe('local');
    expect(logger.logWithMeta).toHaveBeenCalled();
  });
});
