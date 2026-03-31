import { ApiPropertyOptional } from '@nestjs/swagger';
import { EquipmentSyncJobKind } from '@prisma/client';
import { IsEnum, IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class TriggerTelemetrySyncDto {
  @ApiPropertyOptional({ enum: EquipmentSyncJobKind, default: EquipmentSyncJobKind.FULL })
  @IsOptional()
  @IsEnum(EquipmentSyncJobKind)
  jobKind?: EquipmentSyncJobKind;

  @ApiPropertyOptional({ default: 'mock-local' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  providerKey?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 10 })
  @IsOptional()
  @IsInt()
  @Min(1)
  maxAttempts?: number;
}
