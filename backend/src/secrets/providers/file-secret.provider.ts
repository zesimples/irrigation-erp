import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { SecretProvider } from './secret-provider.interface';

export class FileSecretProvider implements SecretProvider {
  readonly kind = 'file' as const;

  constructor(private readonly baseDirectory: string) {}

  getSecret(secretName: string): string | undefined {
    const filePath = join(this.baseDirectory, secretName);

    if (!existsSync(filePath)) {
      return undefined;
    }

    const value = readFileSync(filePath, 'utf8').trim();
    return value.length > 0 ? value : undefined;
  }
}
