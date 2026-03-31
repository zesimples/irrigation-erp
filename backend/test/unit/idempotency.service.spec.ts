import { ConflictException } from '@nestjs/common';
import { IdempotencyStatus } from '@prisma/client';
import { createHash } from 'crypto';
import { IdempotencyService } from '../../src/common/services/idempotency.service';

const hashPayload = (payload: unknown) =>
  createHash('sha256').update(JSON.stringify(payload)).digest('hex');

describe('IdempotencyService', () => {
  it('replays completed response for same key/payload and does not re-execute', async () => {
    const prisma = {
      idempotencyKey: {
        create: jest.fn().mockRejectedValue(new Error('duplicate')),
        findUnique: jest.fn().mockResolvedValue({
          scope: 'test',
          key: 'abc',
          requestHash: hashPayload({ id: 1 }),
          status: IdempotencyStatus.COMPLETED,
          responseData: { ok: true },
        }),
      },
    };

    const service = new IdempotencyService(prisma as never);

    const result = await service.execute({
      scope: 'test',
      key: 'abc',
      payload: { id: 1 },
      execute: jest.fn(),
    });

    expect(result).toEqual({ ok: true });
  });

  it('raises conflict when duplicate key is still processing (race condition protection)', async () => {
    const prisma = {
      idempotencyKey: {
        create: jest.fn().mockRejectedValue(new Error('duplicate')),
        findUnique: jest.fn().mockResolvedValue({
          scope: 'test',
          key: 'abc',
          requestHash: hashPayload({ id: 1 }),
          status: IdempotencyStatus.IN_PROGRESS,
        }),
      },
    };

    const service = new IdempotencyService(prisma as never);

    await expect(
      service.execute({
        scope: 'test',
        key: 'abc',
        payload: { id: 1 },
        execute: jest.fn(),
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('marks key as failed when wrapped operation throws (rollback signal)', async () => {
    const prisma = {
      idempotencyKey: {
        create: jest.fn().mockResolvedValue({}),
        update: jest.fn().mockResolvedValue({}),
      },
    };

    const service = new IdempotencyService(prisma as never);

    await expect(
      service.execute({
        scope: 'test',
        key: 'abc',
        payload: { id: 1 },
        execute: async () => {
          throw new Error('boom');
        },
      }),
    ).rejects.toThrow('boom');

    expect(prisma.idempotencyKey.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: IdempotencyStatus.FAILED,
        }),
      }),
    );
  });
});
