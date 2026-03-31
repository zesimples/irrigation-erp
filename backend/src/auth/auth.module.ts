import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuthController } from './auth.controller';
import { AuthRateLimiterService } from './auth-rate-limiter.service';
import { AuthService } from './auth.service';
import { PasswordPolicyService } from './password-policy.service';
import { RateLimitStoreService } from './rate-limit-store.service';
import { TwoFactorAuthService } from './two-factor-auth.service';

@Module({
  imports: [JwtModule.register({}), NotificationsModule],
  controllers: [AuthController],
  providers: [
    AuthService,
    PasswordPolicyService,
    AuthRateLimiterService,
    RateLimitStoreService,
    TwoFactorAuthService,
  ],
  exports: [AuthService],
})
export class AuthModule {}
