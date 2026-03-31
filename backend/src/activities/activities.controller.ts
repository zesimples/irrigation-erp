import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { AuthUser } from '../common/types/auth-user';
import { ActivitiesService } from './activities.service';
import { CompleteActivityDto } from './dto/complete-activity.dto';
import { CreateActivityDto } from './dto/create-activity.dto';
import { CreateFollowUpDto } from './dto/create-follow-up.dto';
import { ListActivitiesDto } from './dto/list-activities.dto';

@ApiTags('Activities')
@ApiBearerAuth('access-token')
@Controller('activities')
export class ActivitiesController {
  constructor(private readonly activitiesService: ActivitiesService) {}

  @Post()
  @RequirePermissions('activities.write')
  create(@Body() dto: CreateActivityDto, @CurrentUser() user: AuthUser) {
    return this.activitiesService.create(dto, user.id);
  }

  @Get()
  @RequirePermissions('activities.read')
  list(@Query() query: ListActivitiesDto) {
    return this.activitiesService.list(query);
  }

  @Post(':activityId/complete')
  @RequirePermissions('activities.write')
  complete(
    @Param('activityId') activityId: string,
    @Body() dto: CompleteActivityDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.activitiesService.complete(activityId, dto, user.id);
  }

  @Post(':activityId/follow-up')
  @RequirePermissions('activities.write')
  followUp(
    @Param('activityId') activityId: string,
    @Body() dto: CreateFollowUpDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.activitiesService.createFollowUp(activityId, dto, user.id);
  }
}
