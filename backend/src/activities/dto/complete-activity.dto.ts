import { IsOptional, IsString, MaxLength } from 'class-validator';

export class CompleteActivityDto {
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  completionNote?: string;
}
