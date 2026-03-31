import { Controller, Get, INestApplication, Module } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AuthService } from '../../src/auth/auth.service';
import { RequirePermissions } from '../../src/common/decorators/permissions.decorator';
import { RbacGuard } from '../../src/common/guards/rbac.guard';
import { RequestUserGuard } from '../../src/common/guards/request-user.guard';

@Controller('critical')
class CriticalController {
  @Get('reserve')
  @RequirePermissions('inventory.reservations.write')
  reserve() {
    return { ok: true };
  }

  @Get('receive')
  @RequirePermissions('purchasing.receipts.write')
  receive() {
    return { ok: true };
  }

  @Get('install')
  @RequirePermissions('installed_assets.write')
  install() {
    return { ok: true };
  }
}

@Module({
  controllers: [CriticalController],
})
class TestModule {}

describe('Critical endpoint permission matrix', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const users: Record<string, string[]> = {
      admin: [
        'inventory.reservations.write',
        'purchasing.receipts.write',
        'installed_assets.write',
      ],
      inventoryManager: ['inventory.reservations.write'],
      purchasingManager: ['purchasing.receipts.write'],
      fieldCoordinator: ['installed_assets.write'],
    };

    const authServiceMock: Partial<AuthService> = {
      validateAccessToken: jest.fn(async (token: string) => ({
        sub: token,
        jti: `jti-${token}`,
        tokenVersion: 0,
        type: 'access' as const,
      })),
      isAccessTokenRevoked: jest.fn(async () => false),
      getUserContext: jest.fn(async (userId: string) => ({
        id: userId,
        email: `${userId}@local`,
        fullName: userId,
        roles: ['TEST'],
        permissions: users[userId] ?? [],
        tokenVersion: 0,
      })),
    };

    const moduleRef = await Test.createTestingModule({
      imports: [TestModule],
      providers: [
        Reflector,
        RequestUserGuard,
        RbacGuard,
        {
          provide: AuthService,
          useValue: authServiceMock,
        },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.useGlobalGuards(
      moduleRef.get(RequestUserGuard),
      moduleRef.get(RbacGuard),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  const scenarios = [
    { token: 'admin', endpoint: '/critical/reserve', expected: 200 },
    { token: 'admin', endpoint: '/critical/receive', expected: 200 },
    { token: 'admin', endpoint: '/critical/install', expected: 200 },
    { token: 'inventoryManager', endpoint: '/critical/reserve', expected: 200 },
    { token: 'inventoryManager', endpoint: '/critical/receive', expected: 403 },
    { token: 'inventoryManager', endpoint: '/critical/install', expected: 403 },
    { token: 'purchasingManager', endpoint: '/critical/reserve', expected: 403 },
    { token: 'purchasingManager', endpoint: '/critical/receive', expected: 200 },
    { token: 'purchasingManager', endpoint: '/critical/install', expected: 403 },
    { token: 'fieldCoordinator', endpoint: '/critical/reserve', expected: 403 },
    { token: 'fieldCoordinator', endpoint: '/critical/receive', expected: 403 },
    { token: 'fieldCoordinator', endpoint: '/critical/install', expected: 200 },
  ];

  it.each(scenarios)(
    'enforces permissions for $token on $endpoint',
    async ({ token, endpoint, expected }) => {
      await request(app.getHttpServer())
        .get(endpoint)
        .set('authorization', `Bearer ${token}`)
        .expect(expected);
    },
  );
});
