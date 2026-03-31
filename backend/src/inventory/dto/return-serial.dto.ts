import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class ReturnSerialDto {
  @ApiProperty()
  @IsUUID()
  targetLocationId!: string;

  @ApiPropertyOptional({ example: 'Returned after maintenance.' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}
