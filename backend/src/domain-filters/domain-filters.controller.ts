import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { AuthUser } from '../common/types/auth-user';
import { CreateDomainFilterDto } from './dto/create-domain-filter.dto';
import { ListDomainFiltersDto } from './dto/list-domain-filters.dto';
import { DomainFiltersService } from './domain-filters.service';

@ApiTags('Domain Filters')
@ApiBearerAuth('access-token')
@Controller('domain-filters')
export class DomainFiltersController {
  constructor(private readonly domainFiltersService: DomainFiltersService) {}

  @Post()
  @RequirePermissions('domain_filters.write')
  create(@Body() dto: CreateDomainFilterDto, @CurrentUser() user: AuthUser) {
    return this.domainFiltersService.create(dto, user);
  }

  @Get()
  @RequirePermissions('domain_filters.read')
  list(@Query() query: ListDomainFiltersDto, @CurrentUser() user: AuthUser) {
    return this.domainFiltersService.list(query, user);
  }
}
