import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from './prisma/prisma.service';
import { Public } from './common/decorators/public.decorator';

@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get()
  health() {
    return {
      status: 'ok',
      service: 'irrigation-erp-backend',
      time: new Date().toISOString(),
    };
  }

  @Public()
  @Get('live')
  liveness() {
    return {
      status: 'live',
      service: 'irrigation-erp-backend',
      time: new Date().toISOString(),
    };
  }

  @Public()
  @Get('ready')
  async readiness() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      throw new ServiceUnavailableException('Database is not ready');
    }

    return {
      status: 'ready',
      service: 'irrigation-erp-backend',
      time: new Date().toISOString(),
      checks: {
        database: 'up',
      },
    };
  }
}
