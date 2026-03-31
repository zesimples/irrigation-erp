import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateTechnicianDto {
  @ApiProperty({ example: 'João Silva' })
  @IsString()
  @MaxLength(120)
  fullName!: string;

  @ApiProperty({ example: 'joao@irri-erp.local' })
  @IsEmail()
  email!: string;

  @ApiProperty({ minLength: 8 })
  @IsString()
  @MinLength(8)
  password!: string;

  @ApiProperty({ example: 'JUNIOR', description: 'JUNIOR | MID | SENIOR' })
  @IsString()
  @MaxLength(50)
  skillLevel!: string;

  @ApiPropertyOptional({ example: 'Pump Calibration, Fertigation Controllers' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  certifications?: string;
}
