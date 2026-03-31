import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';

class CoreFlowItemDto {
  @ApiProperty()
  @IsUUID()
  productId!: string;

  @ApiProperty({ minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity!: number;

  @ApiProperty({ minimum: 0 })
  @Type(() => Number)
  @Min(0)
  unitPrice!: number;

  @ApiProperty({ minimum: 0 })
  @Type(() => Number)
  @Min(0)
  taxRate!: number;
}

export class RunCoreFlowDto {
  @ApiProperty()
  @IsUUID()
  customerId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  siteId?: string;

  @ApiProperty()
  @IsUUID()
  warehouseId!: string;

  @ApiProperty()
  @IsUUID()
  technicianUserId!: string;

  @ApiProperty({ type: [CoreFlowItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CoreFlowItemDto)
  items!: CoreFlowItemDto[];

  @ApiPropertyOptional({ default: 'Preventive maintenance post-installation check.' })
  @IsOptional()
  @IsString()
  maintenanceDescription?: string;
}
