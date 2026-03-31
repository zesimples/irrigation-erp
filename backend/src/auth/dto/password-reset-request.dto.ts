import { ApiProperty } from '@nestjs/swagger';
import { IsEmail } from 'class-validator';

export class PasswordResetRequestDto {
  @ApiProperty({ example: 'admin@irri-erp.local' })
  @IsEmail()
  email!: string;
}
