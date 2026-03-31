import { AuthService } from '../../src/auth/auth.service';

describe('AuthService password reset delivery', () => {
  function buildService() {
    const prisma = {
      user: {
        findUnique: jest.fn(),
      },
      passwordResetToken: {
        updateMany: jest.fn(async () => ({ count: 0 })),
        create: jest.fn(async () => ({ id: 'token-id' })),
      },
      $transaction: jest.fn(async (handler: (tx: any) => Promise<void>) => {
        await handler(prisma);
      }),
    };

    const jwtService = {
      decode: jest.fn(),
      verifyAsync: jest.fn(),
      signAsync: jest.fn(),
    };

    const configService = {
      get: (key: string, defaultValue?: unknown) => {
        const values: Record<string, unknown> = {
          JWT_ACCESS_TTL: '15m',
          JWT_REFRESH_TTL: '7d',
          AUTH_LOGIN_FAILURE_WINDOW_MINUTES: 15,
          AUTH_LOGIN_MAX_FAILED_ATTEMPTS: 5,
          AUTH_LOGIN_LOCKOUT_MINUTES: 15,
          AUTH_2FA_CHALLENGE_TTL_MINUTES: 5,
          PASSWORD_RESET_TOKEN_TTL_MINUTES: 30,
          AUTH_EXPOSE_RESET_TOKEN_IN_RESPONSE: true,
          APP_PUBLIC_URL: 'http://localhost:3001',
        };

        return values[key] ?? defaultValue;
      },
    };

    const secretsService = {
      getRequiredSecret: jest.fn((name: string) => {
        if (name === 'JWT_ACCESS_SECRET') return 'access-secret-value-access-secret-value';
        if (name === 'JWT_REFRESH_SECRET') return 'refresh-secret-value-refresh-secret-value';
        return 'secret';
      }),
    };

    const metricsService = {
      incrementAuthLogin: jest.fn(),
      incrementTwoFactorVerification: jest.fn(),
      incrementPasswordResetRequest: jest.fn(),
      incrementPasswordResetConfirm: jest.fn(),
      incrementEmailDelivery: jest.fn(),
      trackRateLimiterMode: jest.fn(),
    };

    const logger = {
      logWithMeta: jest.fn(),
    };

    const passwordPolicyService = {
      validateOrThrow: jest.fn(),
    };

    const twoFactorAuthService = {
      getStatus: jest.fn(),
      initiateEnrollment: jest.fn(),
      confirmEnrollment: jest.fn(),
      regenerateBackupCodes: jest.fn(),
      disableTwoFactor: jest.fn(),
      verifyLoginChallengeCode: jest.fn(),
    };

    const emailService = {
      send: jest.fn(async () => undefined),
      getProviderKind: jest.fn(() => 'local'),
    };

    const templates = {
      buildResetRequest: jest.fn(() => ({
        subject: 'reset subject',
        text: 'reset text',
        html: '<p>reset</p>',
      })),
      buildResetConfirmation: jest.fn(() => ({
        subject: 'confirm subject',
        text: 'confirm text',
        html: '<p>confirm</p>',
      })),
    };

    const service = new AuthService(
      prisma as never,
      jwtService as never,
      configService as never,
      secretsService as never,
      metricsService as never,
      logger as never,
      passwordPolicyService as never,
      twoFactorAuthService as never,
      emailService as never,
      templates as never,
    );

    return { service, prisma, emailService, metricsService };
  }

  it('returns generic response for unknown account and does not send email', async () => {
    const { service, prisma, emailService, metricsService } = buildService();
    prisma.user.findUnique.mockResolvedValue(null);

    const response = await service.requestPasswordReset('unknown@irri-erp.local', {
      ipAddress: '127.0.0.1',
    });

    expect(response.message).toMatch(/If the account exists/i);
    expect(emailService.send).not.toHaveBeenCalled();
    expect(metricsService.incrementPasswordResetRequest).toHaveBeenCalledWith('ignored');
  });

  it('issues token and sends reset email for active account', async () => {
    const { service, prisma, emailService, metricsService } = buildService();

    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      email: 'admin@irri-erp.local',
      fullName: 'Admin User',
      active: true,
    });

    const response = await service.requestPasswordReset('admin@irri-erp.local', {
      ipAddress: '127.0.0.1',
    });

    expect(response.message).toMatch(/If the account exists/i);
    expect(response.resetToken).toBeDefined();
    expect(emailService.send).toHaveBeenCalledTimes(1);
    expect(metricsService.incrementPasswordResetRequest).toHaveBeenCalledWith('issued');
  });
});
