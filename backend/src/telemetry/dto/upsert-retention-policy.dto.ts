import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class UpsertRetentionPolicyDto {
  @ApiProperty({ default: 'mock-local' })
  @IsString()
  @MaxLength(100)
  providerKey!: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @ApiPropertyOptional({ minimum: 1, default: 30 })
  @IsOptional()
  @IsInt()
  @Min(1)
  rawRetentionDays?: number;

  @ApiPropertyOptional({ minimum: 1, default: 365 })
  @IsOptional()
  @IsInt()
  @Min(1)
  normalizedRetentionDays?: number;
}
