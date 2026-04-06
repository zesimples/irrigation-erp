import { IsDateString, IsInt, IsOptional, Max, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class SetInstallationDateDto {
  @ApiProperty({ description: 'ISO 8601 date string for field installation' })
  @IsDateString()
  installationDate!: string;

  @ApiPropertyOptional({ description: 'Warranty duration in months', default: 12 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(120)
  warrantyMonths?: number;
}
