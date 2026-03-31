import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length, MaxLength, MinLength } from 'class-validator';

export class VerifyTwoFactorDto {
  @ApiProperty({ description: 'Challenge identifier issued by /auth/login' })
  @IsString()
  @MinLength(10)
  @MaxLength(128)
  challengeId!: string;

  @ApiProperty({ description: 'Temporary challenge token issued by /auth/login' })
  @IsString()
  @MinLength(20)
  @MaxLength(4000)
  challengeToken!: string;

  @ApiProperty({
    description:
      '2FA code from authenticator app or an unused backup code (hyphens allowed)',
  })
  @IsString()
  @Length(6, 24)
  code!: string;
}
