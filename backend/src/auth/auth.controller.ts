import { Body, Controller, Get, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { AuthUser } from '../common/types/auth-user';
import { AuthRateLimiterService } from './auth-rate-limiter.service';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { LogoutDto } from './dto/logout.dto';
import { PasswordResetConfirmDto } from './dto/password-reset-confirm.dto';
import { PasswordResetRequestDto } from './dto/password-reset-request.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { TwoFactorDisableDto } from './dto/two-factor-disable.dto';
import { TwoFactorEnrollConfirmDto } from './dto/two-factor-enroll-confirm.dto';
import { TwoFactorRegenerateBackupCodesDto } from './dto/two-factor-regenerate-backup-codes.dto';
import { VerifyTwoFactorDto } from './dto/verify-two-factor.dto';
import { PasswordPolicyService } from './password-policy.service';

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly authRateLimiter: AuthRateLimiterService,
    private readonly passwordPolicyService: PasswordPolicyService,
  ) {}

  @Public()
  @Post('login')
  async login(@Body() dto: LoginDto, @Req() req: Request) {
    await this.authRateLimiter.assertLoginAllowed({
      ipAddress: this.extractClientIp(req),
      email: dto.email,
    });

    return this.authService.login(dto.email, dto.password, {
      ipAddress: this.extractClientIp(req),
      userAgent: req.header('user-agent') ?? undefined,
      requestId: req.requestId,
    });
  }

  @Public()
  @Post('verify-2fa')
  async verifyTwoFactor(@Body() dto: VerifyTwoFactorDto, @Req() req: Request) {
    await this.authRateLimiter.assertTwoFactorAllowed({
      ipAddress: this.extractClientIp(req),
      challengeId: dto.challengeId,
    });

    return this.authService.verifyTwoFactor(dto, {
      ipAddress: this.extractClientIp(req),
      userAgent: req.header('user-agent') ?? undefined,
      requestId: req.requestId,
    });
  }

  @ApiBearerAuth('access-token')
  @Get('2fa/status')
  twoFactorStatus(@CurrentUser() user: AuthUser) {
    return this.authService.getTwoFactorStatus(user);
  }

  @ApiBearerAuth('access-token')
  @Post('2fa/enroll/init')
  initiateTwoFactorEnrollment(@CurrentUser() user: AuthUser) {
    return this.authService.initiateTwoFactorEnrollment(user);
  }

  @ApiBearerAuth('access-token')
  @Post('2fa/enroll/confirm')
  confirmTwoFactorEnrollment(
    @CurrentUser() user: AuthUser,
    @Body() dto: TwoFactorEnrollConfirmDto,
  ) {
    return this.authService.confirmTwoFactorEnrollment(user, dto.code);
  }

  @ApiBearerAuth('access-token')
  @Post('2fa/backup-codes/regenerate')
  regenerateTwoFactorBackupCodes(
    @CurrentUser() user: AuthUser,
    @Body() dto: TwoFactorRegenerateBackupCodesDto,
  ) {
    return this.authService.regenerateTwoFactorBackupCodes(user, dto.verificationCode);
  }

  @ApiBearerAuth('access-token')
  @Post('2fa/disable')
  disableTwoFactor(
    @CurrentUser() user: AuthUser,
    @Body() dto: TwoFactorDisableDto,
  ) {
    return this.authService.disableTwoFactor(user, dto.password, dto.verificationCode);
  }

  @Public()
  @Post('password-reset/request')
  async requestPasswordReset(@Body() dto: PasswordResetRequestDto, @Req() req: Request) {
    await this.authRateLimiter.assertPasswordResetRequestAllowed({
      ipAddress: this.extractClientIp(req),
      email: dto.email,
    });

    return this.authService.requestPasswordReset(dto.email, {
      ipAddress: this.extractClientIp(req),
      userAgent: req.header('user-agent') ?? undefined,
      requestId: req.requestId,
    });
  }

  @Public()
  @Post('password-reset/confirm')
  async confirmPasswordReset(@Body() dto: PasswordResetConfirmDto, @Req() req: Request) {
    await this.authRateLimiter.assertPasswordResetConfirmAllowed({
      ipAddress: this.extractClientIp(req),
      tokenFingerprint: dto.token.slice(0, 16),
    });

    return this.authService.confirmPasswordReset(dto.token, dto.newPassword, {
      ipAddress: this.extractClientIp(req),
      userAgent: req.header('user-agent') ?? undefined,
      requestId: req.requestId,
    });
  }

  @Public()
  @Get('password-policy')
  passwordPolicy() {
    return this.passwordPolicyService.getPolicy();
  }

  @Public()
  @Post('refresh')
  refresh(@Body() dto: RefreshTokenDto) {
    return this.authService.refresh(dto.refreshToken);
  }

  @ApiBearerAuth('access-token')
  @Post('logout')
  logout(
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
    @Body() dto: LogoutDto,
  ) {
    return this.authService.logout(user.id, req.auth!, dto.refreshToken);
  }

  @ApiBearerAuth('access-token')
  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return user;
  }

  private extractClientIp(request: Request): string {
    const forwarded = request.header('x-forwarded-for');
    if (forwarded) {
      const first = forwarded.split(',')[0];
      if (first) {
        return first.trim();
      }
    }

    return request.ip || 'unknown';
  }
}
