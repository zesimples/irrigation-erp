import { Global, Module } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { AppLoggerService } from './app-logger.service';
import { ErrorReportingService } from './error-reporting.service';
import { GlobalExceptionFilter } from './global-exception.filter';
import { HttpLoggingInterceptor } from './http-logging.interceptor';
import { MetricsController } from './metrics.controller';
import { MetricsService } from './metrics.service';
import { RequestContextMiddleware } from './request-context.middleware';
import { RequestContextService } from './request-context.service';

@Global()
@Module({
  controllers: [MetricsController],
  providers: [
    RequestContextService,
    RequestContextMiddleware,
    AppLoggerService,
    MetricsService,
    ErrorReportingService,
    {
      provide: APP_INTERCEPTOR,
      useClass: HttpLoggingInterceptor,
    },
    {
      provide: APP_FILTER,
      useClass: GlobalExceptionFilter,
    },
  ],
  exports: [
    RequestContextService,
    RequestContextMiddleware,
    AppLoggerService,
    MetricsService,
    ErrorReportingService,
  ],
})
export class ObservabilityModule {}
