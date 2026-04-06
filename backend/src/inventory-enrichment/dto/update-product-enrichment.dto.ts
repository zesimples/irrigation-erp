import { IsInt, IsOptional, IsString, Min } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateProductEnrichmentDto {
  @ApiPropertyOptional({ description: 'OEM/manufacturer name' })
  @IsOptional()
  @IsString()
  manufacturer?: string;

  @ApiPropertyOptional({ description: 'OEM part or model number' })
  @IsOptional()
  @IsString()
  oemModel?: string;

  @ApiPropertyOptional({ description: 'Supplier replenishment lead time in days' })
  @IsOptional()
  @IsInt()
  @Min(0)
  leadTimeDays?: number;
}
