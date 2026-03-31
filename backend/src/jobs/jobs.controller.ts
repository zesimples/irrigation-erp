import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { AuthUser } from '../common/types/auth-user';
import { EnqueueJobDto } from './dto/enqueue-job.dto';
import { JobsService } from './jobs.service';

@ApiTags('Jobs')
@ApiBearerAuth('access-token')
@Controller('jobs')
export class JobsController {
  constructor(private readonly jobsService: JobsService) {}

  @Post()
  @RequirePermissions('jobs.write')
  enqueue(@Body() dto: EnqueueJobDto, @CurrentUser() user: AuthUser) {
    return this.jobsService.enqueue(dto.type, dto.payload, user.id, {
      maxAttempts: dto.maxAttempts,
      availableAt: dto.availableAt ? new Date(dto.availableAt) : undefined,
    });
  }

  @Get()
  @RequirePermissions('jobs.read')
  list(@Query('limit') limit?: string) {
    return this.jobsService.list(limit ? Number(limit) : 100);
  }

  @Get(':jobId')
  @RequirePermissions('jobs.read')
  get(@Param('jobId') jobId: string) {
    return this.jobsService.get(jobId);
  }

  @Post(':jobId/retry')
  @RequirePermissions('jobs.write')
  retry(@Param('jobId') jobId: string) {
    return this.jobsService.retry(jobId);
  }
}
