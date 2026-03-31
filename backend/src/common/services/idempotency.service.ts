import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { createHash } from 'crypto';
import { IdempotencyStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class IdempotencyService {
  constructor(private readonly prisma: PrismaService) {}

  private requestHash(payload: unknown): string {
    return createHash('sha256').update(JSON.stringify(payload)).digest('hex');
  }

  async execute<T>(params: {
    scope: string;
    key?: string;
    payload: unknown;
    actorId?: string;
    execute: () => Promise<T>;
  }): Promise<T> {
    const { scope, key, payload, actorId } = params;

    if (!key) {
      throw new BadRequestException('x-idempotency-key header is required');
    }

    const hash = this.requestHash(payload);

    try {
      await this.prisma.idempotencyKey.create({
        data: {
          scope,
          key,
          requestHash: hash,
          status: IdempotencyStatus.IN_PROGRESS,
          createdById: actorId,
        },
      });
    } catch {
      const existing = await this.prisma.idempotencyKey.findUnique({
        where: {
          scope_key: {
            scope,
            key,
          },
        },
      });

      if (!existing) {
        throw new ConflictException('Unable to claim idempotency key');
      }

      if (existing.requestHash !== hash) {
        throw new ConflictException(
          'Idempotency key already used with a different payload',
        );
      }

      if (existing.status === IdempotencyStatus.COMPLETED) {
        return existing.responseData as T;
      }

      if (existing.status === IdempotencyStatus.IN_PROGRESS) {
        throw new ConflictException('Idempotent request is still processing');
      }

      throw new ConflictException('Idempotency key previously failed');
    }

    try {
      const response = await params.execute();
      await this.prisma.idempotencyKey.update({
        where: {
          scope_key: {
            scope,
            key,
          },
        },
        data: {
          status: IdempotencyStatus.COMPLETED,
          responseData: response as Prisma.InputJsonValue,
          completedAt: new Date(),
        },
      });

      return response;
    } catch (error) {
      await this.prisma.idempotencyKey.update({
        where: {
          scope_key: {
            scope,
            key,
          },
        },
        data: {
          status: IdempotencyStatus.FAILED,
          errorMessage: error instanceof Error ? error.message : 'Unknown error',
          completedAt: new Date(),
        },
      });
      throw error;
    }
  }
}
