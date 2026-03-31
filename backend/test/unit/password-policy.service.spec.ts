import { PasswordPolicyService } from '../../src/auth/password-policy.service';

describe('PasswordPolicyService', () => {
  const configValues: Record<string, unknown> = {
    PASSWORD_MIN_LENGTH: 12,
    PASSWORD_REQUIRE_UPPERCASE: true,
    PASSWORD_REQUIRE_LOWERCASE: true,
    PASSWORD_REQUIRE_NUMBER: true,
    PASSWORD_REQUIRE_SYMBOL: true,
    PASSWORD_PREVENT_EMAIL_PART: true,
  };

  const configService = {
    get: <T>(key: string, defaultValue?: T) =>
      (configValues[key] as T | undefined) ?? defaultValue,
  };

  const service = new PasswordPolicyService(configService as never);

  it('rejects weak password with actionable policy errors', () => {
    expect(() => service.validateOrThrow('weakpassword', 'admin@example.com')).toThrow();
  });

  it('accepts strong password that follows policy', () => {
    expect(() =>
      service.validateOrThrow('StrongP@ssword1234', 'admin@example.com'),
    ).not.toThrow();
  });

  it('rejects passwords containing email local part', () => {
    expect(() =>
      service.validateOrThrow('Admin12345!aaaa', 'admin@example.com'),
    ).toThrow();
  });
});
