import { Global, Module } from '@nestjs/common';
import { SecretsReadinessService } from './secrets-readiness.service';
import { SecretsService } from './secrets.service';
import { SensitiveDataCryptoService } from './sensitive-data-crypto.service';

@Global()
@Module({
  providers: [SecretsService, SecretsReadinessService, SensitiveDataCryptoService],
  exports: [SecretsService, SensitiveDataCryptoService],
})
export class SecretsModule {}
