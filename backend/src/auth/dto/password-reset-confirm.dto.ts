import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class PasswordResetConfirmDto {
  @ApiProperty({ description: 'Reset token delivered through out-of-band channel' })
  @IsString()
  @MinLength(20)
  @MaxLength(512)
  token!: string;

  @ApiProperty({ description: 'New password that satisfies password policy' })
  @IsString()
  @MinLength(8)
  @MaxLength(256)
  newPassword!: string;
}
