import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { StockLocationType } from '@prisma/client';
import { IsEnum, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class CreateStockLocationDto {
  @ApiProperty({ example: 'VAN-ANA' })
  @IsString()
  @MaxLength(32)
  code!: string;

  @ApiProperty({ example: 'Ana Technician Van' })
  @IsString()
  @MaxLength(120)
  name!: string;

  @ApiProperty({ enum: StockLocationType })
  @IsEnum(StockLocationType)
  type!: StockLocationType;

  @ApiPropertyOptional({ description: 'Required for WAREHOUSE locations.' })
  @IsOptional()
  @IsUUID()
  warehouseId?: string;

  @ApiPropertyOptional({ description: 'Required for TECHNICIAN_VAN locations.' })
  @IsOptional()
  @IsUUID()
  technicianUserId?: string;
}
