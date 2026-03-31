import { authenticator } from 'otplib';
import { TwoFactorAuthService } from '../../src/auth/two-factor-auth.service';

describe('TwoFactorAuthService', () => {
  const adminUser = {
    id: '11111111-1111-1111-1111-111111111111',
    email: 'admin@irri-erp.local',
    fullName: 'Admin',
    roles: ['ADMIN'],
    permissions: [],
    tokenVersion: 0,
  };

  function buildService() {
    const state: {
      secret?: {
        id: string;
        userId: string;
        encryptedSecret: string;
        secretIv: string;
        secretAuthTag: string;
        confirmedAt: Date | null;
      };
      backupCodes: Array<{ userId: string; codeHash: string; codeHint: string; consumedAt: Date | null }>;
    } = {
      backupCodes: [],
    };

    const prisma = {
      userTwoFactorSecret: {
        findUnique: jest.fn(async ({ where }: { where: { userId: string } }) => {
          if (state.secret?.userId === where.userId) {
            return state.secret;
          }
          return null;
        }),
        upsert: jest.fn(async ({ update, create }: { update: any; create: any }) => {
          if (state.secret) {
            state.secret = {
              ...state.secret,
              ...update,
            };
            return state.secret;
          }

          state.secret = {
            id: 'secret-id',
            ...create,
            confirmedAt: null,
          };

          return state.secret;
        }),
        update: jest.fn(async ({ where, data }: { where: { id: string }; data: any }) => {
          if (!state.secret || state.secret.id !== where.id) {
            throw new Error('secret not found');
          }

          state.secret = {
            ...state.secret,
            ...data,
          };

          return state.secret;
        }),
        deleteMany: jest.fn(async () => ({ count: 1 })),
      },
      userTwoFactorBackupCode: {
        count: jest.fn(async ({ where }: { where: { userId: string; consumedAt: null } }) =>
          state.backupCodes.filter(
            (entry) => entry.userId === where.userId && entry.consumedAt === null,
          ).length,
        ),
        deleteMany: jest.fn(async ({ where }: { where: { userId: string } }) => {
          state.backupCodes = state.backupCodes.filter((entry) => entry.userId !== where.userId);
          return { count: 1 };
        }),
        createMany: jest.fn(async ({ data }: { data: Array<any> }) => {
          state.backupCodes = data.map((entry) => ({
            userId: entry.userId,
            codeHash: entry.codeHash,
            codeHint: entry.codeHint,
            consumedAt: null,
          }));
          return { count: data.length };
        }),
        updateMany: jest.fn(async ({ where }: { where: { userId: string; codeHash: string; consumedAt: null } }) => {
          const target = state.backupCodes.find(
            (entry) =>
              entry.userId === where.userId &&
              entry.codeHash === where.codeHash &&
              entry.consumedAt === null,
          );

          if (!target) {
            return { count: 0 };
          }

          target.consumedAt = new Date();
          return { count: 1 };
        }),
      },
      user: {
        update: jest.fn(async () => ({ id: adminUser.id })),
      },
      $transaction: jest.fn(async (handler: (tx: any) => Promise<void>) => {
        await handler(prisma);
      }),
    };

    const crypto = {
      encrypt: jest.fn((input: string) => ({
        cipherText: input,
        iv: 'iv',
        authTag: 'tag',
      })),
      decrypt: jest.fn((value: { cipherText: string }) => value.cipherText),
      hmacLikeHash: jest.fn((input: string) => `hash:${input}`),
    };

    const service = new TwoFactorAuthService(prisma as never, crypto as never);
    return { service, state };
  }

  it('enrolls and confirms TOTP setup with backup code generation', async () => {
    const { service, state } = buildService();

    const enrollment = await service.initiateEnrollment(adminUser as never);
    expect(enrollment.manualEntryKey).toBeDefined();

    const code = authenticator.generate(enrollment.manualEntryKey);
    const confirmed = await service.confirmEnrollment(adminUser as never, code);

    expect(confirmed.enabled).toBe(true);
    expect(confirmed.backupCodes).toHaveLength(8);
    expect(state.secret?.confirmedAt).toBeInstanceOf(Date);
    expect(state.backupCodes).toHaveLength(8);
  });

  it('accepts backup code as login challenge fallback', async () => {
    const { service } = buildService();

    const enrollment = await service.initiateEnrollment(adminUser as never);
    const code = authenticator.generate(enrollment.manualEntryKey);
    const confirmed = await service.confirmEnrollment(adminUser as never, code);

    const backupCode = confirmed.backupCodes[0];
    const method = await service.verifyLoginChallengeCode(adminUser.id, backupCode);

    expect(method).toBe('backup');
  });
});
