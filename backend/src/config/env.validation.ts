type RuntimeEnvironment = 'development' | 'test' | 'staging' | 'production';
type SecretProviderKind = 'env' | 'file';
type EmailProviderKind = 'local' | 'smtp';
type RateLimitStoreKind = 'local' | 'redis';

const allowedEnvironments: RuntimeEnvironment[] = [
  'development',
  'test',
  'staging',
  'production',
];

function asString(
  raw: Record<string, unknown>,
  key: string,
  options: { minLength?: number; optional?: boolean } = {},
): string {
  const value = raw[key];

  if (value === undefined || value === null || value === '') {
    if (options.optional) {
      return '';
    }
    throw new Error(`Missing required environment variable: ${key}`);
  }

  const normalized = String(value).trim();
  if (normalized.length === 0 && !options.optional) {
    throw new Error(`Environment variable ${key} cannot be empty`);
  }

  if (options.minLength && normalized.length < options.minLength) {
    throw new Error(
      `Environment variable ${key} must be at least ${options.minLength} characters`,
    );
  }

  return normalized;
}

function asNumber(
  raw: Record<string, unknown>,
  key: string,
  options: { defaultValue?: number; min?: number; max?: number } = {},
): number {
  const value = raw[key];

  if (value === undefined || value === null || value === '') {
    if (options.defaultValue !== undefined) {
      return options.defaultValue;
    }
    throw new Error(`Missing required numeric environment variable: ${key}`);
  }

  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    throw new Error(`Environment variable ${key} must be a valid number`);
  }

  if (options.min !== undefined && parsed < options.min) {
    throw new Error(`Environment variable ${key} must be >= ${options.min}`);
  }

  if (options.max !== undefined && parsed > options.max) {
    throw new Error(`Environment variable ${key} must be <= ${options.max}`);
  }

  return parsed;
}

function asBoolean(
  raw: Record<string, unknown>,
  key: string,
  defaultValue: boolean,
): boolean {
  const value = raw[key];

  if (value === undefined || value === null || value === '') {
    return defaultValue;
  }

  const normalized = String(value).trim().toLowerCase();
  if (['true', '1', 'yes', 'on'].includes(normalized)) {
    return true;
  }
  if (['false', '0', 'no', 'off'].includes(normalized)) {
    return false;
  }

  throw new Error(`Environment variable ${key} must be a boolean-like value`);
}

function asEnum<T extends string>(
  raw: Record<string, unknown>,
  key: string,
  allowed: T[],
  defaultValue: T,
): T {
  const value = asString(raw, key, { optional: true }) || defaultValue;

  if (!allowed.includes(value as T)) {
    throw new Error(`Environment variable ${key} must be one of: ${allowed.join(', ')}`);
  }

  return value as T;
}

function assertSecretStrength(input: {
  key: string;
  value?: string;
  nodeEnv: RuntimeEnvironment;
  minLength: number;
}) {
  if (!input.value) {
    return;
  }

  if (input.value.length < input.minLength) {
    throw new Error(`${input.key} must be at least ${input.minLength} characters`);
  }

  if (input.nodeEnv === 'staging' || input.nodeEnv === 'production') {
    const insecureSecretFragments = ['change-me', 'insecure', 'dev-'];

    if (
      insecureSecretFragments.some((fragment) =>
        input.value?.toLowerCase().includes(fragment),
      )
    ) {
      throw new Error(
        `${input.key} appears insecure for ${input.nodeEnv}; rotate to a strong secret`,
      );
    }
  }
}

function assertHttpUrl(key: string, value: string): void {
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error('must use http:// or https://');
    }
  } catch {
    throw new Error(`Environment variable ${key} must be a valid HTTP(S) URL`);
  }
}

export function resolveEnvFilePaths(nodeEnvRaw?: string): string[] {
  const env = (nodeEnvRaw ?? process.env.NODE_ENV ?? 'development').toLowerCase();

  return [`.env.${env}.local`, `.env.${env}`, '.env.local', '.env'];
}

export function validateEnvironment(raw: Record<string, unknown>) {
  const nodeEnv = asString(raw, 'NODE_ENV') as RuntimeEnvironment;
  if (!allowedEnvironments.includes(nodeEnv)) {
    throw new Error(`NODE_ENV must be one of: ${allowedEnvironments.join(', ')}`);
  }

  const secretsProvider = asEnum<SecretProviderKind>(
    raw,
    'SECRETS_PROVIDER',
    ['env', 'file'],
    'env',
  );

  const emailProvider = asEnum<EmailProviderKind>(
    raw,
    'EMAIL_PROVIDER',
    ['local', 'smtp'],
    'local',
  );

  const rateLimitStore = asEnum<RateLimitStoreKind>(
    raw,
    'RATE_LIMIT_STORE',
    ['local', 'redis'],
    'local',
  );

  const port = asNumber(raw, 'PORT', { defaultValue: 3000, min: 1, max: 65535 });
  const databaseUrl = asString(raw, 'DATABASE_URL', { minLength: 10 });

  const jwtAccessSecret =
    secretsProvider === 'env'
      ? asString(raw, 'JWT_ACCESS_SECRET', { minLength: 24 })
      : asString(raw, 'JWT_ACCESS_SECRET', { optional: true });
  const jwtRefreshSecret =
    secretsProvider === 'env'
      ? asString(raw, 'JWT_REFRESH_SECRET', { minLength: 24 })
      : asString(raw, 'JWT_REFRESH_SECRET', { optional: true });

  const appEncryptionKey =
    secretsProvider === 'env'
      ? asString(raw, 'APP_ENCRYPTION_KEY', { minLength: 32 })
      : asString(raw, 'APP_ENCRYPTION_KEY', { optional: true });

  assertSecretStrength({
    key: 'JWT_ACCESS_SECRET',
    value: jwtAccessSecret || undefined,
    nodeEnv,
    minLength: nodeEnv === 'production' ? 32 : 24,
  });

  assertSecretStrength({
    key: 'JWT_REFRESH_SECRET',
    value: jwtRefreshSecret || undefined,
    nodeEnv,
    minLength: nodeEnv === 'production' ? 32 : 24,
  });

  assertSecretStrength({
    key: 'APP_ENCRYPTION_KEY',
    value: appEncryptionKey || undefined,
    nodeEnv,
    minLength: 32,
  });

  if (secretsProvider === 'file') {
    asString(raw, 'SECRETS_FILE_DIR', { minLength: 2 });
  }

  const secretsFileFallbackToEnv = asBoolean(
    raw,
    'SECRETS_FILE_FALLBACK_TO_ENV',
    true,
  );

  if ((nodeEnv === 'staging' || nodeEnv === 'production') && emailProvider !== 'smtp') {
    throw new Error('EMAIL_PROVIDER must be smtp in staging/production');
  }

  if (emailProvider === 'smtp') {
    asString(raw, 'SMTP_HOST', { minLength: 2 });
    asNumber(raw, 'SMTP_PORT', { min: 1, max: 65535, defaultValue: 587 });
    asString(raw, 'EMAIL_FROM', { minLength: 5 });
  }

  if (rateLimitStore === 'redis') {
    asString(raw, 'RATE_LIMIT_REDIS_URL', { minLength: 8 });
  }

  const rateLimitRedisFallbackLocal = asBoolean(
    raw,
    'RATE_LIMIT_REDIS_FALLBACK_LOCAL',
    true,
  );

  const corsAllowedOrigins = asString(raw, 'CORS_ALLOWED_ORIGINS', {
    minLength: 3,
  });

  const corsOrigins = corsAllowedOrigins
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  if (corsOrigins.length === 0) {
    throw new Error('CORS_ALLOWED_ORIGINS must contain at least one origin');
  }

  if ((nodeEnv === 'staging' || nodeEnv === 'production') && corsAllowedOrigins.includes('*')) {
    throw new Error('CORS_ALLOWED_ORIGINS cannot include wildcard in staging/production');
  }

  for (const origin of corsOrigins) {
    assertHttpUrl('CORS_ALLOWED_ORIGINS', origin);
  }

  const appPublicUrl =
    asString(raw, 'APP_PUBLIC_URL', { optional: true }) || 'http://localhost:3001';
  assertHttpUrl('APP_PUBLIC_URL', appPublicUrl);

  const logLevel = asString(raw, 'LOG_LEVEL', { optional: true }) || 'log';
  const enableMetrics = asBoolean(raw, 'ENABLE_METRICS', true);

  const equipmentProviderActive =
    asString(raw, 'EQUIPMENT_PROVIDER_ACTIVE', { optional: true }) || 'mock-local';
  const realProviderBaseUrl =
    asString(raw, 'EQUIPMENT_PROVIDER_REAL_BASE_URL', { optional: true }) || undefined;

  if (realProviderBaseUrl) {
    assertHttpUrl('EQUIPMENT_PROVIDER_REAL_BASE_URL', realProviderBaseUrl);
  }

  if (equipmentProviderActive === 'real-http' && !realProviderBaseUrl) {
    throw new Error(
      'EQUIPMENT_PROVIDER_REAL_BASE_URL must be configured when EQUIPMENT_PROVIDER_ACTIVE=real-http',
    );
  }

  if (nodeEnv === 'production') {
    if (rateLimitStore !== 'redis') {
      throw new Error('RATE_LIMIT_STORE must be redis in production');
    }

    if (rateLimitRedisFallbackLocal) {
      throw new Error('RATE_LIMIT_REDIS_FALLBACK_LOCAL must be false in production');
    }

    if (!appPublicUrl.startsWith('https://')) {
      throw new Error('APP_PUBLIC_URL must use https:// in production');
    }

    for (const origin of corsOrigins) {
      if (!origin.startsWith('https://')) {
        throw new Error('CORS_ALLOWED_ORIGINS must use https:// in production');
      }
    }

    if (logLevel === 'debug' || logLevel === 'verbose') {
      throw new Error('LOG_LEVEL cannot be debug/verbose in production');
    }

    if (!enableMetrics) {
      throw new Error('ENABLE_METRICS must be true in production');
    }

    if (secretsProvider === 'file' && secretsFileFallbackToEnv) {
      throw new Error('SECRETS_FILE_FALLBACK_TO_ENV must be false in production when using file secrets');
    }
  }

  return {
    NODE_ENV: nodeEnv,
    PORT: port,
    DATABASE_URL: databaseUrl,

    SECRETS_PROVIDER: secretsProvider,
    SECRETS_FILE_DIR: asString(raw, 'SECRETS_FILE_DIR', { optional: true }) || '/run/secrets',
    SECRETS_FILE_FALLBACK_TO_ENV: secretsFileFallbackToEnv,

    JWT_ACCESS_SECRET: jwtAccessSecret,
    JWT_REFRESH_SECRET: jwtRefreshSecret,
    APP_ENCRYPTION_KEY: appEncryptionKey,
    JWT_ACCESS_TTL: asString(raw, 'JWT_ACCESS_TTL', { minLength: 2 }),
    JWT_REFRESH_TTL: asString(raw, 'JWT_REFRESH_TTL', { minLength: 2 }),

    AUTH_LOGIN_FAILURE_WINDOW_MINUTES: asNumber(
      raw,
      'AUTH_LOGIN_FAILURE_WINDOW_MINUTES',
      { defaultValue: 15, min: 1, max: 1440 },
    ),
    AUTH_LOGIN_MAX_FAILED_ATTEMPTS: asNumber(raw, 'AUTH_LOGIN_MAX_FAILED_ATTEMPTS', {
      defaultValue: 5,
      min: 1,
      max: 50,
    }),
    AUTH_LOGIN_LOCKOUT_MINUTES: asNumber(raw, 'AUTH_LOGIN_LOCKOUT_MINUTES', {
      defaultValue: 15,
      min: 1,
      max: 1440,
    }),
    AUTH_LOGIN_RATE_LIMIT_WINDOW_SECONDS: asNumber(
      raw,
      'AUTH_LOGIN_RATE_LIMIT_WINDOW_SECONDS',
      { defaultValue: 60, min: 1, max: 3600 },
    ),
    AUTH_LOGIN_RATE_LIMIT_MAX_ATTEMPTS: asNumber(
      raw,
      'AUTH_LOGIN_RATE_LIMIT_MAX_ATTEMPTS',
      { defaultValue: 12, min: 1, max: 200 },
    ),

    AUTH_2FA_CHALLENGE_TTL_MINUTES: asNumber(raw, 'AUTH_2FA_CHALLENGE_TTL_MINUTES', {
      defaultValue: 5,
      min: 1,
      max: 60,
    }),
    AUTH_2FA_RATE_LIMIT_WINDOW_SECONDS: asNumber(
      raw,
      'AUTH_2FA_RATE_LIMIT_WINDOW_SECONDS',
      { defaultValue: 300, min: 10, max: 3600 },
    ),
    AUTH_2FA_RATE_LIMIT_MAX_ATTEMPTS: asNumber(raw, 'AUTH_2FA_RATE_LIMIT_MAX_ATTEMPTS', {
      defaultValue: 10,
      min: 1,
      max: 50,
    }),

    PASSWORD_MIN_LENGTH: asNumber(raw, 'PASSWORD_MIN_LENGTH', {
      defaultValue: 12,
      min: 8,
      max: 128,
    }),
    PASSWORD_REQUIRE_UPPERCASE: asBoolean(raw, 'PASSWORD_REQUIRE_UPPERCASE', true),
    PASSWORD_REQUIRE_LOWERCASE: asBoolean(raw, 'PASSWORD_REQUIRE_LOWERCASE', true),
    PASSWORD_REQUIRE_NUMBER: asBoolean(raw, 'PASSWORD_REQUIRE_NUMBER', true),
    PASSWORD_REQUIRE_SYMBOL: asBoolean(raw, 'PASSWORD_REQUIRE_SYMBOL', true),
    PASSWORD_PREVENT_EMAIL_PART: asBoolean(raw, 'PASSWORD_PREVENT_EMAIL_PART', true),

    PASSWORD_RESET_TOKEN_TTL_MINUTES: asNumber(raw, 'PASSWORD_RESET_TOKEN_TTL_MINUTES', {
      defaultValue: 30,
      min: 5,
      max: 1440,
    }),
    AUTH_EXPOSE_RESET_TOKEN_IN_RESPONSE: asBoolean(
      raw,
      'AUTH_EXPOSE_RESET_TOKEN_IN_RESPONSE',
      nodeEnv !== 'production',
    ),

    PASSWORD_RESET_REQUEST_RATE_LIMIT_WINDOW_SECONDS: asNumber(
      raw,
      'PASSWORD_RESET_REQUEST_RATE_LIMIT_WINDOW_SECONDS',
      { defaultValue: 900, min: 30, max: 86400 },
    ),
    PASSWORD_RESET_REQUEST_RATE_LIMIT_MAX_ATTEMPTS: asNumber(
      raw,
      'PASSWORD_RESET_REQUEST_RATE_LIMIT_MAX_ATTEMPTS',
      { defaultValue: 8, min: 1, max: 200 },
    ),
    PASSWORD_RESET_REQUEST_ACCOUNT_WINDOW_SECONDS: asNumber(
      raw,
      'PASSWORD_RESET_REQUEST_ACCOUNT_WINDOW_SECONDS',
      { defaultValue: 900, min: 30, max: 86400 },
    ),
    PASSWORD_RESET_REQUEST_ACCOUNT_MAX_ATTEMPTS: asNumber(
      raw,
      'PASSWORD_RESET_REQUEST_ACCOUNT_MAX_ATTEMPTS',
      { defaultValue: 3, min: 1, max: 50 },
    ),
    PASSWORD_RESET_CONFIRM_RATE_LIMIT_WINDOW_SECONDS: asNumber(
      raw,
      'PASSWORD_RESET_CONFIRM_RATE_LIMIT_WINDOW_SECONDS',
      { defaultValue: 900, min: 30, max: 86400 },
    ),
    PASSWORD_RESET_CONFIRM_RATE_LIMIT_MAX_ATTEMPTS: asNumber(
      raw,
      'PASSWORD_RESET_CONFIRM_RATE_LIMIT_MAX_ATTEMPTS',
      { defaultValue: 12, min: 1, max: 100 },
    ),

    EMAIL_PROVIDER: emailProvider,
    EMAIL_FROM: asString(raw, 'EMAIL_FROM', { optional: true }) || 'Irrigation ERP <noreply@localhost>',
    LOCAL_EMAIL_OUTPUT_DIR:
      asString(raw, 'LOCAL_EMAIL_OUTPUT_DIR', { optional: true }) || './tmp/local-emails',
    SMTP_HOST: asString(raw, 'SMTP_HOST', { optional: true }) || undefined,
    SMTP_PORT: asNumber(raw, 'SMTP_PORT', { defaultValue: 587, min: 1, max: 65535 }),
    SMTP_SECURE: asBoolean(raw, 'SMTP_SECURE', false),
    SMTP_USER: asString(raw, 'SMTP_USER', { optional: true }) || undefined,

    RATE_LIMIT_STORE: rateLimitStore,
    RATE_LIMIT_REDIS_URL: asString(raw, 'RATE_LIMIT_REDIS_URL', { optional: true }) || undefined,
    RATE_LIMIT_REDIS_PREFIX:
      asString(raw, 'RATE_LIMIT_REDIS_PREFIX', { optional: true }) || 'irlim',
    RATE_LIMIT_REDIS_FALLBACK_LOCAL: rateLimitRedisFallbackLocal,

    APP_PUBLIC_URL: appPublicUrl,
    CORS_ALLOWED_ORIGINS: corsAllowedOrigins,

    LOG_LEVEL: logLevel,
    ERROR_REPORTING_WEBHOOK_URL:
      asString(raw, 'ERROR_REPORTING_WEBHOOK_URL', { optional: true }) || undefined,
    ENABLE_METRICS: enableMetrics,

    EQUIPMENT_PROVIDER_ACTIVE: equipmentProviderActive,
    EQUIPMENT_PROVIDER_SYNC_ENABLED: asBoolean(
      raw,
      'EQUIPMENT_PROVIDER_SYNC_ENABLED',
      nodeEnv !== 'test',
    ),
    EQUIPMENT_PROVIDER_SYNC_INTERVAL_SECONDS: asNumber(
      raw,
      'EQUIPMENT_PROVIDER_SYNC_INTERVAL_SECONDS',
      { defaultValue: 300, min: 30, max: 86400 },
    ),
    EQUIPMENT_PROVIDER_SYNC_MAX_ATTEMPTS: asNumber(raw, 'EQUIPMENT_PROVIDER_SYNC_MAX_ATTEMPTS', {
      defaultValue: 3,
      min: 1,
      max: 20,
    }),
    EQUIPMENT_PROVIDER_SYNC_RETRY_BACKOFF_MS: asNumber(
      raw,
      'EQUIPMENT_PROVIDER_SYNC_RETRY_BACKOFF_MS',
      { defaultValue: 30000, min: 100, max: 600000 },
    ),
    EQUIPMENT_PROVIDER_REAL_BASE_URL: realProviderBaseUrl,
    EQUIPMENT_PROVIDER_REAL_TELEMETRY_PATH:
      asString(raw, 'EQUIPMENT_PROVIDER_REAL_TELEMETRY_PATH', { optional: true }) || '/v1/stations/telemetry',
    EQUIPMENT_PROVIDER_REAL_DEVICES_PATH:
      asString(raw, 'EQUIPMENT_PROVIDER_REAL_DEVICES_PATH', { optional: true }) || '/v1/stations',
    EQUIPMENT_PROVIDER_REAL_METADATA_PATH:
      asString(raw, 'EQUIPMENT_PROVIDER_REAL_METADATA_PATH', { optional: true }) || '/v1/stations/metadata',
    EQUIPMENT_PROVIDER_REAL_HEALTH_PATH:
      asString(raw, 'EQUIPMENT_PROVIDER_REAL_HEALTH_PATH', { optional: true }) || '/health',
    EQUIPMENT_PROVIDER_REAL_TOKEN_SECRET_NAME:
      asString(raw, 'EQUIPMENT_PROVIDER_REAL_TOKEN_SECRET_NAME', { optional: true }) ||
      'EQUIPMENT_PROVIDER_REAL_API_TOKEN',
    EQUIPMENT_PROVIDER_MAX_PAGE_SIZE: asNumber(raw, 'EQUIPMENT_PROVIDER_MAX_PAGE_SIZE', {
      defaultValue: 200,
      min: 10,
      max: 1000,
    }),
    EQUIPMENT_PROVIDER_MAX_PAGES_PER_RUN: asNumber(raw, 'EQUIPMENT_PROVIDER_MAX_PAGES_PER_RUN', {
      defaultValue: 25,
      min: 1,
      max: 500,
    }),
    EQUIPMENT_PROVIDER_MAX_CLOCK_SKEW_SECONDS: asNumber(
      raw,
      'EQUIPMENT_PROVIDER_MAX_CLOCK_SKEW_SECONDS',
      { defaultValue: 300, min: 0, max: 86400 },
    ),
    EQUIPMENT_PROVIDER_HTTP_TIMEOUT_MS: asNumber(raw, 'EQUIPMENT_PROVIDER_HTTP_TIMEOUT_MS', {
      defaultValue: 15000,
      min: 1000,
      max: 120000,
    }),
    EQUIPMENT_PROVIDER_MAX_RETRIES: asNumber(raw, 'EQUIPMENT_PROVIDER_MAX_RETRIES', {
      defaultValue: 3,
      min: 0,
      max: 20,
    }),
    EQUIPMENT_PROVIDER_RETRY_BASE_MS: asNumber(raw, 'EQUIPMENT_PROVIDER_RETRY_BASE_MS', {
      defaultValue: 500,
      min: 10,
      max: 60000,
    }),
  };
}
