import { UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RequestUserGuard } from '../../src/common/guards/request-user.guard';

describe('RequestUserGuard', () => {
  it('rejects stale access tokens when tokenVersion changed', async () => {
    const authService = {
      validateAccessToken: jest.fn().mockResolvedValue({
        sub: 'user-1',
        jti: 'jti-1',
        tokenVersion: 0,
        type: 'access',
      }),
      isAccessTokenRevoked: jest.fn().mockResolvedValue(false),
      getUserContext: jest.fn().mockResolvedValue({
        id: 'user-1',
        email: 'u@x',
        fullName: 'User',
        roles: [],
        permissions: [],
        tokenVersion: 1,
      }),
    };

    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(false),
    } as unknown as Reflector;

    const guard = new RequestUserGuard(reflector, authService as never);

    const request = {
      header: (name: string) =>
        name.toLowerCase() === 'authorization' ? 'Bearer valid-token' : undefined,
    };

    const context = {
      getHandler: jest.fn(),
      getClass: jest.fn(),
      switchToHttp: () => ({
        getRequest: () => request,
      }),
    } as never;

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});
