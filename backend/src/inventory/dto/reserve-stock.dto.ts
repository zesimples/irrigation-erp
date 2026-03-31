import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';

export class ReserveStockDto {
  @ApiPropertyOptional({
    description: 'Legacy source warehouse id. Converted internally to its stock location.',
  })
  @IsOptional()
  @IsUUID()
  warehouseId?: string;

  @ApiPropertyOptional({
    description: 'Source stock location id (warehouse / technician van / field).',
  })
  @IsOptional()
  @IsUUID()
  sourceLocationId?: string;
}
