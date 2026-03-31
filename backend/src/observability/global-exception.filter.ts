import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { AppLoggerService } from './app-logger.service';
import { ErrorReportingService } from './error-reporting.service';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  constructor(
    private readonly logger: AppLoggerService,
    private readonly errorReportingService: ErrorReportingService,
  ) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    if (host.getType() !== 'http') {
      throw exception;
    }

    const context = host.switchToHttp();
    const request = context.getRequest<Request>();
    const response = context.getResponse<Response>();

    const isHttpException = exception instanceof HttpException;
    const statusCode = isHttpException
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;

    const payload = isHttpException
      ? exception.getResponse()
      : {
          statusCode,
          message: 'Internal server error',
          error: 'Internal Server Error',
        };

    if (statusCode >= 500) {
      void this.errorReportingService.captureException({
        requestId: request.requestId,
        method: request.method,
        path: request.originalUrl,
        statusCode,
        error: exception,
      });
    } else {
      this.logger.logWithMeta(
        'warn',
        'Handled HTTP exception',
        {
          requestId: request.requestId,
          method: request.method,
          path: request.originalUrl,
          statusCode,
          payload,
        },
        GlobalExceptionFilter.name,
      );
    }

    response.status(statusCode).json(payload);
  }
}
