import { IsString, Length } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class AssignSimDto {
  @ApiProperty({ description: 'ICCID of the SIM card to assign to this asset' })
  @IsString()
  @Length(18, 22)
  iccid!: string;
}
