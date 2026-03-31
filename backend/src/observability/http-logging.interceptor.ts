import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { Observable } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { AppLoggerService } from './app-logger.service';
import { MetricsService } from './metrics.service';

@Injectable()
export class HttpLoggingInterceptor implements NestInterceptor {
  constructor(
    private readonly logger: AppLoggerService,
    private readonly metricsService: MetricsService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const startedAt = process.hrtime.bigint();
    const request = context.switchToHttp().getRequest<Request>();
    const response = context.switchToHttp().getResponse<Response>();

    return next.handle().pipe(
      finalize(() => {
        const elapsedNs = process.hrtime.bigint() - startedAt;
        const durationMs = Number(elapsedNs) / 1_000_000;

        const route =
          `${request.baseUrl ?? ''}${request.route?.path ?? request.path ?? request.originalUrl}` ||
          '/';

        this.metricsService.observeHttpRequest({
          method: request.method,
          route,
          statusCode: response.statusCode,
          durationMs,
        });

        this.logger.logWithMeta(
          'log',
          'HTTP request completed',
          {
            method: request.method,
            path: request.originalUrl,
            route,
            statusCode: response.statusCode,
            durationMs: Number(durationMs.toFixed(2)),
            userAgent: request.header('user-agent') ?? null,
            ip: request.ip,
          },
          HttpLoggingInterceptor.name,
        );
      }),
    );
  }
}
