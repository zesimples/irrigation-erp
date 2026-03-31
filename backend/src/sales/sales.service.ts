import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { DocumentNumberService } from '../common/services/document-number.service';
import { toFixedAmount } from '../common/utils/identifier.util';
import { PrismaService } from '../prisma/prisma.service';
import { StateMachineService } from '../state-machine/state-machine.service';
import { JobsService } from '../jobs/jobs.service';
import { ApproveQuotationDto } from './dto/approve-quotation.dto';
import { ConvertQuotationDto } from './dto/convert-quotation.dto';
import { CreateQuotationDto } from './dto/create-quotation.dto';

@Injectable()
export class SalesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly documentNumberService: DocumentNumberService,
    private readonly stateMachineService: StateMachineService,
    private readonly jobsService: JobsService,
  ) {}

  private async validateCustomerAndSite(customerId: string, siteId?: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
    });

    if (!customer) {
      throw new NotFoundException(`Customer ${customerId} not found`);
    }

    if (!siteId) {
      return;
    }

    const site = await this.prisma.customerSite.findUnique({
      where: {
        id: siteId,
      },
    });

    if (!site || site.customerId !== customerId) {
      throw new BadRequestException('Site does not belong to selected customer');
    }
  }

  async createQuotation(dto: CreateQuotationDto, actorId: string) {
    await this.validateCustomerAndSite(dto.customerId, dto.siteId);

    const productIds = dto.items.map((x) => x.productId);
    const products = await this.prisma.product.findMany({
      where: { id: { in: productIds }, active: true },
    });

    if (products.length !== productIds.length) {
      throw new BadRequestException('One or more products are invalid or inactive');
    }

    let totalNet = 0;
    let totalTax = 0;

    const lines = dto.items.map((item) => {
      const product = products.find((p) => p.id === item.productId)!;
      const discountPct = item.discountPct ?? 0;
      const net = item.quantity * item.unitPrice * (1 - discountPct / 100);
      const tax = net * (item.taxRate / 100);
      const gross = net + tax;
      totalNet += net;
      totalTax += tax;

      return {
        productId: item.productId,
        descriptionSnapshot: item.descriptionSnapshot ?? product.name,
        quantity: item.quantity,
        unitPrice: new Prisma.Decimal(toFixedAmount(item.unitPrice)),
        taxRate: new Prisma.Decimal(toFixedAmount(item.taxRate)),
        discountPct: new Prisma.Decimal(toFixedAmount(discountPct)),
        lineTotal: new Prisma.Decimal(toFixedAmount(gross)),
      };
    });

    const quotationNumber = await this.documentNumberService.next('QTN');

    const quotation = await this.prisma.quotation.create({
      data: {
        quotationNumber,
        customerId: dto.customerId,
        siteId: dto.siteId,
        status: 'DRAFT',
        currency: dto.currency ?? 'EUR',
        validUntil: dto.validUntil ? new Date(dto.validUntil) : undefined,
        totalNet: new Prisma.Decimal(toFixedAmount(totalNet)),
        totalTax: new Prisma.Decimal(toFixedAmount(totalTax)),
        totalGross: new Prisma.Decimal(toFixedAmount(totalNet + totalTax)),
        createdById: actorId,
        items: { create: lines },
      },
      include: { items: true },
    });

    await this.auditService.log({
      actorId,
      action: 'CREATE_QUOTATION',
      entityName: 'Quotation',
      entityId: quotation.id,
      afterData: quotation,
    });

    return quotation;
  }

  async submitQuotation(quotationId: string, actorId: string) {
    const quote = await this.prisma.quotation.findUnique({ where: { id: quotationId } });
    if (!quote) {
      throw new NotFoundException(`Quotation ${quotationId} not found`);
    }

    this.stateMachineService.assertTransitionAllowed(
      'QUOTATION',
      quote.status,
      'SUBMITTED',
    );

    const updated = await this.prisma.$transaction(async (tx) => {
      const next = await tx.quotation.update({
        where: { id: quotationId },
        data: { status: 'SUBMITTED' },
      });

      await this.stateMachineService.enforceAndRecord({
        entityType: 'QUOTATION',
        entityId: quotationId,
        fromState: quote.status,
        toState: 'SUBMITTED',
        triggerAction: 'SUBMIT_QUOTATION',
        actorId,
        tx,
      });

      return next;
    });

    await this.auditService.log({
      actorId,
      action: 'SUBMIT_QUOTATION',
      entityName: 'Quotation',
      entityId: quotationId,
      beforeData: quote,
      afterData: updated,
    });

    return updated;
  }

  async approveQuotation(
    quotationId: string,
    dto: ApproveQuotationDto,
    actorId: string,
  ) {
    const quote = await this.prisma.quotation.findUnique({ where: { id: quotationId } });
    if (!quote) {
      throw new NotFoundException(`Quotation ${quotationId} not found`);
    }

    this.stateMachineService.assertTransitionAllowed(
      'QUOTATION',
      quote.status,
      'APPROVED',
    );

    const updated = await this.prisma.$transaction(async (tx) => {
      const next = await tx.quotation.update({
        where: { id: quotationId },
        data: { status: 'APPROVED', approvedById: actorId },
      });

      await this.stateMachineService.enforceAndRecord({
        entityType: 'QUOTATION',
        entityId: quotationId,
        fromState: quote.status,
        toState: 'APPROVED',
        triggerAction: 'APPROVE_QUOTATION',
        actorId,
        tx,
        metadata: dto.approvalNote
          ? ({ approvalNote: dto.approvalNote } as Prisma.InputJsonValue)
          : undefined,
      });

      return next;
    });

    await this.auditService.log({
      actorId,
      action: 'APPROVE_QUOTATION',
      entityName: 'Quotation',
      entityId: quotationId,
      beforeData: quote,
      afterData: updated,
      metadata: { approvalNote: dto.approvalNote },
    });

    return updated;
  }

  async convertQuotationToSalesOrder(
    quotationId: string,
    dto: ConvertQuotationDto,
    actorId: string,
  ) {
    const quotation = await this.prisma.quotation.findUnique({
      where: { id: quotationId },
      include: { items: true, salesOrder: true },
    });

    if (!quotation) {
      throw new NotFoundException(`Quotation ${quotationId} not found`);
    }

    this.stateMachineService.assertTransitionAllowed(
      'QUOTATION',
      quotation.status,
      'CONVERTED',
    );

    if (quotation.salesOrder) {
      throw new BadRequestException('Quotation already converted to sales order');
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const orderNumber = await this.documentNumberService.next('SO', tx);

      const order = await tx.salesOrder.create({
        data: {
          orderNumber,
          quotationId: quotation.id,
          customerId: quotation.customerId,
          siteId: quotation.siteId,
          status: 'CONFIRMED',
          currency: quotation.currency,
          totalNet: quotation.totalNet,
          totalTax: quotation.totalTax,
          totalGross: quotation.totalGross,
          createdById: actorId,
          items: {
            create: quotation.items.map((item) => ({
              productId: item.productId,
              quantityOrdered: item.quantity,
              unitPrice: item.unitPrice,
              taxRate: item.taxRate,
              lineTotal: item.lineTotal,
            })),
          },
        },
        include: { items: true },
      });

      await this.stateMachineService.enforceAndRecord({
        entityType: 'SALES_ORDER',
        entityId: order.id,
        fromState: 'DRAFT',
        toState: 'CONFIRMED',
        triggerAction: 'SALES_ORDER_CONFIRMED',
        actorId,
        tx,
        metadata: {
          source: 'quotation_conversion',
          quotationId: quotation.id,
        } as Prisma.InputJsonValue,
      });

      await tx.quotation.update({
        where: { id: quotation.id },
        data: { status: 'CONVERTED' },
      });

      await this.stateMachineService.enforceAndRecord({
        entityType: 'QUOTATION',
        entityId: quotation.id,
        fromState: quotation.status,
        toState: 'CONVERTED',
        triggerAction: 'CONVERT_QUOTATION',
        actorId,
        tx,
        metadata: dto.conversionNote
          ? ({ conversionNote: dto.conversionNote } as Prisma.InputJsonValue)
          : undefined,
      });

      return order;
    });

    await this.auditService.log({
      actorId,
      action: 'CONVERT_QUOTATION',
      entityName: 'SalesOrder',
      entityId: result.id,
      afterData: result,
      metadata: { quotationId, conversionNote: dto.conversionNote },
    });

    await this.jobsService.enqueue(
      'GENERATE_SALES_ORDER_SUMMARY',
      {
        salesOrderId: result.id,
        orderNumber: result.orderNumber,
      },
      actorId,
    );

    return result;
  }

  async getSalesOrder(orderId: string) {
    const order = await this.prisma.salesOrder.findUnique({
      where: { id: orderId },
      include: {
        items: { include: { product: true } },
        customer: true,
        site: true,
        reservations: { include: { lines: true } },
        workOrders: true,
      },
    });

    if (!order) {
      throw new NotFoundException(`Sales order ${orderId} not found`);
    }

    return order;
  }

  async listSalesOrders() {
    return this.prisma.salesOrder.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        customer: true,
        items: true,
      },
    });
  }

  async listQuotations() {
    return this.prisma.quotation.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        customer: true,
        items: { include: { product: true } },
        salesOrder: { select: { id: true } },
      },
    });
  }

  async cancelSalesOrder(orderId: string, actorId: string) {
    const order = await this.prisma.salesOrder.findUnique({ where: { id: orderId } });
    if (!order) {
      throw new NotFoundException(`Sales order ${orderId} not found`);
    }

    this.stateMachineService.assertTransitionAllowed('SALES_ORDER', order.status, 'CANCELLED');

    const updated = await this.prisma.$transaction(async (tx) => {
      const next = await tx.salesOrder.update({
        where: { id: orderId },
        data: { status: 'CANCELLED' },
        include: {
          items: { include: { product: true } },
          customer: true,
          site: true,
          reservations: { include: { lines: true } },
          workOrders: true,
        },
      });

      await this.stateMachineService.enforceAndRecord({
        entityType: 'SALES_ORDER',
        entityId: orderId,
        fromState: order.status,
        toState: 'CANCELLED',
        triggerAction: 'CANCEL_SALES_ORDER',
        actorId,
        tx,
      });

      return next;
    });

    await this.auditService.log({
      actorId,
      action: 'CANCEL_SALES_ORDER',
      entityName: 'SalesOrder',
      entityId: orderId,
      beforeData: order,
      afterData: updated,
    });

    return updated;
  }

  async listQuoteBundleTemplates() {
    return this.prisma.quoteBundleTemplate.findMany({
      where: { active: true },
      include: {
        items: {
          include: {
            product: true,
          },
          orderBy: { productId: 'asc' },
        },
      },
      orderBy: { code: 'asc' },
    });
  }
}
