import { ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { WorkflowsController } from '../../src/workflows/workflows.controller';
import { WorkflowsService } from '../../src/workflows/workflows.service';
import { AuthService } from '../../src/auth/auth.service';
import { RequestUserGuard } from '../../src/common/guards/request-user.guard';
import { RbacGuard } from '../../src/common/guards/rbac.guard';
import { Reflector } from '@nestjs/core';

describe('WorkflowsController integration', () => {
  let app: INestApplication;
  const workflowsServiceMock: Partial<WorkflowsService> = {
    runClientToMaintenanceFlow: jest.fn().mockResolvedValue({
      quotationId: 'q1',
      salesOrderId: 'so1',
      reservationId: 'res1',
      installationWorkOrderId: 'wo1',
      installedAssetIds: ['a1'],
      maintenanceWorkOrderId: 'wo2',
      maintenanceStatus: 'COMPLETED',
    }),
  };

  beforeAll(async () => {
    const authServiceMock: Partial<AuthService> = {
      validateAccessToken: jest.fn(async (token: string) => {
        if (token !== 'workflow-token') {
          throw new Error('invalid');
        }

        return {
          sub: 'workflow-user',
          jti: 'workflow-jti',
          tokenVersion: 0,
          type: 'access' as const,
        };
      }),
      isAccessTokenRevoked: jest.fn(async () => false),
      getUserContext: jest.fn(async (userId: string) => {
        if (userId !== 'workflow-user') {
          return null;
        }
        return {
          id: userId,
          email: 'wf@local',
          fullName: 'Workflow User',
          roles: ['SALES_MANAGER'],
          permissions: ['workflows.core_flow.execute'],
          tokenVersion: 0,
        };
      }),
    };

    const moduleRef = await Test.createTestingModule({
      controllers: [WorkflowsController],
      providers: [
        Reflector,
        RequestUserGuard,
        RbacGuard,
        {
          provide: WorkflowsService,
          useValue: workflowsServiceMock,
        },
        {
          provide: AuthService,
          useValue: authServiceMock,
        },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
      }),
    );

    app.useGlobalGuards(
      moduleRef.get(RequestUserGuard),
      moduleRef.get(RbacGuard),
    );

    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects invalid payload', async () => {
    await request(app.getHttpServer())
      .post('/workflows/core-flow/client-to-maintenance')
      .set('authorization', 'Bearer workflow-token')
      .send({
        customerId: 'not-a-uuid',
      })
      .expect(400);
  });

  it('accepts valid payload and returns flow response', async () => {
    const payload = {
      customerId: '11111111-1111-4111-8111-111111111111',
      warehouseId: '22222222-2222-4222-8222-222222222222',
      technicianUserId: '33333333-3333-4333-8333-333333333333',
      items: [
        {
          productId: '44444444-4444-4444-8444-444444444444',
          quantity: 1,
          unitPrice: 100,
          taxRate: 23,
        },
      ],
    };

    await request(app.getHttpServer())
      .post('/workflows/core-flow/client-to-maintenance')
      .set('authorization', 'Bearer workflow-token')
      .send(payload)
      .expect(201)
      .expect((res) => {
        expect(res.body).toMatchObject({
          quotationId: 'q1',
          maintenanceStatus: 'COMPLETED',
        });
      });

    expect(workflowsServiceMock.runClientToMaintenanceFlow).toHaveBeenCalled();
  });
});
