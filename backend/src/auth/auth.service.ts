import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { TwoFactorMethod, User } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { randomBytes, randomUUID, createHash } from 'crypto';
import { StringValue } from 'ms';
import { AuthUser } from '../common/types/auth-user';
import { AccessTokenPayload } from '../common/types/auth-access-token';
import { EmailService } from '../notifications/email/email.service';
import { PasswordResetEmailTemplatesService } from '../notifications/email/templates/password-reset-email-templates.service';
import { MetricsService } from '../observability/metrics.service';
import { AppLoggerService } from '../observability/app-logger.service';
import { PrismaService } from '../prisma/prisma.service';
import { SecretsService } from '../secrets/secrets.service';
import { VerifyTwoFactorDto } from './dto/verify-two-factor.dto';
import { PasswordPolicyService } from './password-policy.service';
import { TwoFactorAuthService } from './two-factor-auth.service';

interface RefreshTokenPayload {
  sub: string;
  sid: string;
  jti: string;
  tokenVersion: number;
  type: 'refresh';
  iat?: number;
  exp?: number;
}

interface TwoFactorChallengePayload {
  sub: string;
  cid: string;
  jti: string;
  type: '2fa_challenge';
  iat?: number;
  exp?: number;
}

interface AuthRequestContext {
  ipAddress: string;
  userAgent?: string;
  requestId?: string;
}

const DUMMY_PASSWORD_HASH =
  '$2b$10$z2Mp5F8PwYBFvTo95OfzMeyiJl5J8sB71RJKVQ1BM8DT6vKrrf5fC';

@Injectable()
export class AuthService {
  private readonly accessSecret: string;
  private readonly refreshSecret: string;
  private readonly accessExpiresIn: StringValue | number;
  private readonly refreshExpiresIn: StringValue | number;

  private readonly failedLoginWindowMs: number;
  private readonly maxFailedLoginAttempts: number;
  private readonly lockoutMs: number;

  private readonly twoFactorChallengeTtlMinutes: number;

  private readonly passwordResetTokenTtlMinutes: number;
  private readonly exposeResetTokenInResponse: boolean;
  private readonly appPublicUrl: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly secretsService: SecretsService,
    private readonly metricsService: MetricsService,
    private readonly logger: AppLoggerService,
    private readonly passwordPolicyService: PasswordPolicyService,
    private readonly twoFactorAuthService: TwoFactorAuthService,
    private readonly emailService: EmailService,
    private readonly passwordResetEmailTemplates: PasswordResetEmailTemplatesService,
  ) {
    this.accessSecret = this.secretsService.getRequiredSecret('JWT_ACCESS_SECRET', {
      minLength: 24,
    });
    this.refreshSecret = this.secretsService.getRequiredSecret('JWT_REFRESH_SECRET', {
      minLength: 24,
    });
    this.accessExpiresIn =
      (this.configService.get<string>('JWT_ACCESS_TTL') as StringValue | undefined) ??
      '15m';
    this.refreshExpiresIn =
      (this.configService.get<string>('JWT_REFRESH_TTL') as StringValue | undefined) ??
      '7d';

    this.failedLoginWindowMs =
      this.configService.get<number>('AUTH_LOGIN_FAILURE_WINDOW_MINUTES', 15) * 60 * 1000;
    this.maxFailedLoginAttempts = this.configService.get<number>(
      'AUTH_LOGIN_MAX_FAILED_ATTEMPTS',
      5,
    );
    this.lockoutMs =
      this.configService.get<number>('AUTH_LOGIN_LOCKOUT_MINUTES', 15) * 60 * 1000;

    this.twoFactorChallengeTtlMinutes = this.configService.get<number>(
      'AUTH_2FA_CHALLENGE_TTL_MINUTES',
      5,
    );

    this.passwordResetTokenTtlMinutes = this.configService.get<number>(
      'PASSWORD_RESET_TOKEN_TTL_MINUTES',
      30,
    );
    this.exposeResetTokenInResponse = this.configService.get<boolean>(
      'AUTH_EXPOSE_RESET_TOKEN_IN_RESPONSE',
      false,
    );

    this.appPublicUrl = this.configService.get<string>('APP_PUBLIC_URL', 'http://localhost:3001');
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private decodeExpiry(token: string): Date {
    const decoded = this.jwtService.decode(token) as { exp?: number } | null;
    if (!decoded?.exp) {
      throw new UnauthorizedException('Token missing expiration');
    }

    return new Date(decoded.exp * 1000);
  }

  private isUserLocked(userRecord: Pick<User, 'lockedUntil'>): boolean {
    return Boolean(userRecord.lockedUntil && userRecord.lockedUntil > new Date());
  }

  private async registerFailedLogin(userRecord: Pick<
    User,
    'id' | 'failedLoginAttempts' | 'lastFailedLoginAt'
  >): Promise<{ locked: boolean }> {
    const now = new Date();
    const windowStart = new Date(now.getTime() - this.failedLoginWindowMs);

    const nextFailedCount =
      userRecord.lastFailedLoginAt && userRecord.lastFailedLoginAt >= windowStart
        ? userRecord.failedLoginAttempts + 1
        : 1;

    const lockoutUntil =
      nextFailedCount >= this.maxFailedLoginAttempts
        ? new Date(now.getTime() + this.lockoutMs)
        : null;

    await this.prisma.user.update({
      where: { id: userRecord.id },
      data: {
        failedLoginAttempts: nextFailedCount,
        lastFailedLoginAt: now,
        lockedUntil: lockoutUntil,
      },
    });

    return { locked: Boolean(lockoutUntil) };
  }

  private async resetFailedLoginState(
    userRecord: Pick<User, 'id' | 'failedLoginAttempts' | 'lockedUntil'>,
  ) {
    if (userRecord.failedLoginAttempts === 0 && !userRecord.lockedUntil) {
      return;
    }

    await this.prisma.user.update({
      where: { id: userRecord.id },
      data: {
        failedLoginAttempts: 0,
        lastFailedLoginAt: null,
        lockedUntil: null,
      },
    });
  }

  async getUserContext(userId: string): Promise<AuthUser | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        roles: {
          include: {
            role: {
              include: {
                permissions: {
                  include: { permission: true },
                },
              },
            },
          },
        },
      },
    });

    if (!user || !user.active) {
      return null;
    }

    const roleCodes = user.roles.map((x) => x.role.code);
    const permissionCodes = Array.from(
      new Set(user.roles.flatMap((x) => x.role.permissions.map((rp) => rp.permission.code))),
    );

    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      roles: roleCodes,
      permissions: permissionCodes,
      tokenVersion: user.tokenVersion,
    };
  }

  async validateAccessToken(token: string): Promise<AccessTokenPayload> {
    try {
      const payload = await this.jwtService.verifyAsync<AccessTokenPayload>(token, {
        secret: this.accessSecret,
      });

      if (payload.type !== 'access') {
        throw new UnauthorizedException('Invalid access token type');
      }

      return payload;
    } catch {
      throw new UnauthorizedException('Invalid or expired access token');
    }
  }

  private async verifyRefreshToken(token: string): Promise<RefreshTokenPayload> {
    try {
      const payload = await this.jwtService.verifyAsync<RefreshTokenPayload>(token, {
        secret: this.refreshSecret,
      });

      if (payload.type !== 'refresh') {
        throw new UnauthorizedException('Invalid refresh token type');
      }

      return payload;
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }
  }

  private async verifyChallengeToken(token: string): Promise<TwoFactorChallengePayload> {
    try {
      const payload = await this.jwtService.verifyAsync<TwoFactorChallengePayload>(token, {
        secret: this.accessSecret,
      });

      if (payload.type !== '2fa_challenge') {
        throw new UnauthorizedException('Invalid challenge token type');
      }

      return payload;
    } catch {
      throw new UnauthorizedException('Invalid or expired challenge token');
    }
  }

  private async issueTokenPair(user: AuthUser, sessionId: string) {
    const accessJti = randomUUID();
    const refreshJti = randomUUID();

    const accessPayload: AccessTokenPayload = {
      sub: user.id,
      jti: accessJti,
      tokenVersion: user.tokenVersion,
      type: 'access',
    };

    const refreshPayload: RefreshTokenPayload = {
      sub: user.id,
      sid: sessionId,
      jti: refreshJti,
      tokenVersion: user.tokenVersion,
      type: 'refresh',
    };

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(accessPayload, {
        secret: this.accessSecret,
        expiresIn: this.accessExpiresIn,
      }),
      this.jwtService.signAsync(refreshPayload, {
        secret: this.refreshSecret,
        expiresIn: this.refreshExpiresIn,
      }),
    ]);

    return { accessToken, refreshToken };
  }

  private async issueAuthenticatedSession(user: AuthUser) {
    const sessionId = randomUUID();
    const { accessToken, refreshToken } = await this.issueTokenPair(user, sessionId);

    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        sessionId,
        tokenHash: this.hashToken(refreshToken),
        expiresAt: this.decodeExpiry(refreshToken),
      },
    });

    return {
      tokenType: 'Bearer',
      accessToken,
      refreshToken,
      accessTtl: this.accessExpiresIn,
      refreshTtl: this.refreshExpiresIn,
      user,
      requiresTwoFactor: false,
    };
  }

  private async issueTwoFactorChallenge(input: {
    userId: string;
    method: TwoFactorMethod;
  }) {
    const challengeId = randomUUID();
    const challengePayload: TwoFactorChallengePayload = {
      sub: input.userId,
      cid: challengeId,
      jti: randomUUID(),
      type: '2fa_challenge',
    };

    const challengeToken = await this.jwtService.signAsync(challengePayload, {
      secret: this.accessSecret,
      expiresIn: `${this.twoFactorChallengeTtlMinutes}m` as StringValue,
    });

    await this.prisma.authTwoFactorChallenge.create({
      data: {
        id: challengeId,
        userId: input.userId,
        method: input.method,
        expiresAt: new Date(Date.now() + this.twoFactorChallengeTtlMinutes * 60 * 1000),
      },
    });

    this.metricsService.incrementAuthLogin('two_factor_required');

    return {
      requiresTwoFactor: true,
      challengeId,
      challengeToken,
      method: input.method,
      expiresInSeconds: this.twoFactorChallengeTtlMinutes * 60,
    };
  }

  async login(email: string, password: string, requestContext: AuthRequestContext) {
    const normalizedEmail = email.toLowerCase();

    const userRecord = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (userRecord && this.isUserLocked(userRecord)) {
      this.metricsService.incrementAuthLogin('locked');
      throw new HttpException(
        'Account temporarily locked due to repeated failed attempts.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    if (!userRecord || !userRecord.active) {
      await bcrypt.compare(password, DUMMY_PASSWORD_HASH);
      this.metricsService.incrementAuthLogin('failure');
      throw new UnauthorizedException('Invalid credentials');
    }

    const isValid = await bcrypt.compare(password, userRecord.passwordHash);
    if (!isValid) {
      const result = await this.registerFailedLogin(userRecord);
      this.metricsService.incrementAuthLogin(result.locked ? 'locked' : 'failure');
      throw new UnauthorizedException('Invalid credentials');
    }

    await this.resetFailedLoginState(userRecord);

    const user = await this.getUserContext(userRecord.id);
    if (!user) {
      throw new UnauthorizedException('Unable to resolve user context');
    }

    if (user.roles.includes('ADMIN') && userRecord.twoFactorEnabled) {
      const method = userRecord.twoFactorMethod ?? TwoFactorMethod.TOTP;

      this.logger.logWithMeta(
        'warn',
        'Admin login pending two-factor verification',
        {
          requestId: requestContext.requestId,
          userId: user.id,
          email: user.email,
          ipAddress: requestContext.ipAddress,
          method,
        },
        AuthService.name,
      );

      return this.issueTwoFactorChallenge({
        userId: user.id,
        method,
      });
    }

    const session = await this.issueAuthenticatedSession(user);
    this.metricsService.incrementAuthLogin('success');

    return session;
  }

  async verifyTwoFactor(dto: VerifyTwoFactorDto, requestContext: AuthRequestContext) {
    const payload = await this.verifyChallengeToken(dto.challengeToken);

    if (payload.cid !== dto.challengeId) {
      this.metricsService.incrementTwoFactorVerification('failure');
      throw new UnauthorizedException('Challenge mismatch');
    }

    const challenge = await this.prisma.authTwoFactorChallenge.findUnique({
      where: { id: dto.challengeId },
    });

    if (!challenge || challenge.userId !== payload.sub || challenge.consumedAt) {
      this.metricsService.incrementTwoFactorVerification('failure');
      throw new UnauthorizedException('Invalid two-factor challenge');
    }

    if (challenge.expiresAt < new Date()) {
      this.metricsService.incrementTwoFactorVerification('expired');
      throw new UnauthorizedException('Two-factor challenge expired');
    }

    await this.twoFactorAuthService.verifyLoginChallengeCode(challenge.userId, dto.code);

    const user = await this.getUserContext(challenge.userId);
    if (!user) {
      this.metricsService.incrementTwoFactorVerification('failure');
      throw new UnauthorizedException('User context unavailable');
    }

    await this.prisma.authTwoFactorChallenge.update({
      where: { id: challenge.id },
      data: { consumedAt: new Date() },
    });

    this.logger.logWithMeta(
      'log',
      'Two-factor verification successful',
      {
        requestId: requestContext.requestId,
        userId: user.id,
        ipAddress: requestContext.ipAddress,
      },
      AuthService.name,
    );

    this.metricsService.incrementTwoFactorVerification('success');
    this.metricsService.incrementAuthLogin('success');

    return this.issueAuthenticatedSession(user);
  }

  async getTwoFactorStatus(user: AuthUser) {
    return this.twoFactorAuthService.getStatus(user);
  }

  async initiateTwoFactorEnrollment(user: AuthUser) {
    return this.twoFactorAuthService.initiateEnrollment(user);
  }

  async confirmTwoFactorEnrollment(user: AuthUser, code: string) {
    return this.twoFactorAuthService.confirmEnrollment(user, code);
  }

  async regenerateTwoFactorBackupCodes(user: AuthUser, verificationCode: string) {
    return this.twoFactorAuthService.regenerateBackupCodes(user, verificationCode);
  }

  async disableTwoFactor(user: AuthUser, password: string, verificationCode: string) {
    const userRecord = await this.prisma.user.findUnique({
      where: { id: user.id },
      select: {
        passwordHash: true,
      },
    });

    if (!userRecord) {
      throw new UnauthorizedException('User not found');
    }

    const passwordMatches = await bcrypt.compare(password, userRecord.passwordHash);

    return this.twoFactorAuthService.disableTwoFactor(user, {
      passwordMatches,
      verificationCode,
    });
  }

  async requestPasswordReset(email: string, requestContext: AuthRequestContext) {
    const normalizedEmail = email.toLowerCase();
    const genericResponse: { message: string; resetToken?: string } = {
      message:
        'If the account exists, password reset instructions were generated successfully.',
    };

    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!user || !user.active) {
      this.metricsService.incrementPasswordResetRequest('ignored');
      return genericResponse;
    }

    const rawToken = `${randomUUID()}${randomBytes(16).toString('hex')}`;
    const tokenHash = this.hashToken(rawToken);
    const expiresAt = new Date(
      Date.now() + this.passwordResetTokenTtlMinutes * 60 * 1000,
    );

    await this.prisma.$transaction(async (tx) => {
      await tx.passwordResetToken.updateMany({
        where: {
          userId: user.id,
          usedAt: null,
        },
        data: {
          usedAt: new Date(),
        },
      });

      await tx.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt,
          requestedFromIp: requestContext.ipAddress,
        },
      });
    });

    this.metricsService.incrementPasswordResetRequest('issued');

    const resetUrl = `${this.appPublicUrl.replace(/\/$/, '')}/reset-password?token=${encodeURIComponent(rawToken)}`;
    const resetTemplate = this.passwordResetEmailTemplates.buildResetRequest({
      fullName: user.fullName,
      resetUrl,
      expiresInMinutes: this.passwordResetTokenTtlMinutes,
      ipAddress: requestContext.ipAddress,
    });

    try {
      await this.emailService.send({
        to: user.email,
        subject: resetTemplate.subject,
        text: resetTemplate.text,
        html: resetTemplate.html,
      });
    } catch {
      // Intentionally keep generic response to avoid leaking account state.
    }

    this.logger.logWithMeta(
      'warn',
      'Password reset token issued and queued for delivery',
      {
        requestId: requestContext.requestId,
        userId: user.id,
        email: user.email,
        ipAddress: requestContext.ipAddress,
        userAgent: requestContext.userAgent,
        expiresAt: expiresAt.toISOString(),
        emailProvider: this.emailService.getProviderKind(),
      },
      AuthService.name,
    );

    if (this.exposeResetTokenInResponse) {
      genericResponse.resetToken = rawToken;
    }

    return genericResponse;
  }

  async confirmPasswordReset(
    token: string,
    newPassword: string,
    requestContext: AuthRequestContext,
  ) {
    const tokenHash = this.hashToken(token);

    const resetToken = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      include: {
        user: true,
      },
    });

    if (!resetToken || resetToken.usedAt) {
      this.metricsService.incrementPasswordResetConfirm('invalid');
      throw new BadRequestException('Invalid password reset token');
    }

    if (resetToken.expiresAt < new Date()) {
      this.metricsService.incrementPasswordResetConfirm('expired');
      throw new BadRequestException('Password reset token expired');
    }

    this.passwordPolicyService.validateOrThrow(newPassword, resetToken.user.email);

    const passwordHash = await bcrypt.hash(newPassword, 12);

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: resetToken.userId },
        data: {
          passwordHash,
          passwordChangedAt: new Date(),
          passwordResetRequired: false,
          failedLoginAttempts: 0,
          lastFailedLoginAt: null,
          lockedUntil: null,
          tokenVersion: {
            increment: 1,
          },
        },
      });

      await tx.passwordResetToken.update({
        where: { id: resetToken.id },
        data: {
          usedAt: new Date(),
        },
      });

      await tx.refreshToken.updateMany({
        where: {
          userId: resetToken.userId,
          revokedAt: null,
        },
        data: {
          revokedAt: new Date(),
        },
      });
    });

    const confirmationTemplate = this.passwordResetEmailTemplates.buildResetConfirmation({
      fullName: resetToken.user.fullName,
      changedAtIso: new Date().toISOString(),
      ipAddress: requestContext.ipAddress,
    });

    try {
      await this.emailService.send({
        to: resetToken.user.email,
        subject: confirmationTemplate.subject,
        text: confirmationTemplate.text,
        html: confirmationTemplate.html,
      });
    } catch {
      // Keep reset successful even if confirmation email delivery fails.
    }

    this.logger.logWithMeta(
      'warn',
      'Password reset completed',
      {
        requestId: requestContext.requestId,
        userId: resetToken.userId,
        ipAddress: requestContext.ipAddress,
      },
      AuthService.name,
    );

    this.metricsService.incrementPasswordResetConfirm('success');

    return {
      message: 'Password reset complete. Please sign in again.',
    };
  }

  async refresh(refreshToken: string) {
    const payload = await this.verifyRefreshToken(refreshToken);
    const hashed = this.hashToken(refreshToken);

    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: hashed },
    });

    if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
      throw new UnauthorizedException('Refresh token revoked or expired');
    }

    if (stored.userId !== payload.sub || stored.sessionId !== payload.sid) {
      throw new UnauthorizedException('Refresh token context mismatch');
    }

    const user = await this.getUserContext(payload.sub);
    if (!user) {
      throw new UnauthorizedException('User context unavailable');
    }

    if (user.tokenVersion !== payload.tokenVersion) {
      throw new UnauthorizedException('Refresh token version is stale');
    }

    const issued = await this.issueTokenPair(user, stored.sessionId);
    const newHash = this.hashToken(issued.refreshToken);

    await this.prisma.$transaction(async (tx) => {
      await tx.refreshToken.update({
        where: { id: stored.id },
        data: {
          revokedAt: new Date(),
          replacedByTokenHash: newHash,
        },
      });

      await tx.refreshToken.create({
        data: {
          userId: user.id,
          sessionId: stored.sessionId,
          tokenHash: newHash,
          expiresAt: this.decodeExpiry(issued.refreshToken),
        },
      });
    });

    return {
      tokenType: 'Bearer',
      accessToken: issued.accessToken,
      refreshToken: issued.refreshToken,
      accessTtl: this.accessExpiresIn,
      refreshTtl: this.refreshExpiresIn,
      user,
      requiresTwoFactor: false,
    };
  }

  async isAccessTokenRevoked(jti: string): Promise<boolean> {
    const revoked = await this.prisma.accessTokenRevocation.findUnique({
      where: { jti },
    });

    return Boolean(revoked);
  }

  async revokeCurrentAccessToken(payload: AccessTokenPayload) {
    if (!payload.exp) {
      throw new ConflictException('Access token expiration missing');
    }

    await this.prisma.accessTokenRevocation.upsert({
      where: { jti: payload.jti },
      update: {
        expiresAt: new Date(payload.exp * 1000),
      },
      create: {
        userId: payload.sub,
        jti: payload.jti,
        expiresAt: new Date(payload.exp * 1000),
      },
    });
  }

  async logout(userId: string, accessPayload: AccessTokenPayload, refreshToken?: string) {
    await this.revokeCurrentAccessToken(accessPayload);

    if (refreshToken) {
      const hashed = this.hashToken(refreshToken);
      await this.prisma.refreshToken.updateMany({
        where: {
          tokenHash: hashed,
          userId,
          revokedAt: null,
        },
        data: {
          revokedAt: new Date(),
        },
      });

      return { revokedScope: 'session' };
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.refreshToken.updateMany({
        where: {
          userId,
          revokedAt: null,
        },
        data: {
          revokedAt: new Date(),
        },
      });

      await tx.user.update({
        where: { id: userId },
        data: {
          tokenVersion: {
            increment: 1,
          },
        },
      });
    });

    return { revokedScope: 'all_sessions' };
  }
}
