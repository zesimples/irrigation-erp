import { IsArray, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateTimelineNoteDto {
  @IsString()
  @MaxLength(4000)
  body!: string;

  @IsOptional()
  @IsArray()
  attachments?: Array<Record<string, unknown>>;
}
