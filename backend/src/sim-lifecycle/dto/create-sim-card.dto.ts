import { IsEnum, IsOptional, IsString, Length } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SimCardStatus } from '@prisma/client';

export class CreateSimCardDto {
  @ApiProperty({ description: 'ICCID — globally unique SIM identifier (18–22 digits)' })
  @IsString()
  @Length(18, 22)
  iccid!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  carrier?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  dataPlan?: string;

  @ApiPropertyOptional({ enum: SimCardStatus, default: SimCardStatus.ACTIVE })
  @IsOptional()
  @IsEnum(SimCardStatus)
  status?: SimCardStatus;
}
