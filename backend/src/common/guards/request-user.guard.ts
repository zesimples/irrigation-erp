import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { AuthService } from '../../auth/auth.service';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';

@Injectable()
export class RequestUserGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly authService: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request>();
    const authorization = request.header('authorization');

    if (!authorization || !authorization.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing Bearer token');
    }

    const token = authorization.slice('Bearer '.length).trim();
    if (!token) {
      throw new UnauthorizedException('Empty Bearer token');
    }

    const payload = await this.authService.validateAccessToken(token);

    if (await this.authService.isAccessTokenRevoked(payload.jti)) {
      throw new UnauthorizedException('Access token revoked');
    }

    const user = await this.authService.getUserContext(payload.sub);

    if (!user) {
      throw new UnauthorizedException('Unknown user');
    }

    if (user.tokenVersion !== payload.tokenVersion) {
      throw new UnauthorizedException('Access token is stale');
    }

    request.auth = payload;
    request.user = user;

    return true;
  }
}
