import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { AuthUser } from '../common/types/auth-user';
import { CrmService } from './crm.service';
import { CreateCustomerContactDto } from './dto/create-customer-contact.dto';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { CreateCustomerSiteDto } from './dto/create-customer-site.dto';

@ApiTags('CRM')
@ApiBearerAuth('access-token')
@Controller('crm/customers')
export class CrmController {
  constructor(private readonly crmService: CrmService) {}

  @Get()
  @RequirePermissions('crm.customers.read')
  listCustomers(
    @CurrentUser() user: AuthUser,
    @Query('filterId') filterId?: string,
    @Query('domain') domain?: string,
  ) {
    return this.crmService.listCustomers(user, { filterId, domain });
  }

  @Get(':customerId')
  @RequirePermissions('crm.customers.read')
  getCustomer(@Param('customerId') customerId: string) {
    return this.crmService.getCustomer(customerId);
  }

  @Post()
  @RequirePermissions('crm.customers.write')
  createCustomer(
    @Body() dto: CreateCustomerDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.crmService.createCustomer(dto, user.id);
  }

  @Post(':customerId/sites')
  @RequirePermissions('crm.customers.write')
  createSite(
    @Param('customerId') customerId: string,
    @Body() dto: CreateCustomerSiteDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.crmService.createSite(customerId, dto, user.id);
  }

  @Post(':customerId/contacts')
  @RequirePermissions('crm.customers.write')
  createContact(
    @Param('customerId') customerId: string,
    @Body() dto: CreateCustomerContactDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.crmService.createContact(customerId, dto, user.id);
  }
}
