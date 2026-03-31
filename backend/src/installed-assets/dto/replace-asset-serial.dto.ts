import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class ReplaceAssetSerialDto {
  @ApiProperty({ example: 'serial-new-uuid' })
  @IsString()
  newSerialUnitId!: string;

  @ApiProperty({ example: 'Failed pressure sensor chain, swapped hardware.' })
  @IsString()
  @MaxLength(300)
  reason!: string;

  @ApiPropertyOptional({ example: 'wo-uuid-optional' })
  @IsOptional()
  @IsString()
  workOrderId?: string;
}
