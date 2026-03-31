export interface SecretProvider {
  readonly kind: 'env' | 'file';
  getSecret(secretName: string): string | undefined;
}
