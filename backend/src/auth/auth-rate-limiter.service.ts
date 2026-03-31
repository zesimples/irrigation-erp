import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MetricsService } from '../observability/metrics.service';
import { RateLimitStoreService } from './rate-limit-store.service';

@Injectable()
export class AuthRateLimiterService {
  constructor(
    private readonly configService: ConfigService,
    private readonly metricsService: MetricsService,
    private readonly rateLimitStore: RateLimitStoreService,
  ) {}

  async assertLoginAllowed(input: { ipAddress: string; email: string }) {
    const response = await this.rateLimitStore.consume({
      namespace: 'auth:login',
      key: `${input.ipAddress}:${input.email.toLowerCase()}`,
      windowSeconds: this.configService.get<number>('AUTH_LOGIN_RATE_LIMIT_WINDOW_SECONDS', 60),
      maxAttempts: this.configService.get<number>('AUTH_LOGIN_RATE_LIMIT_MAX_ATTEMPTS', 12),
    });

    this.metricsService.trackRateLimiterMode(this.rateLimitStore.getMode());

    if (!response.allowed) {
      this.metricsService.incrementAuthLogin('rate_limited');
      throw new HttpException(
        'Too many login attempts. Please wait and try again.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  async assertTwoFactorAllowed(input: { ipAddress: string; challengeId: string }) {
    const response = await this.rateLimitStore.consume({
      namespace: 'auth:2fa-verify',
      key: `${input.ipAddress}:${input.challengeId}`,
      windowSeconds: this.configService.get<number>('AUTH_2FA_RATE_LIMIT_WINDOW_SECONDS', 300),
      maxAttempts: this.configService.get<number>('AUTH_2FA_RATE_LIMIT_MAX_ATTEMPTS', 10),
    });

    this.metricsService.trackRateLimiterMode(this.rateLimitStore.getMode());

    if (!response.allowed) {
      throw new HttpException(
        'Too many two-factor verification attempts. Please request a new sign-in challenge.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  async assertPasswordResetRequestAllowed(input: { ipAddress: string; email: string }) {
    const byIp = await this.rateLimitStore.consume({
      namespace: 'auth:password-reset-request:ip',
      key: input.ipAddress,
      windowSeconds: this.configService.get<number>(
        'PASSWORD_RESET_REQUEST_RATE_LIMIT_WINDOW_SECONDS',
        900,
      ),
      maxAttempts: this.configService.get<number>(
        'PASSWORD_RESET_REQUEST_RATE_LIMIT_MAX_ATTEMPTS',
        8,
      ),
    });

    const byAccount = await this.rateLimitStore.consume({
      namespace: 'auth:password-reset-request:email',
      key: input.email.toLowerCase(),
      windowSeconds: this.configService.get<number>(
        'PASSWORD_RESET_REQUEST_ACCOUNT_WINDOW_SECONDS',
        900,
      ),
      maxAttempts: this.configService.get<number>(
        'PASSWORD_RESET_REQUEST_ACCOUNT_MAX_ATTEMPTS',
        3,
      ),
    });

    this.metricsService.trackRateLimiterMode(this.rateLimitStore.getMode());

    if (!byIp.allowed || !byAccount.allowed) {
      throw new HttpException(
        'Too many password reset requests. Please wait before trying again.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  async assertPasswordResetConfirmAllowed(input: { ipAddress: string; tokenFingerprint: string }) {
    const response = await this.rateLimitStore.consume({
      namespace: 'auth:password-reset-confirm',
      key: `${input.ipAddress}:${input.tokenFingerprint}`,
      windowSeconds: this.configService.get<number>(
        'PASSWORD_RESET_CONFIRM_RATE_LIMIT_WINDOW_SECONDS',
        900,
      ),
      maxAttempts: this.configService.get<number>(
        'PASSWORD_RESET_CONFIRM_RATE_LIMIT_MAX_ATTEMPTS',
        12,
      ),
    });

    this.metricsService.trackRateLimiterMode(this.rateLimitStore.getMode());

    if (!response.allowed) {
      throw new HttpException(
        'Too many reset confirmation attempts. Please request a fresh reset link.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }
}
