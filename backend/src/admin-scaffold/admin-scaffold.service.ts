import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DomainFilterScope, Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../common/types/auth-user';
import { DomainFiltersService } from '../domain-filters/domain-filters.service';
import { PrismaService } from '../prisma/prisma.service';
import { ListAdminScaffoldRecordsDto } from './dto/list-admin-scaffold-records.dto';
import {
  AdminScaffoldEntityDefinition,
  AdminScaffoldEntityKey,
  AdminScaffoldListResult,
} from './admin-scaffold.types';

type PrismaDelegate = {
  findMany(args?: Record<string, unknown>): Promise<unknown[]>;
  count(args?: Record<string, unknown>): Promise<number>;
  findUnique(args: Record<string, unknown>): Promise<unknown | null>;
  create(args: Record<string, unknown>): Promise<unknown>;
  update(args: Record<string, unknown>): Promise<unknown>;
};

interface QuoteBundleItemInput {
  productId: string;
  quantity: number;
  unitPrice: number;
  taxRate: number;
  discountPct: number;
}

@Injectable()
export class AdminScaffoldService {
  private readonly entityDefinitions: Record<AdminScaffoldEntityKey, AdminScaffoldEntityDefinition> = {
    suppliers: {
      key: 'suppliers',
      label: 'Suppliers',
      description: 'Low-risk procurement reference data',
      lowRisk: true,
      readPermission: 'purchasing.purchase_orders.read',
      writePermission: 'purchasing.suppliers.write',
      searchableFields: ['code', 'name', 'email', 'phone'],
      statusField: 'active',
    },
    'quote-bundle-templates': {
      key: 'quote-bundle-templates',
      label: 'Quote Bundle Templates',
      description: 'Reusable quotation line templates for office productivity',
      lowRisk: true,
      readPermission: 'sales.orders.read',
      writePermission: 'sales.quotations.write',
      searchableFields: ['code', 'name', 'description', 'currency'],
      statusField: 'active',
    },
    'domain-filters': {
      key: 'domain-filters',
      label: 'Domain Filters',
      description: 'User/global list filters with validated domain DSL',
      lowRisk: true,
      readPermission: 'domain_filters.read',
      writePermission: 'domain_filters.write',
      searchableFields: ['moduleKey', 'entityType', 'name', 'description'],
      statusField: 'scope',
    },
  };

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly domainFiltersService: DomainFiltersService,
  ) {}

  listEntities(user: AuthUser): AdminScaffoldEntityDefinition[] {
    return Object.values(this.entityDefinitions).filter((entity) =>
      user.permissions.includes(entity.readPermission),
    );
  }

  async list(
    entityKey: AdminScaffoldEntityKey,
    user: AuthUser,
    query: ListAdminScaffoldRecordsDto,
  ): Promise<AdminScaffoldListResult> {
    const entity = this.getEntityDefinition(entityKey);
    this.assertPermission(user, entity.readPermission);

    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.max(1, Math.min(200, query.pageSize ?? 25));

    const where = await this.buildListWhere(entityKey, user, query);
    const include = this.getInclude(entityKey);
    const delegate = this.getDelegate(entityKey);

    const [total, items] = await Promise.all([
      delegate.count({ where }),
      delegate.findMany({
        where,
        include,
        orderBy: this.getOrderBy(entityKey),
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return {
      entity,
      page,
      pageSize,
      total,
      items,
    };
  }

  async get(entityKey: AdminScaffoldEntityKey, recordId: string, user: AuthUser) {
    const entity = this.getEntityDefinition(entityKey);
    this.assertPermission(user, entity.readPermission);

    const delegate = this.getDelegate(entityKey);
    const record = await delegate.findUnique({
      where: { id: recordId },
      include: this.getInclude(entityKey),
    });

    if (!record) {
      throw new NotFoundException(`${entity.label} record ${recordId} not found`);
    }

    this.assertRecordVisibility(entityKey, user, record as Record<string, unknown>);

    return record;
  }

  async validatePayload(
    entityKey: AdminScaffoldEntityKey,
    operation: 'create' | 'update',
    payload: Record<string, unknown>,
    user: AuthUser,
    recordId?: string,
  ) {
    const entity = this.getEntityDefinition(entityKey);
    const permission = operation === 'create' ? entity.writePermission : entity.writePermission;
    this.assertPermission(user, permission);

    const existing =
      operation === 'update' && recordId
        ? ((await this.get(entityKey, recordId, user)) as Record<string, unknown>)
        : undefined;

    const normalized = await this.normalizePayload(entityKey, operation, payload, user, existing);

    return {
      entity,
      operation,
      valid: true,
      normalized,
      warnings: this.collectWarnings(entityKey, normalized),
    };
  }

  async create(
    entityKey: AdminScaffoldEntityKey,
    payload: Record<string, unknown>,
    user: AuthUser,
  ) {
    const entity = this.getEntityDefinition(entityKey);
    this.assertPermission(user, entity.writePermission);

    const normalized = await this.normalizePayload(entityKey, 'create', payload, user);
    const delegate = this.getDelegate(entityKey);

    const created = await delegate.create({
      data: normalized,
      include: this.getInclude(entityKey),
    });

    const record = created as Record<string, unknown>;

    await this.auditService.log({
      actorId: user.id,
      action: 'ADMIN_SCAFFOLD_CREATE',
      entityName: this.getAuditEntityName(entityKey),
      entityId: this.readStringFromRecord(record, 'id') ?? entityKey,
      afterData: record,
      metadata: {
        entityKey,
      },
    });

    return created;
  }

  async update(
    entityKey: AdminScaffoldEntityKey,
    recordId: string,
    payload: Record<string, unknown>,
    user: AuthUser,
  ) {
    const entity = this.getEntityDefinition(entityKey);
    this.assertPermission(user, entity.writePermission);

    const before = (await this.get(entityKey, recordId, user)) as Record<string, unknown>;

    const normalized = await this.normalizePayload(
      entityKey,
      'update',
      payload,
      user,
      before,
    );

    const delegate = this.getDelegate(entityKey);
    const updated = await delegate.update({
      where: { id: recordId },
      data: normalized,
      include: this.getInclude(entityKey),
    });

    const after = updated as Record<string, unknown>;

    await this.auditService.log({
      actorId: user.id,
      action: 'ADMIN_SCAFFOLD_UPDATE',
      entityName: this.getAuditEntityName(entityKey),
      entityId: recordId,
      beforeData: before,
      afterData: after,
      metadata: {
        entityKey,
      },
    });

    return updated;
  }

  private async normalizePayload(
    entityKey: AdminScaffoldEntityKey,
    operation: 'create' | 'update',
    payload: Record<string, unknown>,
    user: AuthUser,
    existing?: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    if (entityKey === 'suppliers') {
      return this.normalizeSupplierPayload(operation, payload);
    }

    if (entityKey === 'quote-bundle-templates') {
      return this.normalizeQuoteBundlePayload(operation, payload);
    }

    return this.normalizeDomainFilterPayload(operation, payload, user, existing);
  }

  private normalizeSupplierPayload(
    operation: 'create' | 'update',
    payload: Record<string, unknown>,
  ) {
    const code = this.readString(payload, 'code', operation === 'create');
    const name = this.readString(payload, 'name', operation === 'create');
    const email = this.readString(payload, 'email');
    const phone = this.readString(payload, 'phone');
    const active = this.readBoolean(payload, 'active');

    const normalized: Record<string, unknown> = {
      ...(code !== undefined ? { code: code.toUpperCase() } : {}),
      ...(name !== undefined ? { name } : {}),
      ...(email !== undefined ? { email } : {}),
      ...(phone !== undefined ? { phone } : {}),
      ...(active !== undefined ? { active } : {}),
    };

    if (operation === 'create' && normalized.active === undefined) {
      normalized.active = true;
    }

    if (operation === 'update' && Object.keys(normalized).length === 0) {
      throw new BadRequestException('At least one supplier field must be provided for update');
    }

    return normalized;
  }

  private async normalizeQuoteBundlePayload(
    operation: 'create' | 'update',
    payload: Record<string, unknown>,
  ) {
    const code = this.readString(payload, 'code', operation === 'create');
    const name = this.readString(payload, 'name', operation === 'create');
    const description = this.readString(payload, 'description');
    const currency = this.readString(payload, 'currency');
    const active = this.readBoolean(payload, 'active');
    const items = this.readQuoteBundleItems(payload, operation === 'create');

    if (items && items.length > 0) {
      const duplicateProductIds = items
        .map((item) => item.productId)
        .filter((productId, index, array) => array.indexOf(productId) !== index);

      if (duplicateProductIds.length > 0) {
        throw new BadRequestException(
          `Duplicate product lines in bundle items: ${Array.from(new Set(duplicateProductIds)).join(', ')}`,
        );
      }

      const productIds = Array.from(new Set(items.map((item) => item.productId)));
      const existingProducts = await this.prisma.product.findMany({
        where: {
          id: { in: productIds },
          active: true,
        },
        select: { id: true },
      });

      if (existingProducts.length !== productIds.length) {
        throw new BadRequestException(
          'One or more quote-bundle item products are missing or inactive',
        );
      }
    }

    if (operation === 'create') {
      if (!items || items.length === 0) {
        throw new BadRequestException('Quote bundle template requires at least one item');
      }

      return {
        code,
        name,
        description,
        currency: currency ?? 'EUR',
        active: active ?? true,
        items: {
          create: items.map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
            unitPrice: this.toDecimal(item.unitPrice),
            taxRate: this.toDecimal(item.taxRate),
            discountPct: this.toDecimal(item.discountPct),
          })),
        },
      };
    }

    const normalized: Record<string, unknown> = {
      ...(code !== undefined ? { code } : {}),
      ...(name !== undefined ? { name } : {}),
      ...(description !== undefined ? { description } : {}),
      ...(currency !== undefined ? { currency } : {}),
      ...(active !== undefined ? { active } : {}),
    };

    if (items) {
      normalized.items = {
        deleteMany: {},
        create: items.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
          unitPrice: this.toDecimal(item.unitPrice),
          taxRate: this.toDecimal(item.taxRate),
          discountPct: this.toDecimal(item.discountPct),
        })),
      };
    }

    if (Object.keys(normalized).length === 0) {
      throw new BadRequestException(
        'At least one quote bundle field must be provided for update',
      );
    }

    return normalized;
  }

  private async normalizeDomainFilterPayload(
    operation: 'create' | 'update',
    payload: Record<string, unknown>,
    user: AuthUser,
    existing?: Record<string, unknown>,
  ) {
    const isAdmin = user.roles.includes('ADMIN');
    const scopeInput = this.readScope(payload, operation === 'create' ? false : false);

    if (operation === 'update' && existing) {
      const ownerId = this.readStringFromRecord(existing, 'ownerId');
      const existingScope = this.readScopeFromRecord(existing, 'scope');
      const canManage = isAdmin || ownerId === user.id;

      if (!canManage) {
        throw new ForbiddenException('Cannot edit a domain filter that is not owned by current user');
      }

      if (!isAdmin && existingScope === DomainFilterScope.GLOBAL) {
        throw new ForbiddenException('Only admins can update GLOBAL domain filters');
      }
    }

    const moduleKey = this.readString(payload, 'moduleKey', operation === 'create');
    const entityTypeRaw = this.readString(payload, 'entityType', operation === 'create');
    const entityType = entityTypeRaw?.toUpperCase();
    const name = this.readString(payload, 'name', operation === 'create');
    const description = this.readString(payload, 'description');
    const isDefault = this.readBoolean(payload, 'isDefault');
    const definition = this.readDefinition(payload, operation === 'create');

    const scope = scopeInput ?? (operation === 'create' ? DomainFilterScope.USER : undefined);

    if (scope === DomainFilterScope.GLOBAL && !isAdmin) {
      throw new ForbiddenException('Only admins can create/update GLOBAL domain filters');
    }

    const effectiveEntityType =
      entityType ?? (existing ? this.readStringFromRecord(existing, 'entityType')?.toUpperCase() : undefined);
    const effectiveDefinition =
      definition ?? (existing ? this.readUnknownFromRecord(existing, 'definition') : undefined);

    if (!effectiveEntityType || effectiveDefinition === undefined) {
      throw new BadRequestException('entityType and definition are required for domain filter validation');
    }

    await this.domainFiltersService.resolveWhere(effectiveEntityType, {
      user,
      inlineDomain: JSON.stringify(effectiveDefinition),
    });

    if (operation === 'create') {
      return {
        moduleKey,
        entityType: effectiveEntityType,
        name,
        description,
        scope,
        ownerId: scope === DomainFilterScope.GLOBAL ? null : user.id,
        isDefault: isDefault ?? false,
        definition: effectiveDefinition as Prisma.InputJsonValue,
      };
    }

    const normalized: Record<string, unknown> = {
      ...(moduleKey !== undefined ? { moduleKey } : {}),
      ...(entityType !== undefined ? { entityType } : {}),
      ...(name !== undefined ? { name } : {}),
      ...(description !== undefined ? { description } : {}),
      ...(scope !== undefined
        ? {
            scope,
            ownerId: scope === DomainFilterScope.GLOBAL ? null : user.id,
          }
        : {}),
      ...(isDefault !== undefined ? { isDefault } : {}),
      ...(definition !== undefined
        ? {
            definition: definition as Prisma.InputJsonValue,
          }
        : {}),
    };

    if (Object.keys(normalized).length === 0) {
      throw new BadRequestException('At least one domain filter field must be provided for update');
    }

    return normalized;
  }

  private readQuoteBundleItems(
    payload: Record<string, unknown>,
    required: boolean,
  ): QuoteBundleItemInput[] | undefined {
    if (!Object.prototype.hasOwnProperty.call(payload, 'items')) {
      if (required) {
        throw new BadRequestException('items is required');
      }
      return undefined;
    }

    const raw = payload.items;
    if (!Array.isArray(raw)) {
      throw new BadRequestException('items must be an array');
    }

    return raw.map((entry, index) => {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
        throw new BadRequestException(`items[${index}] must be an object`);
      }

      const item = entry as Record<string, unknown>;

      return {
        productId: this.readString(item, 'productId', true)!,
        quantity: this.readNumber(item, 'quantity', true)!,
        unitPrice: this.readNumber(item, 'unitPrice', true)!,
        taxRate: this.readNumber(item, 'taxRate', true)!,
        discountPct: this.readNumber(item, 'discountPct') ?? 0,
      };
    });
  }

  private readDefinition(payload: Record<string, unknown>, required: boolean) {
    if (!Object.prototype.hasOwnProperty.call(payload, 'definition')) {
      if (required) {
        throw new BadRequestException('definition is required');
      }
      return undefined;
    }

    const definition = payload.definition;
    if (
      definition === null ||
      definition === undefined ||
      typeof definition !== 'object'
    ) {
      throw new BadRequestException('definition must be a valid JSON object/array');
    }

    return definition;
  }

  private readScope(payload: Record<string, unknown>, required: boolean) {
    if (!Object.prototype.hasOwnProperty.call(payload, 'scope')) {
      if (required) {
        throw new BadRequestException('scope is required');
      }
      return undefined;
    }

    const raw = payload.scope;
    if (typeof raw !== 'string') {
      throw new BadRequestException('scope must be a string');
    }

    const normalized = raw.toUpperCase();

    if (normalized !== DomainFilterScope.USER && normalized !== DomainFilterScope.GLOBAL) {
      throw new BadRequestException('scope must be USER or GLOBAL');
    }

    return normalized as DomainFilterScope;
  }

  private readString(
    payload: Record<string, unknown>,
    key: string,
    required = false,
  ): string | undefined {
    if (!Object.prototype.hasOwnProperty.call(payload, key)) {
      if (required) {
        throw new BadRequestException(`${key} is required`);
      }
      return undefined;
    }

    const value = payload[key];
    if (typeof value !== 'string') {
      throw new BadRequestException(`${key} must be a string`);
    }

    const trimmed = value.trim();
    if (required && trimmed.length === 0) {
      throw new BadRequestException(`${key} cannot be empty`);
    }

    return trimmed;
  }

  private readBoolean(payload: Record<string, unknown>, key: string): boolean | undefined {
    if (!Object.prototype.hasOwnProperty.call(payload, key)) {
      return undefined;
    }

    const value = payload[key];

    if (typeof value === 'boolean') {
      return value;
    }

    if (typeof value === 'string') {
      const normalized = value.toLowerCase().trim();
      if (normalized === 'true') return true;
      if (normalized === 'false') return false;
    }

    throw new BadRequestException(`${key} must be a boolean`);
  }

  private readNumber(
    payload: Record<string, unknown>,
    key: string,
    required = false,
  ): number | undefined {
    if (!Object.prototype.hasOwnProperty.call(payload, key)) {
      if (required) {
        throw new BadRequestException(`${key} is required`);
      }
      return undefined;
    }

    const value = payload[key];
    const numeric = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;

    if (!Number.isFinite(numeric)) {
      throw new BadRequestException(`${key} must be a valid number`);
    }

    return numeric;
  }

  private toDecimal(value: number) {
    return new Prisma.Decimal(value.toFixed(2));
  }

  private async buildListWhere(
    entityKey: AdminScaffoldEntityKey,
    user: AuthUser,
    query: ListAdminScaffoldRecordsDto,
  ): Promise<Record<string, unknown>> {
    const entity = this.getEntityDefinition(entityKey);
    const clauses: Record<string, unknown>[] = [];

    const search = query.q?.trim();
    if (search) {
      clauses.push({
        OR: entity.searchableFields.map((field) => ({
          [field]: {
            contains: search,
            mode: 'insensitive',
          },
        })),
      });
    }

    if (query.status?.trim()) {
      const status = query.status.trim().toUpperCase();

      if (entity.statusField === 'active') {
        if (status === 'ACTIVE') {
          clauses.push({ active: true });
        } else if (status === 'INACTIVE') {
          clauses.push({ active: false });
        }
      }

      if (entity.statusField === 'scope') {
        if (status === DomainFilterScope.USER || status === DomainFilterScope.GLOBAL) {
          clauses.push({ scope: status });
        }
      }
    }

    if (entityKey === 'domain-filters' && !user.roles.includes('ADMIN')) {
      clauses.push({
        OR: [{ scope: DomainFilterScope.GLOBAL }, { ownerId: user.id }],
      });
    }

    if (clauses.length === 0) {
      return {};
    }

    if (clauses.length === 1) {
      return clauses[0]!;
    }

    return { AND: clauses };
  }

  private collectWarnings(
    entityKey: AdminScaffoldEntityKey,
    normalized: Record<string, unknown>,
  ) {
    const warnings: string[] = [];

    if (entityKey === 'quote-bundle-templates' && normalized.items) {
      warnings.push('Updating items replaces all existing bundle lines for this template.');
    }

    if (entityKey === 'domain-filters' && normalized.scope === DomainFilterScope.GLOBAL) {
      warnings.push('GLOBAL filters are visible to all users with domain filter read access.');
    }

    return warnings;
  }

  private assertRecordVisibility(
    entityKey: AdminScaffoldEntityKey,
    user: AuthUser,
    record: Record<string, unknown>,
  ) {
    if (entityKey !== 'domain-filters') {
      return;
    }

    const scope = this.readScopeFromRecord(record, 'scope');
    const ownerId = this.readStringFromRecord(record, 'ownerId');
    const isAdmin = user.roles.includes('ADMIN');

    if (isAdmin || scope === DomainFilterScope.GLOBAL || ownerId === user.id) {
      return;
    }

    throw new ForbiddenException('Domain filter is not visible to current user');
  }

  private readScopeFromRecord(
    record: Record<string, unknown>,
    key: string,
  ): DomainFilterScope | undefined {
    const raw = record[key];
    if (typeof raw !== 'string') {
      return undefined;
    }

    if (raw === DomainFilterScope.USER || raw === DomainFilterScope.GLOBAL) {
      return raw;
    }

    return undefined;
  }

  private readStringFromRecord(record: Record<string, unknown>, key: string) {
    const value = record[key];
    if (typeof value === 'string') {
      return value;
    }

    return undefined;
  }

  private readUnknownFromRecord(record: Record<string, unknown>, key: string) {
    if (!Object.prototype.hasOwnProperty.call(record, key)) {
      return undefined;
    }

    return record[key];
  }

  private assertPermission(user: AuthUser, permission: string) {
    if (!user.permissions.includes(permission)) {
      throw new ForbiddenException(`Missing permission: ${permission}`);
    }
  }

  private getEntityDefinition(entityKey: AdminScaffoldEntityKey) {
    const entity = this.entityDefinitions[entityKey];
    if (!entity) {
      throw new NotFoundException(`Unsupported low-risk admin entity: ${entityKey}`);
    }
    return entity;
  }

  private getDelegate(entityKey: AdminScaffoldEntityKey): PrismaDelegate {
    const delegateKey =
      entityKey === 'suppliers'
        ? 'supplier'
        : entityKey === 'quote-bundle-templates'
          ? 'quoteBundleTemplate'
          : 'domainFilter';

    const delegate = (this.prisma as unknown as Record<string, unknown>)[delegateKey];
    if (!delegate || typeof delegate !== 'object') {
      throw new NotFoundException(`Prisma delegate ${delegateKey} is not available`);
    }

    return delegate as PrismaDelegate;
  }

  private getInclude(entityKey: AdminScaffoldEntityKey) {
    if (entityKey === 'quote-bundle-templates') {
      return {
        items: {
          include: {
            product: true,
          },
          orderBy: { productId: 'asc' },
        },
      };
    }

    if (entityKey === 'domain-filters') {
      return {
        owner: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
      };
    }

    return undefined;
  }

  private getOrderBy(entityKey: AdminScaffoldEntityKey) {
    if (entityKey === 'suppliers') {
      return [{ active: 'desc' }, { code: 'asc' }];
    }

    if (entityKey === 'quote-bundle-templates') {
      return [{ active: 'desc' }, { code: 'asc' }];
    }

    return [{ isDefault: 'desc' }, { name: 'asc' }];
  }

  private getAuditEntityName(entityKey: AdminScaffoldEntityKey) {
    if (entityKey === 'suppliers') return 'Supplier';
    if (entityKey === 'quote-bundle-templates') return 'QuoteBundleTemplate';
    return 'DomainFilter';
  }
}
