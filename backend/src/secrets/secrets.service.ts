import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppLoggerService } from '../observability/app-logger.service';
import { EnvSecretProvider } from './providers/env-secret.provider';
import { FileSecretProvider } from './providers/file-secret.provider';
import { SecretProvider } from './providers/secret-provider.interface';

export type SecretProviderKind = 'env' | 'file';

@Injectable()
export class SecretsService {
  private readonly provider: SecretProvider;
  private readonly fallbackToEnv: boolean;

  constructor(
    private readonly configService: ConfigService,
    private readonly logger: AppLoggerService,
  ) {
    const providerKind = this.configService.get<SecretProviderKind>('SECRETS_PROVIDER', 'env');
    this.fallbackToEnv = this.configService.get<boolean>('SECRETS_FILE_FALLBACK_TO_ENV', true);

    if (providerKind === 'file') {
      const directory = this.configService.get<string>('SECRETS_FILE_DIR', '/run/secrets');
      this.provider = new FileSecretProvider(directory);
      return;
    }

    this.provider = new EnvSecretProvider();
  }

  getProviderKind(): SecretProviderKind {
    return this.provider.kind;
  }

  getSecret(secretName: string): string | undefined {
    const providerValue = this.provider.getSecret(secretName);
    if (providerValue) {
      return providerValue;
    }

    if (this.provider.kind === 'file' && this.fallbackToEnv) {
      const fallbackValue = new EnvSecretProvider().getSecret(secretName);
      if (fallbackValue) {
        this.logger.logWithMeta(
          'warn',
          'Secret resolved from environment fallback while file provider is enabled',
          {
            secretName,
          },
          SecretsService.name,
        );
      }

      return fallbackValue;
    }

    return undefined;
  }

  getRequiredSecret(
    secretName: string,
    options: { minLength?: number } = {},
  ): string {
    const value = this.getSecret(secretName);

    if (!value) {
      throw new InternalServerErrorException(
        `Secret '${secretName}' is not available via ${this.provider.kind} provider`,
      );
    }

    if (options.minLength && value.length < options.minLength) {
      throw new InternalServerErrorException(
        `Secret '${secretName}' must be at least ${options.minLength} characters`,
      );
    }

    return value;
  }
}
