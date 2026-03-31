import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length, MaxLength, MinLength } from 'class-validator';

export class TwoFactorDisableDto {
  @ApiProperty({ description: 'Current account password' })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password!: string;

  @ApiProperty({ description: 'Current TOTP or unused backup code' })
  @IsString()
  @Length(6, 24)
  verificationCode!: string;
}
