import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface PasswordPolicy {
  minLength: number;
  requireUppercase: boolean;
  requireLowercase: boolean;
  requireNumber: boolean;
  requireSymbol: boolean;
  preventEmailPart: boolean;
}

@Injectable()
export class PasswordPolicyService {
  constructor(private readonly configService: ConfigService) {}

  getPolicy(): PasswordPolicy {
    return {
      minLength: this.configService.get<number>('PASSWORD_MIN_LENGTH', 12),
      requireUppercase: this.configService.get<boolean>('PASSWORD_REQUIRE_UPPERCASE', true),
      requireLowercase: this.configService.get<boolean>('PASSWORD_REQUIRE_LOWERCASE', true),
      requireNumber: this.configService.get<boolean>('PASSWORD_REQUIRE_NUMBER', true),
      requireSymbol: this.configService.get<boolean>('PASSWORD_REQUIRE_SYMBOL', true),
      preventEmailPart: this.configService.get<boolean>('PASSWORD_PREVENT_EMAIL_PART', true),
    };
  }

  validateOrThrow(password: string, email?: string) {
    const policy = this.getPolicy();
    const errors: string[] = [];

    if (password.length < policy.minLength) {
      errors.push(`Password must be at least ${policy.minLength} characters long.`);
    }

    if (policy.requireUppercase && !/[A-Z]/.test(password)) {
      errors.push('Password must include at least one uppercase letter.');
    }

    if (policy.requireLowercase && !/[a-z]/.test(password)) {
      errors.push('Password must include at least one lowercase letter.');
    }

    if (policy.requireNumber && !/[0-9]/.test(password)) {
      errors.push('Password must include at least one number.');
    }

    if (policy.requireSymbol && !/[^A-Za-z0-9]/.test(password)) {
      errors.push('Password must include at least one symbol.');
    }

    if (policy.preventEmailPart && email) {
      const localPart = email.split('@')[0]?.toLowerCase();
      if (localPart && localPart.length >= 3) {
        const normalizedPassword = password.toLowerCase();
        if (normalizedPassword.includes(localPart)) {
          errors.push('Password cannot contain your email identifier.');
        }
      }
    }

    if (errors.length > 0) {
      throw new BadRequestException({
        message: 'Password does not meet security policy requirements.',
        details: errors,
      });
    }
  }
}
