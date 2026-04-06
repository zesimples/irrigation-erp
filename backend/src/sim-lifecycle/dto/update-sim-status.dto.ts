import { IsEnum } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { SimCardStatus } from '@prisma/client';

export class UpdateSimStatusDto {
  @ApiProperty({ enum: SimCardStatus })
  @IsEnum(SimCardStatus)
  status!: SimCardStatus;
}
