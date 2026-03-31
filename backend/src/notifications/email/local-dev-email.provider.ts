import { mkdir, writeFile } from 'fs/promises';
import { join } from 'path';
import { AppLoggerService } from '../../observability/app-logger.service';
import { EmailProvider, SendEmailInput } from './email.types';

export class LocalDevEmailProvider implements EmailProvider {
  readonly kind = 'local' as const;

  constructor(
    private readonly logger: AppLoggerService,
    private readonly outputDirectory: string,
  ) {}

  async send(input: SendEmailInput): Promise<void> {
    await mkdir(this.outputDirectory, { recursive: true });

    const filePath = join(
      this.outputDirectory,
      `${Date.now()}-${Math.random().toString(16).slice(2)}.json`,
    );

    await writeFile(
      filePath,
      JSON.stringify(
        {
          deliveredAt: new Date().toISOString(),
          ...input,
        },
        null,
        2,
      ),
      'utf8',
    );

    this.logger.logWithMeta(
      'log',
      'Password-reset email captured by local provider',
      {
        to: input.to,
        subject: input.subject,
        filePath,
      },
      LocalDevEmailProvider.name,
    );
  }
}
