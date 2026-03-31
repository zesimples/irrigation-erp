import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DomainFilterScope } from '@prisma/client';
import { AuthUser } from '../common/types/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import { CreateDomainFilterDto } from './dto/create-domain-filter.dto';
import { ListDomainFiltersDto } from './dto/list-domain-filters.dto';
import { DomainFilterDslService } from './domain-filter-dsl.service';
import { DomainNode } from './domain-filter.types';

@Injectable()
export class DomainFiltersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly dslService: DomainFilterDslService,
  ) {}

  async create(dto: CreateDomainFilterDto, user: AuthUser) {
    const normalizedEntity = dto.entityType.toUpperCase();
    const parsed = this.dslService.parseDomain(normalizedEntity, dto.definition);

    if (dto.scope === DomainFilterScope.GLOBAL && !user.roles.includes('ADMIN')) {
      throw new BadRequestException('Only admins can create GLOBAL domain filters');
    }

    return this.prisma.domainFilter.create({
      data: {
        moduleKey: dto.moduleKey,
        entityType: normalizedEntity,
        name: dto.name,
        description: dto.description,
        scope: dto.scope ?? DomainFilterScope.USER,
        ownerId: dto.scope === DomainFilterScope.GLOBAL ? null : user.id,
        isDefault: dto.isDefault ?? false,
        definition: parsed,
      },
    });
  }

  async list(query: ListDomainFiltersDto, user: AuthUser) {
    return this.prisma.domainFilter.findMany({
      where: {
        moduleKey: query.moduleKey,
        entityType: query.entityType?.toUpperCase(),
        scope: query.scope,
        OR: [
          { scope: DomainFilterScope.GLOBAL },
          { ownerId: user.id },
        ],
      },
      orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
    });
  }

  async resolveWhere(entityType: string, input: {
    user: AuthUser;
    filterId?: string;
    inlineDomain?: string;
  }): Promise<Record<string, unknown> | undefined> {
    const normalizedEntity = entityType.toUpperCase();

    if (input.filterId) {
      const filter = await this.prisma.domainFilter.findUnique({
        where: { id: input.filterId },
      });

      if (!filter) {
        throw new NotFoundException(`Domain filter ${input.filterId} not found`);
      }

      if (filter.entityType !== normalizedEntity) {
        throw new BadRequestException(
          `Domain filter ${filter.id} is bound to ${filter.entityType}, not ${normalizedEntity}`,
        );
      }

      const canUse =
        filter.scope === DomainFilterScope.GLOBAL || filter.ownerId === input.user.id;
      if (!canUse) {
        throw new BadRequestException('Domain filter is not visible to current user');
      }

      return this.dslService.toPrismaWhere(
        normalizedEntity,
        filter.definition as unknown as DomainNode,
      );
    }

    if (input.inlineDomain) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(input.inlineDomain);
      } catch {
        throw new BadRequestException('Inline domain must be valid JSON');
      }

      this.dslService.parseDomain(normalizedEntity, parsed);
      return this.dslService.toPrismaWhere(normalizedEntity, parsed as DomainNode);
    }

    return undefined;
  }
}
