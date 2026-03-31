import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { WorkOrderPriority } from '@prisma/client';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';

export class UpsertTelemetryAlertRuleDto {
  @ApiProperty({ example: 'DEFAULT_SOIL_PROBE' })
  @IsString()
  @MaxLength(80)
  code!: string;

  @ApiProperty({ example: 'Default Soil Probe Monitoring Rule' })
  @IsString()
  @MaxLength(200)
  name!: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @ApiPropertyOptional({ example: 'SOIL_PROBE' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  equipmentType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  customerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  siteId?: string;

  @ApiPropertyOptional({ minimum: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  noDataTimeoutMinutes?: number;

  @ApiPropertyOptional({ minimum: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  batteryLowThreshold?: number;

  @ApiPropertyOptional({ minimum: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  signalLowThreshold?: number;

  @ApiPropertyOptional({ example: 'moisturePct' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  sensorMetricKey?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  sensorMinValue?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  sensorMaxValue?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  sensorDriftThreshold?: number;

  @ApiPropertyOptional({ enum: WorkOrderPriority })
  @IsOptional()
  @IsEnum(WorkOrderPriority)
  priorityOverride?: WorkOrderPriority;
}
