import { SecretProvider } from './secret-provider.interface';

export class EnvSecretProvider implements SecretProvider {
  readonly kind = 'env' as const;

  getSecret(secretName: string): string | undefined {
    const value = process.env[secretName];

    if (value === undefined || value === null) {
      return undefined;
    }

    const normalized = value.trim();
    return normalized.length > 0 ? normalized : undefined;
  }
}
