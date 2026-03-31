import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  DomainGroupNode,
  DomainNode,
  DomainRuleNode,
  EntityDomainSpec,
} from './domain-filter.types';

@Injectable()
export class DomainFilterDslService {
  private readonly specs: Record<string, EntityDomainSpec> = {
    CRM_CUSTOMER: {
      fields: {
        code: { type: 'string' },
        legalName: { type: 'string' },
        status: { type: 'enum' },
        email: { type: 'string' },
        createdAt: { type: 'date' },
      },
      allowedOperators: ['eq', 'neq', 'contains', 'in', 'gte', 'lte', 'gt', 'lt', 'isNull'],
    },
    WORK_ORDER: {
      fields: {
        status: { type: 'enum' },
        type: { type: 'enum' },
        priority: { type: 'enum' },
        customerId: { type: 'uuid' },
        assignedTechnicianId: { type: 'uuid' },
        createdAt: { type: 'date' },
        scheduledStart: { type: 'date' },
      },
      allowedOperators: ['eq', 'neq', 'in', 'gte', 'lte', 'gt', 'lt', 'isNull'],
    },
    INVENTORY_BALANCE: {
      fields: {
        productId: { type: 'uuid' },
        locationId: { type: 'uuid' },
        warehouseId: { type: 'uuid' },
        quantityOnHand: { type: 'number' },
        quantityReserved: { type: 'number' },
        updatedAt: { type: 'date' },
      },
      allowedOperators: ['eq', 'neq', 'in', 'gte', 'lte', 'gt', 'lt', 'isNull'],
    },
  };

  parseDomain(entityType: string, domain: unknown): Prisma.InputJsonValue {
    if (!domain || typeof domain !== 'object') {
      throw new BadRequestException('Domain definition must be a JSON object');
    }

    const spec = this.specs[entityType];
    if (!spec) {
      throw new BadRequestException(`Unsupported entity type for domain filters: ${entityType}`);
    }

    this.validateNode(spec, domain as DomainNode);
    return domain as Prisma.InputJsonValue;
  }

  toPrismaWhere(entityType: string, domain: DomainNode): Record<string, unknown> {
    const spec = this.specs[entityType];
    if (!spec) {
      throw new BadRequestException(`Unsupported entity type for domain filters: ${entityType}`);
    }

    this.validateNode(spec, domain);
    return this.transformNode(domain);
  }

  private validateNode(spec: EntityDomainSpec, node: DomainNode) {
    if ('op' in node) {
      const group = node as DomainGroupNode;
      if (!['and', 'or'].includes(group.op)) {
        throw new BadRequestException('Domain group op must be and/or');
      }

      if (!Array.isArray(group.nodes) || group.nodes.length === 0) {
        throw new BadRequestException('Domain group must contain at least one node');
      }

      for (const nested of group.nodes) {
        this.validateNode(spec, nested);
      }

      return;
    }

    const rule = node as DomainRuleNode;
    const fieldSpec = spec.fields[rule.field];
    if (!fieldSpec) {
      throw new BadRequestException(`Field '${rule.field}' is not filterable`);
    }

    if (!spec.allowedOperators.includes(rule.operator)) {
      throw new BadRequestException(
        `Operator '${rule.operator}' is not allowed for this entity`,
      );
    }

    if (rule.operator === 'isNull') {
      return;
    }

    if (rule.operator === 'in') {
      if (!Array.isArray(rule.value) || rule.value.length === 0) {
        throw new BadRequestException(`Operator 'in' requires a non-empty array value`);
      }
      return;
    }

    if (rule.value === undefined || rule.value === null) {
      throw new BadRequestException(`Operator '${rule.operator}' requires a value`);
    }
  }

  private transformNode(node: DomainNode): Record<string, unknown> {
    if ('op' in node) {
      const key = node.op === 'and' ? 'AND' : 'OR';
      return {
        [key]: node.nodes.map((nested) => this.transformNode(nested)),
      };
    }

    const field = node.field;
    switch (node.operator) {
      case 'eq':
        return { [field]: node.value };
      case 'neq':
        return { [field]: { not: node.value } };
      case 'contains':
        return { [field]: { contains: node.value, mode: 'insensitive' } };
      case 'in':
        return { [field]: { in: node.value as unknown[] } };
      case 'gte':
        return { [field]: { gte: node.value } };
      case 'lte':
        return { [field]: { lte: node.value } };
      case 'gt':
        return { [field]: { gt: node.value } };
      case 'lt':
        return { [field]: { lt: node.value } };
      case 'isNull':
        return { [field]: null };
      default:
        throw new BadRequestException(`Unsupported operator ${(node as DomainRuleNode).operator}`);
    }
  }
}
