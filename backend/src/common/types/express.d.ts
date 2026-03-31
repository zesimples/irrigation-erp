import { AccessTokenPayload } from './auth-access-token';
import { AuthUser } from './auth-user';

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      auth?: AccessTokenPayload;
      requestId?: string;
    }
  }
}

export {};
