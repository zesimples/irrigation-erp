import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class LogoutDto {
  @ApiPropertyOptional({
    description:
      'Optional refresh token to revoke the active session. If omitted, all sessions are revoked.',
  })
  @IsOptional()
  @IsString()
  @MinLength(20)
  @MaxLength(4000)
  refreshToken?: string;
}
