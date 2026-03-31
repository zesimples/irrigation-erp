import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AuthUser } from '../common/types/auth-user';
import { AdminScaffoldService } from './admin-scaffold.service';
import { AdminScaffoldEntityKey } from './admin-scaffold.types';
import { ListAdminScaffoldRecordsDto } from './dto/list-admin-scaffold-records.dto';
import { ValidateAdminScaffoldPayloadDto } from './dto/validate-admin-scaffold-payload.dto';

@ApiTags('Admin Scaffold')
@ApiBearerAuth('access-token')
@Controller('admin/scaffold')
export class AdminScaffoldController {
  constructor(private readonly adminScaffoldService: AdminScaffoldService) {}

  @Get('entities')
  listEntities(@CurrentUser() user: AuthUser) {
    return this.adminScaffoldService.listEntities(user);
  }

  @Get(':entityKey')
  listRecords(
    @Param('entityKey') entityKey: AdminScaffoldEntityKey,
    @Query() query: ListAdminScaffoldRecordsDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.adminScaffoldService.list(entityKey, user, query);
  }

  @Get(':entityKey/:recordId')
  getRecord(
    @Param('entityKey') entityKey: AdminScaffoldEntityKey,
    @Param('recordId') recordId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.adminScaffoldService.get(entityKey, recordId, user);
  }

  @Post(':entityKey/validate')
  validatePayload(
    @Param('entityKey') entityKey: AdminScaffoldEntityKey,
    @Body() dto: ValidateAdminScaffoldPayloadDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.adminScaffoldService.validatePayload(
      entityKey,
      dto.operation,
      dto.payload,
      user,
      dto.recordId,
    );
  }

  @Post(':entityKey')
  createRecord(
    @Param('entityKey') entityKey: AdminScaffoldEntityKey,
    @Body() payload: Record<string, unknown>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.adminScaffoldService.create(entityKey, payload, user);
  }

  @Patch(':entityKey/:recordId')
  updateRecord(
    @Param('entityKey') entityKey: AdminScaffoldEntityKey,
    @Param('recordId') recordId: string,
    @Body() payload: Record<string, unknown>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.adminScaffoldService.update(entityKey, recordId, payload, user);
  }
}
