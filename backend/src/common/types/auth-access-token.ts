export interface AccessTokenPayload {
  sub: string;
  jti: string;
  tokenVersion: number;
  type: 'access';
  iat?: number;
  exp?: number;
}
