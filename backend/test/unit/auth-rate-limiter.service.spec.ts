import { HttpException, HttpStatus } from '@nestjs/common';
import { AuthRateLimiterService } from '../../src/auth/auth-rate-limiter.service';

describe('AuthRateLimiterService', () => {
  it('blocks after max attempts within configured window', async () => {
    const configService = {
      get: (key: string, defaultValue?: number) => {
        if (key === 'AUTH_LOGIN_RATE_LIMIT_WINDOW_SECONDS') return 60;
        if (key === 'AUTH_LOGIN_RATE_LIMIT_MAX_ATTEMPTS') return 2;
        return defaultValue;
      },
    };

    let attempts = 0;

    const metricsService = {
      incrementAuthLogin: jest.fn(),
      trackRateLimiterMode: jest.fn(),
    };

    const rateLimitStore = {
      consume: jest.fn(async () => {
        attempts += 1;
        return {
          allowed: attempts <= 2,
          attempts,
        };
      }),
      getMode: () => 'local' as const,
    };

    const service = new AuthRateLimiterService(
      configService as never,
      metricsService as never,
      rateLimitStore as never,
    );

    await service.assertLoginAllowed({ ipAddress: '10.0.0.1', email: 'admin@x.local' });
    await service.assertLoginAllowed({ ipAddress: '10.0.0.1', email: 'admin@x.local' });

    let thrown: unknown;
    try {
      await service.assertLoginAllowed({ ipAddress: '10.0.0.1', email: 'admin@x.local' });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(HttpException);
    expect((thrown as HttpException).getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);

    expect(metricsService.incrementAuthLogin).toHaveBeenCalledWith('rate_limited');
    expect(metricsService.trackRateLimiterMode).toHaveBeenCalledWith('local');
  });
});
