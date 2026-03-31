import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class CreateCustomerSiteDto {
  @ApiProperty({ example: 'NORTH-01' })
  @IsString()
  @MaxLength(30)
  siteCode!: string;

  @ApiProperty({ example: 'North Drip Pilot Area' })
  @IsString()
  @MaxLength(120)
  siteName!: string;

  @ApiPropertyOptional({
    example: { line1: 'Estrada do Norte', city: 'Santarém', country: 'PT' },
  })
  @IsOptional()
  @IsObject()
  address?: Record<string, unknown>;

  @ApiPropertyOptional({ example: 39.236 })
  @IsOptional()
  @IsNumber()
  latitude?: number;

  @ApiPropertyOptional({ example: -8.685 })
  @IsOptional()
  @IsNumber()
  longitude?: number;

  @ApiPropertyOptional({ example: 'DRIP' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  irrigationType?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  active?: boolean;
}
