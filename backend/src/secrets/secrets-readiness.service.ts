import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppLoggerService } from '../observability/app-logger.service';
import { SecretsService } from './secrets.service';

@Injectable()
export class SecretsReadinessService implements OnModuleInit {
  constructor(
    private readonly configService: ConfigService,
    private readonly secretsService: SecretsService,
    private readonly logger: AppLoggerService,
  ) {}

  onModuleInit(): void {
    const environment = this.configService.get<string>('NODE_ENV', 'development');

    const requiredSecrets: Array<{ name: string; minLength: number }> = [
      { name: 'JWT_ACCESS_SECRET', minLength: environment === 'production' ? 32 : 24 },
      { name: 'JWT_REFRESH_SECRET', minLength: environment === 'production' ? 32 : 24 },
      { name: 'APP_ENCRYPTION_KEY', minLength: 32 },
    ];

    for (const secret of requiredSecrets) {
      const value = this.secretsService.getRequiredSecret(secret.name, {
        minLength: secret.minLength,
      });

      if (
        (environment === 'staging' || environment === 'production') &&
        ['change-me', 'insecure', 'dev-'].some((fragment) =>
          value.toLowerCase().includes(fragment),
        )
      ) {
        throw new Error(
          `Secret '${secret.name}' appears insecure for ${environment}; rotate before startup`,
        );
      }
    }

    this.logger.logWithMeta(
      'log',
      'Secret provider readiness checks completed',
      {
        provider: this.secretsService.getProviderKind(),
        environment,
      },
      SecretsReadinessService.name,
    );
  }
}
