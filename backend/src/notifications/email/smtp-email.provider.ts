import { Transporter, createTransport } from 'nodemailer';
import { AppLoggerService } from '../../observability/app-logger.service';
import { EmailProvider, SendEmailInput } from './email.types';

interface SmtpProviderConfig {
  host: string;
  port: number;
  secure: boolean;
  username?: string;
  password?: string;
  from: string;
}

export class SmtpEmailProvider implements EmailProvider {
  readonly kind = 'smtp' as const;

  private readonly transporter: Transporter;

  constructor(
    private readonly config: SmtpProviderConfig,
    private readonly logger: AppLoggerService,
  ) {
    this.transporter = createTransport({
      host: this.config.host,
      port: this.config.port,
      secure: this.config.secure,
      auth:
        this.config.username && this.config.password
          ? {
              user: this.config.username,
              pass: this.config.password,
            }
          : undefined,
    });
  }

  async send(input: SendEmailInput): Promise<void> {
    await this.transporter.sendMail({
      from: this.config.from,
      to: input.to,
      subject: input.subject,
      text: input.text,
      html: input.html,
    });

    this.logger.logWithMeta(
      'log',
      'Email sent via SMTP provider',
      {
        to: input.to,
        subject: input.subject,
      },
      SmtpEmailProvider.name,
    );
  }
}
