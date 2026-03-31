import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class IngestTelemetryDto {
  @ApiPropertyOptional({ default: 'mock-local' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  providerKey?: string;
}
