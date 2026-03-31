import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateWarehouseDto {
  @ApiProperty({ example: 'MAIN' })
  @IsString()
  @MaxLength(20)
  code!: string;

  @ApiProperty({ example: 'Main Operations Warehouse' })
  @IsString()
  @MaxLength(120)
  name!: string;

  @ApiPropertyOptional({ example: 'Leiria Industrial Zone' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  location?: string;
}
