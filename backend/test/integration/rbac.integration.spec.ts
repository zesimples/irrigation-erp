import { Controller, Get, INestApplication, Module } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AuthService } from '../../src/auth/auth.service';
import { RequirePermissions } from '../../src/common/decorators/permissions.decorator';
import { Public } from '../../src/common/decorators/public.decorator';
import { RbacGuard } from '../../src/common/guards/rbac.guard';
import { RequestUserGuard } from '../../src/common/guards/request-user.guard';

@Controller()
class TestController {
  @Public()
  @Get('/healthz')
  health() {
    return { ok: true };
  }

  @RequirePermissions('demo.read')
  @Get('/secure')
  secure() {
    return { secure: true };
  }
}

@Module({
  controllers: [TestController],
})
class TestModule {}

describe('RBAC integration', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const authServiceMock: Partial<AuthService> = {
      validateAccessToken: jest.fn(async (token: string) => {
        if (token === 'token-good') {
          return {
            sub: 'good-user',
            jti: 'jti-1',
            tokenVersion: 0,
            type: 'access' as const,
          };
        }

        if (token === 'token-no-perm') {
          return {
            sub: 'no-perm-user',
            jti: 'jti-2',
            tokenVersion: 0,
            type: 'access' as const,
          };
        }

        throw new Error('invalid token');
      }),
      isAccessTokenRevoked: jest.fn(async () => false),
      getUserContext: jest.fn(async (userId: string) => {
        if (userId === 'good-user') {
          return {
            id: 'good-user',
            email: 'good@user',
            fullName: 'Good User',
            roles: ['TESTER'],
            permissions: ['demo.read'],
            tokenVersion: 0,
          };
        }

        if (userId === 'no-perm-user') {
          return {
            id: 'no-perm-user',
            email: 'no@perm',
            fullName: 'No Perm User',
            roles: ['TESTER'],
            permissions: [],
            tokenVersion: 0,
          };
        }

        return null;
      }),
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

  it('allows public route', async () => {
    await request(app.getHttpServer()).get('/healthz').expect(200);
  });

  it('blocks protected route when missing bearer token', async () => {
    await request(app.getHttpServer()).get('/secure').expect(401);
  });

  it('blocks protected route when permission is missing', async () => {
    await request(app.getHttpServer())
      .get('/secure')
      .set('authorization', 'Bearer token-no-perm')
      .expect(403);
  });

  it('allows protected route with proper permission', async () => {
    await request(app.getHttpServer())
      .get('/secure')
      .set('authorization', 'Bearer token-good')
      .expect(200)
      .expect({ secure: true });
  });
});
