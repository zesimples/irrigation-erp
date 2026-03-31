import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBooleanString, IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class ListTelemetryQuarantineDto {
  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBooleanString()
  unresolvedOnly?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 200, default: 50 })
  @IsOptional()
  @IsInt()
  @Min(1)
  limit?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  providerKey?: string;
}
