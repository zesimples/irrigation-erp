import { validateEnvironment } from '../../src/config/env.validation';

describe('validateEnvironment', () => {
  const baseEnv = {
    NODE_ENV: 'development',
    PORT: '3000',
    DATABASE_URL: 'postgresql://u:p@localhost:5432/db?schema=public',
    JWT_ACCESS_SECRET: 'development-access-secret-1234567890',
    JWT_REFRESH_SECRET: 'development-refresh-secret-1234567890',
    APP_ENCRYPTION_KEY: 'development-encryption-key-12345678901234567890',
    JWT_ACCESS_TTL: '15m',
    JWT_REFRESH_TTL: '7d',
    CORS_ALLOWED_ORIGINS: 'http://localhost:3001',
  };

  it('throws when required variables are missing', () => {
    expect(() =>
      validateEnvironment({
        NODE_ENV: 'development',
      }),
    ).toThrow('Missing required environment variable: DATABASE_URL');
  });

  it('rejects insecure secrets in production', () => {
    expect(() =>
      validateEnvironment({
        ...baseEnv,
        NODE_ENV: 'production',
        EMAIL_PROVIDER: 'smtp',
        SMTP_HOST: 'smtp.mail.local',
        EMAIL_FROM: 'noreply@irri-erp.local',
        RATE_LIMIT_STORE: 'redis',
        RATE_LIMIT_REDIS_URL: 'redis://localhost:6379/0',
        RATE_LIMIT_REDIS_FALLBACK_LOCAL: 'false',
        APP_PUBLIC_URL: 'https://erp.example.com',
        CORS_ALLOWED_ORIGINS: 'https://erp.example.com',
        JWT_ACCESS_SECRET: 'dev-access-secret-change-me-too-short',
      }),
    ).toThrow(/appears insecure|at least 32/);
  });

  it('requires smtp provider in production', () => {
    expect(() =>
      validateEnvironment({
        ...baseEnv,
        NODE_ENV: 'production',
      }),
    ).toThrow(/EMAIL_PROVIDER must be smtp/);
  });

  it('requires redis without local fallback in production', () => {
    expect(() =>
      validateEnvironment({
        ...baseEnv,
        NODE_ENV: 'production',
        EMAIL_PROVIDER: 'smtp',
        SMTP_HOST: 'smtp.mail.local',
        EMAIL_FROM: 'noreply@irri-erp.local',
        APP_PUBLIC_URL: 'https://erp.example.com',
        CORS_ALLOWED_ORIGINS: 'https://erp.example.com',
      }),
    ).toThrow(/RATE_LIMIT_STORE must be redis/);

    expect(() =>
      validateEnvironment({
        ...baseEnv,
        NODE_ENV: 'production',
        EMAIL_PROVIDER: 'smtp',
        SMTP_HOST: 'smtp.mail.local',
        EMAIL_FROM: 'noreply@irri-erp.local',
        RATE_LIMIT_STORE: 'redis',
        RATE_LIMIT_REDIS_URL: 'redis://localhost:6379/0',
        RATE_LIMIT_REDIS_FALLBACK_LOCAL: 'true',
        APP_PUBLIC_URL: 'https://erp.example.com',
        CORS_ALLOWED_ORIGINS: 'https://erp.example.com',
      }),
    ).toThrow(/RATE_LIMIT_REDIS_FALLBACK_LOCAL must be false/);
  });

  it('requires https urls in production', () => {
    expect(() =>
      validateEnvironment({
        ...baseEnv,
        NODE_ENV: 'production',
        EMAIL_PROVIDER: 'smtp',
        SMTP_HOST: 'smtp.mail.local',
        EMAIL_FROM: 'noreply@irri-erp.local',
        RATE_LIMIT_STORE: 'redis',
        RATE_LIMIT_REDIS_URL: 'redis://localhost:6379/0',
        RATE_LIMIT_REDIS_FALLBACK_LOCAL: 'false',
        APP_PUBLIC_URL: 'http://erp.example.com',
        CORS_ALLOWED_ORIGINS: 'https://erp.example.com',
      }),
    ).toThrow(/APP_PUBLIC_URL must use https/);
  });

  it('disables file secret fallback in production when file provider is selected', () => {
    expect(() =>
      validateEnvironment({
        ...baseEnv,
        NODE_ENV: 'production',
        EMAIL_PROVIDER: 'smtp',
        SMTP_HOST: 'smtp.mail.local',
        EMAIL_FROM: 'noreply@irri-erp.local',
        RATE_LIMIT_STORE: 'redis',
        RATE_LIMIT_REDIS_URL: 'redis://localhost:6379/0',
        RATE_LIMIT_REDIS_FALLBACK_LOCAL: 'false',
        APP_PUBLIC_URL: 'https://erp.example.com',
        CORS_ALLOWED_ORIGINS: 'https://erp.example.com',
        SECRETS_PROVIDER: 'file',
        SECRETS_FILE_DIR: '/run/secrets',
        SECRETS_FILE_FALLBACK_TO_ENV: 'true',
      }),
    ).toThrow(/SECRETS_FILE_FALLBACK_TO_ENV must be false/);
  });

  it('returns normalized values for valid config', () => {
    const validated = validateEnvironment({
      ...baseEnv,
      RATE_LIMIT_STORE: 'redis',
      RATE_LIMIT_REDIS_URL: 'redis://localhost:6379/0',
    });

    expect(validated.PORT).toBe(3000);
    expect(validated.PASSWORD_MIN_LENGTH).toBeGreaterThanOrEqual(8);
    expect(validated.ENABLE_METRICS).toBe(true);
    expect(validated.RATE_LIMIT_STORE).toBe('redis');
  });
});
