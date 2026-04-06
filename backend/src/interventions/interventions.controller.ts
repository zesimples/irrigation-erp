import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { AuthUser } from '../common/types/auth-user';
import { CreateInterventionDto } from './dto/create-intervention.dto';
import {
  ApplyBundleDto,
  CreateProposalDto,
  UpdateProposalStatusDto,
} from './dto/create-proposal.dto';
import { InterventionsService } from './interventions.service';
import { ProposalsService } from './proposals.service';

@ApiTags('Interventions')
@ApiBearerAuth('access-token')
@Controller('interventions')
export class InterventionsController {
  constructor(
    private readonly interventionsService: InterventionsService,
    private readonly proposalsService: ProposalsService,
  ) {}

  // ─── Interventions ─────────────────────────────────────────────────────────

  @Post()
  @RequirePermissions('interventions.write')
  @ApiOperation({ summary: 'Create a new intervention' })
  create(@Body() dto: CreateInterventionDto, @CurrentUser() user: AuthUser) {
    return this.interventionsService.createIntervention(dto, user);
  }

  @Get()
  @RequirePermissions('interventions.read')
  @ApiQuery({ name: 'assetId', required: false })
  @ApiOperation({ summary: 'List interventions (optionally filtered by asset)' })
  list(@Query('assetId') assetId?: string) {
    return this.interventionsService.listInterventions(assetId);
  }

  @Get(':id')
  @RequirePermissions('interventions.read')
  @ApiOperation({ summary: 'Get a single intervention with all linked proposals' })
  get(@Param('id') id: string) {
    return this.interventionsService.getIntervention(id);
  }

  // ─── Proposals ─────────────────────────────────────────────────────────────

  @Post(':id/proposals')
  @RequirePermissions('interventions.write')
  @ApiOperation({ summary: 'Create a new proposal linked to this intervention' })
  createProposal(
    @Param('id') interventionId: string,
    @Body() dto: CreateProposalDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.proposalsService.createProposal(
      { ...dto, interventionId },
      user,
    );
  }

  // Standalone proposal (no intervention link)
  @Post('proposals')
  @RequirePermissions('interventions.write')
  @ApiOperation({ summary: 'Create a standalone proposal (not linked to an intervention)' })
  createStandaloneProposal(
    @Body() dto: CreateProposalDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.proposalsService.createProposal(dto, user);
  }

  @Get('proposals/:proposalId')
  @RequirePermissions('interventions.read')
  @ApiOperation({ summary: 'Get a proposal' })
  getProposal(@Param('proposalId') proposalId: string) {
    return this.proposalsService.getProposal(proposalId);
  }

  @Get('proposals/:proposalId/versions')
  @RequirePermissions('interventions.read')
  @ApiOperation({ summary: 'List all versions of a proposal by proposal number' })
  async proposalVersions(@Param('proposalId') proposalId: string) {
    const proposal = await this.proposalsService.getProposal(proposalId);
    return this.proposalsService.listProposalVersions(proposal.proposalNumber);
  }

  @Post('proposals/:proposalId/edit')
  @RequirePermissions('interventions.write')
  @ApiOperation({
    summary:
      'Edit a DRAFT proposal — archives the current version and creates a new one',
  })
  editProposal(
    @Param('proposalId') proposalId: string,
    @Body() dto: CreateProposalDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.proposalsService.editProposal(proposalId, dto, user);
  }

  @Post('proposals/:proposalId/apply-bundle')
  @RequirePermissions('interventions.write')
  @ApiOperation({ summary: 'Apply a bundle template to add line items to a proposal' })
  applyBundle(
    @Param('proposalId') proposalId: string,
    @Body() dto: ApplyBundleDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.proposalsService.applyBundle(proposalId, dto, user);
  }

  @Post('proposals/:proposalId/status')
  @RequirePermissions('interventions.write')
  @ApiOperation({ summary: 'Update proposal status (Send, Accept, Reject)' })
  updateProposalStatus(
    @Param('proposalId') proposalId: string,
    @Body() dto: UpdateProposalStatusDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.proposalsService.updateStatus(proposalId, dto, user);
  }

  @Get('proposals/by-customer/:customerId')
  @RequirePermissions('interventions.read')
  @ApiOperation({ summary: 'List latest proposals for a customer' })
  proposalsByCustomer(@Param('customerId') customerId: string) {
    return this.proposalsService.listProposals(customerId);
  }
}
