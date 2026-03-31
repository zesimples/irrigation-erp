import { ApiPropertyOptional } from '@nestjs/swagger';
import { EquipmentSyncRunStatus } from '@prisma/client';
import { IsEnum, IsInt, IsOptional, Min } from 'class-validator';

export class ListTelemetrySyncRunsDto {
  @ApiPropertyOptional({ minimum: 1, maximum: 200, default: 50 })
  @IsOptional()
  @IsInt()
  @Min(1)
  limit?: number;

  @ApiPropertyOptional({ enum: EquipmentSyncRunStatus })
  @IsOptional()
  @IsEnum(EquipmentSyncRunStatus)
  status?: EquipmentSyncRunStatus;
}
