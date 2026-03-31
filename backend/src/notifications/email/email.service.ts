import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MetricsService } from '../../observability/metrics.service';
import { AppLoggerService } from '../../observability/app-logger.service';
import { SecretsService } from '../../secrets/secrets.service';
import { EmailProvider, SendEmailInput } from './email.types';
import { LocalDevEmailProvider } from './local-dev-email.provider';
import { SmtpEmailProvider } from './smtp-email.provider';

export type EmailProviderKind = 'local' | 'smtp';

@Injectable()
export class EmailService {
  private readonly provider: EmailProvider;

  constructor(
    private readonly configService: ConfigService,
    private readonly secretsService: SecretsService,
    private readonly logger: AppLoggerService,
    private readonly metricsService: MetricsService,
  ) {
    const providerKind = this.configService.get<EmailProviderKind>('EMAIL_PROVIDER', 'local');

    if (providerKind === 'smtp') {
      this.provider = new SmtpEmailProvider(
        {
          host: this.configService.getOrThrow<string>('SMTP_HOST'),
          port: this.configService.get<number>('SMTP_PORT', 587),
          secure: this.configService.get<boolean>('SMTP_SECURE', false),
          username: this.configService.get<string>('SMTP_USER') || undefined,
          password: this.secretsService.getSecret('SMTP_PASSWORD'),
          from: this.configService.getOrThrow<string>('EMAIL_FROM'),
        },
        this.logger,
      );
      return;
    }

    this.provider = new LocalDevEmailProvider(
      this.logger,
      this.configService.get<string>('LOCAL_EMAIL_OUTPUT_DIR', './tmp/local-emails'),
    );
  }

  getProviderKind(): EmailProviderKind {
    return this.provider.kind;
  }

  async send(input: SendEmailInput): Promise<void> {
    try {
      await this.provider.send(input);
      this.metricsService.incrementEmailDelivery('success');
    } catch (error) {
      this.metricsService.incrementEmailDelivery('failure');
      this.logger.logWithMeta(
        'error',
        'Email delivery failed',
        {
          provider: this.provider.kind,
          to: input.to,
          subject: input.subject,
          error: error instanceof Error ? error.message : String(error),
        },
        EmailService.name,
      );
      throw error;
    }
  }
}
