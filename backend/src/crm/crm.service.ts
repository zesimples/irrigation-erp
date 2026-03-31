import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { DocumentNumberService } from '../common/services/document-number.service';
import { AuthUser } from '../common/types/auth-user';
import { DomainFiltersService } from '../domain-filters/domain-filters.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCustomerContactDto } from './dto/create-customer-contact.dto';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { CreateCustomerSiteDto } from './dto/create-customer-site.dto';

@Injectable()
export class CrmService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly documentNumberService: DocumentNumberService,
    private readonly domainFiltersService: DomainFiltersService,
  ) {}

  async createCustomer(dto: CreateCustomerDto, actorId: string) {
    const customerCode = dto.code ?? (await this.documentNumberService.next('CUST'));

    const customer = await this.prisma.customer.create({
      data: {
        code: customerCode,
        legalName: dto.legalName,
        vatNumber: dto.vatNumber,
        email: dto.email,
        phone: dto.phone,
        billingAddress: dto.billingAddress as Prisma.InputJsonValue | undefined,
        notes: dto.notes,
        createdById: actorId,
      },
    });

    await this.auditService.log({
      actorId,
      action: 'CREATE',
      entityName: 'Customer',
      entityId: customer.id,
      afterData: customer,
    });

    return customer;
  }

  async listCustomers(
    user: AuthUser,
    options?: { filterId?: string; domain?: string },
  ) {
    const domainWhere = await this.domainFiltersService.resolveWhere('CRM_CUSTOMER', {
      user,
      filterId: options?.filterId,
      inlineDomain: options?.domain,
    });

    return this.prisma.customer.findMany({
      where: domainWhere,
      orderBy: { createdAt: 'desc' },
      include: {
        contacts: true,
        sites: true,
      },
    });
  }

  async getCustomer(customerId: string) {
    const customer = await this.prisma.customer.findUnique({
      where: { id: customerId },
      include: {
        contacts: true,
        sites: true,
      },
    });

    if (!customer) {
      throw new NotFoundException(`Customer ${customerId} not found`);
    }

    return customer;
  }

  async createSite(
    customerId: string,
    dto: CreateCustomerSiteDto,
    actorId: string,
  ) {
    await this.getCustomer(customerId);

    const site = await this.prisma.customerSite.create({
      data: {
        customerId,
        siteCode: dto.siteCode,
        siteName: dto.siteName,
        address: dto.address as Prisma.InputJsonValue | undefined,
        latitude:
          dto.latitude !== undefined
            ? new Prisma.Decimal(dto.latitude)
            : undefined,
        longitude:
          dto.longitude !== undefined
            ? new Prisma.Decimal(dto.longitude)
            : undefined,
        irrigationType: dto.irrigationType,
        active: dto.active ?? true,
      },
    });

    await this.auditService.log({
      actorId,
      action: 'CREATE_SITE',
      entityName: 'CustomerSite',
      entityId: site.id,
      afterData: site,
      metadata: { customerId },
    });

    return site;
  }

  async createContact(
    customerId: string,
    dto: CreateCustomerContactDto,
    actorId: string,
  ) {
    await this.getCustomer(customerId);

    const contact = await this.prisma.$transaction(async (tx) => {
      if (dto.isPrimary) {
        await tx.customerContact.updateMany({
          where: { customerId, isPrimary: true },
          data: { isPrimary: false },
        });
      }

      return tx.customerContact.create({
        data: {
          customerId,
          fullName: dto.fullName,
          email: dto.email,
          phone: dto.phone,
          jobTitle: dto.jobTitle,
          isPrimary: dto.isPrimary ?? false,
        },
      });
    });

    await this.auditService.log({
      actorId,
      action: 'CREATE_CONTACT',
      entityName: 'CustomerContact',
      entityId: contact.id,
      afterData: contact,
      metadata: { customerId },
    });

    return contact;
  }
}
