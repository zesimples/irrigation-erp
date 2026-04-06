import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, ProposalStatus } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { DocumentNumberService } from '../common/services/document-number.service';
import { AuthUser } from '../common/types/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import {
  ApplyBundleDto,
  CreateProposalDto,
  ProposalLineItemDto,
  UpdateProposalStatusDto,
} from './dto/create-proposal.dto';

@Injectable()
export class ProposalsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly documentNumberService: DocumentNumberService,
  ) {}

  async createProposal(dto: CreateProposalDto, user: AuthUser) {
    const [customer, intervention] = await Promise.all([
      this.prisma.customer.findUnique({ where: { id: dto.customerId } }),
      dto.interventionId
        ? this.prisma.intervention.findUnique({ where: { id: dto.interventionId } })
        : Promise.resolve(null),
    ]);

    if (!customer) throw new NotFoundException(`Customer ${dto.customerId} not found`);
    if (dto.interventionId && !intervention) {
      throw new NotFoundException(`Intervention ${dto.interventionId} not found`);
    }

    // Check M8 warranty/contract coverage if linked to an intervention
    let coverageBanner: string | null = null;
    if (intervention) {
      coverageBanner = await this.checkContractCoverage(
        intervention.installedAssetId,
        customer.id,
      );
    }

    const lineItems = await this.resolveLineItems(dto.lineItems);
    const { totalNet, totalGross } = this.computeTotals(lineItems);

    const proposalNumber = await this.documentNumberService.next('PRP');

    const proposal = await this.prisma.proposal.create({
      data: {
        proposalNumber,
        version: 1,
        interventionId: dto.interventionId,
        customerId: dto.customerId,
        currency: dto.currency ?? 'EUR',
        notes: dto.notes,
        totalNet: new Prisma.Decimal(totalNet),
        totalGross: new Prisma.Decimal(totalGross),
        createdById: user.id,
        lineItems: {
          create: lineItems,
        },
      },
      include: { lineItems: true },
    });

    await this.auditService.log({
      actorId: user.id,
      action: 'CREATE_PROPOSAL',
      entityName: 'Proposal',
      entityId: proposal.id,
      afterData: {
        proposalNumber: proposal.proposalNumber,
        version: proposal.version,
        totalGross: proposal.totalGross,
      },
    });

    return { proposal, coverageBanner };
  }

  async editProposal(proposalId: string, dto: CreateProposalDto, user: AuthUser) {
    const existing = await this.prisma.proposal.findUnique({
      where: { id: proposalId },
    });

    if (!existing) throw new NotFoundException(`Proposal ${proposalId} not found`);

    if (existing.status !== ProposalStatus.DRAFT) {
      throw new BadRequestException(
        `Cannot edit a ${existing.status} proposal — only DRAFT proposals can be versioned`,
      );
    }

    const lineItems = await this.resolveLineItems(dto.lineItems);
    const { totalNet, totalGross } = this.computeTotals(lineItems);

    const newVersion = existing.version + 1;

    const [, newProposal] = await this.prisma.$transaction([
      // Archive the current version
      this.prisma.proposal.update({
        where: { id: proposalId },
        data: { archivedAt: new Date() },
      }),
      // Create new version with the same proposal number
      this.prisma.proposal.create({
        data: {
          proposalNumber: existing.proposalNumber,
          version: newVersion,
          interventionId: existing.interventionId,
          customerId: dto.customerId ?? existing.customerId,
          currency: dto.currency ?? existing.currency,
          notes: dto.notes ?? existing.notes,
          totalNet: new Prisma.Decimal(totalNet),
          totalGross: new Prisma.Decimal(totalGross),
          createdById: user.id,
          lineItems: { create: lineItems },
        },
        include: { lineItems: true },
      }),
    ]);

    await this.auditService.log({
      actorId: user.id,
      action: 'VERSION_PROPOSAL',
      entityName: 'Proposal',
      entityId: newProposal.id,
      metadata: {
        proposalNumber: existing.proposalNumber,
        fromVersion: existing.version,
        toVersion: newVersion,
        archivedId: proposalId,
      },
    });

    return newProposal;
  }

  async applyBundle(proposalId: string, dto: ApplyBundleDto, user: AuthUser) {
    const [proposal, bundle] = await Promise.all([
      this.prisma.proposal.findUnique({
        where: { id: proposalId },
        include: { lineItems: true },
      }),
      this.prisma.quoteBundleTemplate.findUnique({
        where: { id: dto.bundleId },
        include: { items: { include: { product: true } } },
      }),
    ]);

    if (!proposal) throw new NotFoundException(`Proposal ${proposalId} not found`);
    if (!bundle) throw new NotFoundException(`Bundle ${dto.bundleId} not found`);
    if (proposal.status !== ProposalStatus.DRAFT) {
      throw new BadRequestException(`Cannot modify a ${proposal.status} proposal`);
    }

    const newItems = bundle.items.map((bi) => ({
      proposalId,
      productId: bi.productId,
      descriptionSnapshot: bi.product.name,
      quantity: bi.quantity,
      unitPrice: bi.unitPrice,
      isPriceOverridden: false,
      taxRate: bi.taxRate,
      discountPct: bi.discountPct,
      lineTotal: bi.unitPrice
        .mul(bi.quantity)
        .mul(new Prisma.Decimal(1).minus(bi.discountPct.div(100))),
    }));

    await this.prisma.proposalLineItem.createMany({ data: newItems });

    // Recompute totals
    const allItems = await this.prisma.proposalLineItem.findMany({
      where: { proposalId },
    });
    const totalNet = allItems.reduce((s, i) => s + Number(i.lineTotal), 0);
    const totalGross = allItems.reduce(
      (s, i) =>
        s +
        Number(i.lineTotal) * (1 + Number(i.taxRate) / 100),
      0,
    );

    return this.prisma.proposal.update({
      where: { id: proposalId },
      data: {
        totalNet: new Prisma.Decimal(totalNet),
        totalGross: new Prisma.Decimal(totalGross),
      },
      include: { lineItems: true },
    });
  }

  async updateStatus(proposalId: string, dto: UpdateProposalStatusDto, user: AuthUser) {
    const proposal = await this.prisma.proposal.findUnique({
      where: { id: proposalId },
    });

    if (!proposal) throw new NotFoundException(`Proposal ${proposalId} not found`);
    if (proposal.archivedAt) {
      throw new BadRequestException(`Cannot update status on an archived proposal version`);
    }

    const updated = await this.prisma.proposal.update({
      where: { id: proposalId },
      data: { status: dto.status as ProposalStatus },
    });

    await this.auditService.log({
      actorId: user.id,
      action: 'UPDATE_PROPOSAL_STATUS',
      entityName: 'Proposal',
      entityId: proposalId,
      beforeData: { status: proposal.status },
      afterData: { status: updated.status },
    });

    return updated;
  }

  async getProposal(proposalId: string) {
    const proposal = await this.prisma.proposal.findUnique({
      where: { id: proposalId },
      include: {
        lineItems: {
          include: { product: { select: { id: true, sku: true, name: true } } },
        },
        intervention: { select: { id: true, type: true, installedAssetId: true } },
        customer: { select: { id: true, code: true, legalName: true } },
        createdBy: { select: { id: true, fullName: true } },
      },
    });

    if (!proposal) throw new NotFoundException(`Proposal ${proposalId} not found`);
    return proposal;
  }

  async listProposalVersions(proposalNumber: string) {
    return this.prisma.proposal.findMany({
      where: { proposalNumber },
      include: { lineItems: true },
      orderBy: { version: 'asc' },
    });
  }

  async listProposals(customerId?: string) {
    return this.prisma.proposal.findMany({
      where: {
        ...(customerId ? { customerId } : {}),
        archivedAt: null, // Show only active (latest) versions
      },
      include: {
        customer: { select: { id: true, code: true, legalName: true } },
        intervention: { select: { id: true, type: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  // ─── Private helpers ────────────────────────────────────────────────────────

  private async resolveLineItems(
    items: ProposalLineItemDto[],
  ): Promise<
    Array<{
      productId?: string;
      descriptionSnapshot: string;
      quantity: number;
      unitPrice: Prisma.Decimal;
      isPriceOverridden: boolean;
      taxRate: Prisma.Decimal;
      discountPct: Prisma.Decimal;
      lineTotal: Prisma.Decimal;
    }>
  > {
    return Promise.all(
      items.map(async (item) => {
        let unitPrice: number;
        let isPriceOverridden = false;

        if (item.unitPrice !== undefined) {
          unitPrice = item.unitPrice;
          isPriceOverridden = true;
        } else if (item.productId) {
          const product = await this.prisma.product.findUnique({
            where: { id: item.productId },
          });
          if (!product) {
            throw new NotFoundException(`Product ${item.productId} not found`);
          }
          // M5 Product doesn't have sellingPrice yet — use 0 as fallback
          // (this would use product.sellingPrice once M5 exposes it)
          const p = product as unknown as { sellingPrice?: number | { toNumber(): number } };
          unitPrice =
            p.sellingPrice != null
              ? typeof p.sellingPrice === 'number'
                ? p.sellingPrice
                : (p.sellingPrice as { toNumber(): number }).toNumber()
              : 0;
        } else {
          unitPrice = 0;
        }

        const discount = item.discountPct ?? 0;
        const net = unitPrice * item.quantity * (1 - discount / 100);
        const lineTotal = net;

        return {
          productId: item.productId,
          descriptionSnapshot: item.descriptionSnapshot,
          quantity: item.quantity,
          unitPrice: new Prisma.Decimal(unitPrice),
          isPriceOverridden,
          taxRate: new Prisma.Decimal(item.taxRate),
          discountPct: new Prisma.Decimal(discount),
          lineTotal: new Prisma.Decimal(lineTotal),
        };
      }),
    );
  }

  private computeTotals(
    items: Array<{ lineTotal: Prisma.Decimal; taxRate: Prisma.Decimal }>,
  ) {
    const totalNet = items.reduce((s, i) => s + Number(i.lineTotal), 0);
    const totalGross = items.reduce(
      (s, i) => s + Number(i.lineTotal) * (1 + Number(i.taxRate) / 100),
      0,
    );
    return { totalNet, totalGross };
  }

  /**
   * Check M8 coverage for the linked intervention's asset.
   * Returns a banner string if coverage exists, null otherwise.
   */
  private async checkContractCoverage(
    installedAssetId: string,
    customerId: string,
  ): Promise<string | null> {
    const contracts = await this.prisma.serviceContract.findMany({
      where: {
        customerId,
        status: 'ACTIVE',
        endDate: { gte: new Date() },
        includedVisits: { gt: 0 },
      },
    });

    for (const contract of contracts) {
      const remaining = contract.includedVisits - contract.consumedVisits;
      if (remaining > 0) {
        return `This intervention may be covered under contract ${contract.contractNumber} — ${remaining} visit(s) remaining.`;
      }
    }

    return null;
  }
}
