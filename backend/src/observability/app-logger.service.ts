import { Injectable, LoggerService } from '@nestjs/common';
import { RequestContextService } from './request-context.service';

type LogLevel = 'log' | 'error' | 'warn' | 'debug' | 'verbose';

interface LogPayload {
  level: LogLevel;
  message: string;
  context?: string;
  requestId?: string;
  trace?: string;
  meta?: Record<string, unknown>;
}

@Injectable()
export class AppLoggerService implements LoggerService {
  constructor(private readonly requestContext: RequestContextService) {}

  log(message: unknown, context?: string): void {
    this.emit({ level: 'log', message: this.stringify(message), context });
  }

  error(message: unknown, trace?: string, context?: string): void {
    this.emit({
      level: 'error',
      message: this.stringify(message),
      context,
      trace,
    });
  }

  warn(message: unknown, context?: string): void {
    this.emit({ level: 'warn', message: this.stringify(message), context });
  }

  debug(message: unknown, context?: string): void {
    this.emit({ level: 'debug', message: this.stringify(message), context });
  }

  verbose(message: unknown, context?: string): void {
    this.emit({ level: 'verbose', message: this.stringify(message), context });
  }

  logWithMeta(
    level: LogLevel,
    message: string,
    meta?: Record<string, unknown>,
    context?: string,
  ): void {
    this.emit({ level, message, meta, context });
  }

  private emit(payload: LogPayload): void {
    const envelope: Record<string, unknown> = {
      timestamp: new Date().toISOString(),
      level: payload.level,
      message: payload.message,
    };

    if (payload.context) {
      envelope.context = payload.context;
    }

    const requestId = payload.requestId ?? this.requestContext.getRequestId();
    if (requestId) {
      envelope.requestId = requestId;
    }

    if (payload.trace) {
      envelope.trace = payload.trace;
    }

    if (payload.meta) {
      envelope.meta = payload.meta;
    }

    const serialized = JSON.stringify(envelope);

    if (payload.level === 'error') {
      process.stderr.write(`${serialized}\n`);
      return;
    }

    process.stdout.write(`${serialized}\n`);
  }

  private stringify(message: unknown): string {
    if (typeof message === 'string') {
      return message;
    }

    try {
      return JSON.stringify(message);
    } catch {
      return String(message);
    }
  }
}
