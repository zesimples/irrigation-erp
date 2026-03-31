import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { AuthUser } from '../common/types/auth-user';
import { CreateTimelineNoteDto } from './dto/create-note.dto';
import { TimelineService } from './timeline.service';

@ApiTags('Timeline')
@ApiBearerAuth('access-token')
@Controller('timeline')
export class TimelineController {
  constructor(private readonly timelineService: TimelineService) {}

  @Get(':entityType/:entityId')
  @RequirePermissions('timeline.read')
  getTimeline(
    @Param('entityType') entityType: string,
    @Param('entityId') entityId: string,
    @Query('take') take?: string,
  ) {
    return this.timelineService.getTimeline(entityType, entityId, take ? Number(take) : 100);
  }

  @Post(':entityType/:entityId/notes')
  @RequirePermissions('timeline.write')
  addNote(
    @Param('entityType') entityType: string,
    @Param('entityId') entityId: string,
    @Body() dto: CreateTimelineNoteDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.timelineService.addNote(entityType, entityId, dto.body, user.id, dto.attachments);
  }
}
