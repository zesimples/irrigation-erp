import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppLoggerService } from './app-logger.service';

@Injectable()
export class ErrorReportingService {
  private readonly webhookUrl?: string;

  constructor(
    private readonly configService: ConfigService,
    private readonly logger: AppLoggerService,
  ) {
    this.webhookUrl = this.configService.get<string>('ERROR_REPORTING_WEBHOOK_URL');
  }

  async captureException(input: {
    requestId?: string;
    path?: string;
    method?: string;
    statusCode?: number;
    error: unknown;
  }): Promise<void> {
    const error = input.error instanceof Error ? input.error : new Error(String(input.error));

    this.logger.logWithMeta(
      'error',
      'Captured exception',
      {
        requestId: input.requestId,
        path: input.path,
        method: input.method,
        statusCode: input.statusCode,
        name: error.name,
        message: error.message,
      },
      ErrorReportingService.name,
    );

    if (!this.webhookUrl) {
      return;
    }

    try {
      await fetch(this.webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          service: 'irrigation-erp-backend',
          timestamp: new Date().toISOString(),
          requestId: input.requestId,
          method: input.method,
          path: input.path,
          statusCode: input.statusCode,
          error: {
            name: error.name,
            message: error.message,
            stack: error.stack,
          },
        }),
      });
    } catch (hookError) {
      this.logger.error(
        'Error reporting webhook failed',
        hookError instanceof Error ? hookError.stack : undefined,
        ErrorReportingService.name,
      );
    }
  }
}
