import { Global, Module } from '@nestjs/common';
import { DocumentNumberService } from './services/document-number.service';
import { IdempotencyService } from './services/idempotency.service';

@Global()
@Module({
  providers: [DocumentNumberService, IdempotencyService],
  exports: [DocumentNumberService, IdempotencyService],
})
export class CommonModule {}
