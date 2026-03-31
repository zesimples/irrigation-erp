import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppLoggerService } from '../../observability/app-logger.service';
import { MetricsService } from '../../observability/metrics.service';

export interface ProviderHttpRequestInput {
  providerKey: string;
  operation: string;
  baseUrl: string;
  path: string;
  query?: Record<string, string | number | undefined>;
  token?: string;
  method?: 'GET' | 'POST';
  body?: unknown;
}

export interface ProviderHttpResponse<TPayload> {
  payload: TPayload;
  statusCode: number;
  requestId?: string;
  durationMs: number;
  rateLimitRemaining?: number;
  rateLimitResetAt?: string;
  nextCursor?: string;
}

@Injectable()
export class ProviderHttpClientService {
  private readonly maxRetries: number;
  private readonly baseBackoffMs: number;
  private readonly timeoutMs: number;

  constructor(
    configService: ConfigService,
    private readonly logger: AppLoggerService,
    private readonly metricsService: MetricsService,
  ) {
    this.maxRetries = configService.get<number>('EQUIPMENT_PROVIDER_MAX_RETRIES', 3);
    this.baseBackoffMs = configService.get<number>('EQUIPMENT_PROVIDER_RETRY_BASE_MS', 500);
    this.timeoutMs = configService.get<number>('EQUIPMENT_PROVIDER_HTTP_TIMEOUT_MS', 15_000);
  }

  async requestJson<TPayload>(input: ProviderHttpRequestInput): Promise<ProviderHttpResponse<TPayload>> {
    const method = input.method ?? 'GET';
    const url = this.buildUrl(input.baseUrl, input.path, input.query);

    let attempt = 0;
    let lastError: Error | null = null;

    while (attempt <= this.maxRetries) {
      const startedAt = Date.now();
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), this.timeoutMs);

      try {
        const response = await fetch(url, {
          method,
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            ...(input.token ? { Authorization: `Bearer ${input.token}` } : {}),
          },
          body: input.body ? JSON.stringify(input.body) : undefined,
          signal: controller.signal,
        });

        const durationMs = Date.now() - startedAt;
        const statusCode = response.status;
        const requestId =
          response.headers.get('x-request-id') ??
          response.headers.get('x-correlation-id') ??
          undefined;

        const retryAfterMs = this.parseRetryAfterMs(response.headers.get('retry-after'));
        const rateLimitRemaining = this.parseIntegerHeader(
          response.headers.get('x-ratelimit-remaining'),
        );
        const rateLimitResetAt = response.headers.get('x-ratelimit-reset') ?? undefined;
        const shouldRetry = statusCode === 429 || statusCode >= 500;

        this.metricsService.observeEquipmentProviderOutbound({
          providerKey: input.providerKey,
          operation: input.operation,
          statusCode,
          durationMs,
          retryAttempt: attempt,
        });

        if (shouldRetry && attempt < this.maxRetries) {
          await this.wait(retryAfterMs ?? this.backoffForAttempt(attempt));
          attempt += 1;
          continue;
        }

        const payload = await this.parsePayload<TPayload>(response);

        if (!response.ok) {
          throw new Error(
            `Provider request failed (${statusCode}) ${input.operation}: ${this.safeErrorMessage(payload)}`,
          );
        }

        return {
          payload,
          statusCode,
          requestId,
          durationMs,
          rateLimitRemaining,
          rateLimitResetAt,
        };
      } catch (error) {
        const durationMs = Date.now() - startedAt;
        const normalized = error instanceof Error ? error : new Error('Unknown provider error');
        lastError = normalized;

        this.metricsService.observeEquipmentProviderOutbound({
          providerKey: input.providerKey,
          operation: input.operation,
          statusCode: 0,
          durationMs,
          retryAttempt: attempt,
          failedBeforeResponse: true,
        });

        const canRetry = attempt < this.maxRetries;
        if (!canRetry) {
          this.logger.logWithMeta(
            'error',
            'Equipment provider request failed',
            {
              providerKey: input.providerKey,
              operation: input.operation,
              attempt,
              url,
              error: normalized.message,
            },
            ProviderHttpClientService.name,
          );
          break;
        }

        await this.wait(this.backoffForAttempt(attempt));
        attempt += 1;
      } finally {
        clearTimeout(timeout);
      }
    }

    throw new Error(
      `Provider request exhausted retries for ${input.operation}: ${lastError?.message ?? 'unknown error'}`,
    );
  }

  private async parsePayload<TPayload>(response: Response): Promise<TPayload> {
    const contentType = response.headers.get('content-type') ?? '';
    if (contentType.includes('application/json')) {
      return (await response.json()) as TPayload;
    }

    const body = await response.text();
    return ({ message: body } as unknown) as TPayload;
  }

  private parseIntegerHeader(raw: string | null): number | undefined {
    if (!raw) {
      return undefined;
    }

    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : undefined;
  }

  private parseRetryAfterMs(raw: string | null): number | undefined {
    if (!raw) {
      return undefined;
    }

    const seconds = Number(raw);
    if (Number.isFinite(seconds)) {
      return Math.max(0, seconds * 1000);
    }

    const parsedDate = Date.parse(raw);
    if (Number.isFinite(parsedDate)) {
      return Math.max(0, parsedDate - Date.now());
    }

    return undefined;
  }

  private buildUrl(baseUrl: string, path: string, query?: Record<string, string | number | undefined>) {
    const url = new URL(path.startsWith('/') ? path : `/${path}`, baseUrl);

    for (const [key, value] of Object.entries(query ?? {})) {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, String(value));
      }
    }

    return url.toString();
  }

  private backoffForAttempt(attempt: number): number {
    const exponential = this.baseBackoffMs * Math.pow(2, attempt);
    const jitter = Math.floor(Math.random() * this.baseBackoffMs);
    return exponential + jitter;
  }

  private safeErrorMessage(payload: unknown): string {
    if (!payload) {
      return 'no payload';
    }

    if (typeof payload === 'string') {
      return payload;
    }

    if (typeof payload === 'object') {
      if ('message' in payload) {
        const candidate = (payload as { message?: unknown }).message;
        if (Array.isArray(candidate)) {
          return candidate.join(', ');
        }

        if (candidate !== undefined) {
          return String(candidate);
        }
      }

      return JSON.stringify(payload);
    }

    return String(payload);
  }

  private async wait(ms: number) {
    await new Promise<void>((resolve) => setTimeout(resolve, ms));
  }
}
