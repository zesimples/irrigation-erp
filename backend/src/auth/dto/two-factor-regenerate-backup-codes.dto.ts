import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';

export class TwoFactorRegenerateBackupCodesDto {
  @ApiProperty({ description: 'Current TOTP or unused backup code' })
  @IsString()
  @Length(6, 24)
  verificationCode!: string;
}
