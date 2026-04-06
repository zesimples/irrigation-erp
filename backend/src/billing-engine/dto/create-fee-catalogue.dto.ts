import { IsBoolean, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';

export class CreateFeeCatalogueDto {
  @ApiProperty({ description: 'Unique code, e.g. SIM_ANNUAL_FEE' })
  @IsString()
  code!: string;

  @ApiProperty({ description: 'Human-readable name' })
  @IsString()
  name!: string;

  @ApiProperty({ description: 'Unit price for annual billing', type: Number })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  unitPrice!: number;

  @ApiPropertyOptional({ default: 'EUR' })
  @IsOptional()
  @IsString()
  currency?: string;
}

export class UpdateFeeCatalogueDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ type: Number })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  unitPrice?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  active?: boolean;
}
