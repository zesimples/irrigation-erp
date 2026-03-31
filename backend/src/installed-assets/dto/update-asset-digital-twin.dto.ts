import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class UpdateAssetDigitalTwinDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  firmwareVersion?: string;

  @ApiPropertyOptional({ description: 'Installation depth in centimeters' })
  @IsOptional()
  @Type(() => Number)
  @Min(0)
  installationDepthCm?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  irrigationZone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  cropContext?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  soilContext?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  lastCalibrationAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  calibrationIntervalDays?: number;
}
