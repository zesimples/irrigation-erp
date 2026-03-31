import { Injectable } from '@nestjs/common';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto';
import { SecretsService } from './secrets.service';

interface EncryptedValue {
  cipherText: string;
  iv: string;
  authTag: string;
}

@Injectable()
export class SensitiveDataCryptoService {
  private readonly key: Buffer;
  private readonly algorithm = 'aes-256-gcm';

  constructor(private readonly secretsService: SecretsService) {
    const keyMaterial = this.secretsService.getRequiredSecret('APP_ENCRYPTION_KEY', {
      minLength: 32,
    });

    this.key = createHash('sha256').update(keyMaterial).digest();
  }

  encrypt(plaintext: string): EncryptedValue {
    const iv = randomBytes(12);
    const cipher = createCipheriv(this.algorithm, this.key, iv);

    const cipherText = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]).toString('base64');

    return {
      cipherText,
      iv: iv.toString('base64'),
      authTag: cipher.getAuthTag().toString('base64'),
    };
  }

  decrypt(value: EncryptedValue): string {
    const decipher = createDecipheriv(
      this.algorithm,
      this.key,
      Buffer.from(value.iv, 'base64'),
    );

    decipher.setAuthTag(Buffer.from(value.authTag, 'base64'));

    return Buffer.concat([
      decipher.update(Buffer.from(value.cipherText, 'base64')),
      decipher.final(),
    ]).toString('utf8');
  }

  hmacLikeHash(input: string): string {
    return createHash('sha256').update(this.key).update(':').update(input).digest('hex');
  }
}
