import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuthUser } from '../../common/types/auth-user';
import { PrismaService } from '../../prisma/prisma.service';
import {
  OfficeDataAdapter,
  OfficeDatasetMetadata,
  OfficeImportResult,
  OfficeImportValidationIssue,
} from './office-data.adapter';
import {
  asBoolean,
  asNumber,
  asTrimmedString,
  buildValidationResult,
} from './validation.utils';

interface NormalizedBundleItem {
  productSku: string;
  quantity: number;
  unitPrice: number;
  taxRate: number;
  discountPct: number;
}

@Injectable()
export class QuoteBundlesOfficeAdapter implements OfficeDataAdapter {
  readonly metadata: OfficeDatasetMetadata = {
    key: 'quote-bundles',
    label: 'Quote Bundle Templates',
    description: 'Sales office quote presets with product SKU mapping.',
    supportsExport: true,
    supportsImport: true,
    sampleSchema: {
      code: 'QBT-STARTER-KIT',
      name: 'Starter Irrigation Kit',
      currency: 'EUR',
      active: true,
      items: [
        {
          productSku: 'KIT-VALVE-001',
          quantity: 1,
          unitPrice: 89.5,
          taxRate: 23,
          discountPct: 0,
        },
      ],
    },
  };

  constructor(private readonly prisma: PrismaService) {}

  async exportRows(limit = 200) {
    const bundles = await this.prisma.quoteBundleTemplate.findMany({
      take: Math.max(1, Math.min(1000, limit)),
      orderBy: { code: 'asc' },
      include: {
        items: {
          include: {
            product: {
              select: {
                sku: true,
                name: true,
              },
            },
          },
          orderBy: {
            productId: 'asc',
          },
        },
      },
    });

    return bundles.map((bundle) => ({
      code: bundle.code,
      name: bundle.name,
      description: bundle.description,
      currency: bundle.currency,
      active: bundle.active,
      items: bundle.items.map((item) => ({
        productSku: item.product.sku,
        productName: item.product.name,
        quantity: item.quantity,
        unitPrice: Number(item.unitPrice),
        taxRate: Number(item.taxRate),
        discountPct: Number(item.discountPct),
      })),
    }));
  }

  async validateRows(rows: unknown[], _user: AuthUser) {
    const issues: OfficeImportValidationIssue[] = [];
    const normalizedRows: Record<string, unknown>[] = [];

    rows.forEach((raw, index) => {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        issues.push({
          code: 'ROW_INVALID',
          severity: 'error',
          row: index,
          message: 'Row must be a JSON object.',
        });
        return;
      }

      const row = raw as Record<string, unknown>;
      const code = asTrimmedString(row.code)?.toUpperCase();
      const name = asTrimmedString(row.name);
      const currency = asTrimmedString(row.currency) ?? 'EUR';
      const active = asBoolean(row.active) ?? true;
      const items = this.parseItems(row.items, index, issues);

      if (!code) {
        issues.push({
          code: 'CODE_REQUIRED',
          severity: 'error',
          row: index,
          field: 'code',
          message: 'code is required.',
        });
      }

      if (!name) {
        issues.push({
          code: 'NAME_REQUIRED',
          severity: 'error',
          row: index,
          field: 'name',
          message: 'name is required.',
        });
      }

      normalizedRows.push({
        code,
        name,
        description: asTrimmedString(row.description),
        currency,
        active,
        items,
      });
    });

    const duplicateCodes = normalizedRows
      .map((row) => row.code)
      .filter((value): value is string => typeof value === 'string')
      .filter((code, index, all) => all.indexOf(code) !== index);

    if (duplicateCodes.length > 0) {
      Array.from(new Set(duplicateCodes)).forEach((code) => {
        issues.push({
          code: 'DUPLICATE_CODE',
          severity: 'error',
          row: -1,
          field: 'code',
          message: `Duplicate quote-bundle code in payload: ${code}`,
        });
      });
    }

    const referencedSkus = normalizedRows.flatMap((row) => {
      const items = row.items;
      if (!Array.isArray(items)) {
        return [];
      }

      return items
        .map((item) => (item as Record<string, unknown>).productSku)
        .filter((value): value is string => typeof value === 'string');
    });

    if (referencedSkus.length > 0) {
      const uniqueSkus = Array.from(new Set(referencedSkus));
      const products = await this.prisma.product.findMany({
        where: {
          sku: { in: uniqueSkus },
          active: true,
        },
        select: {
          sku: true,
        },
      });

      const productSet = new Set(products.map((product) => product.sku));

      uniqueSkus
        .filter((sku) => !productSet.has(sku))
        .forEach((sku) => {
          issues.push({
            code: 'SKU_NOT_FOUND',
            severity: 'error',
            row: -1,
            field: 'items.productSku',
            message: `Referenced SKU not found or inactive: ${sku}`,
          });
        });
    }

    return buildValidationResult(this.metadata.key, normalizedRows, issues);
  }

  async importRows(
    rows: Record<string, unknown>[],
    options: { dryRun: boolean; user: AuthUser },
  ): Promise<Omit<OfficeImportResult, 'dataset' | 'validation'>> {
    const codes = rows
      .map((row) => row.code)
      .filter((value): value is string => typeof value === 'string');

    const existing = await this.prisma.quoteBundleTemplate.findMany({
      where: {
        code: {
          in: codes,
        },
      },
      select: {
        code: true,
      },
    });

    const existingCodeSet = new Set(existing.map((entry) => entry.code));

    const allSkus = rows.flatMap((row) => {
      const items = row.items;
      if (!Array.isArray(items)) {
        return [];
      }

      return items
        .map((item) => (item as Record<string, unknown>).productSku)
        .filter((value): value is string => typeof value === 'string');
    });

    const products = await this.prisma.product.findMany({
      where: {
        sku: { in: Array.from(new Set(allSkus)) },
      },
      select: {
        id: true,
        sku: true,
      },
    });

    const productBySku = new Map(products.map((product) => [product.sku, product.id]));

    let created = 0;
    let updated = 0;

    for (const row of rows) {
      const code = row.code as string;
      const isExisting = existingCodeSet.has(code);
      const normalizedItems = (row.items as NormalizedBundleItem[]).map((item) => {
        const productId = productBySku.get(item.productSku);
        if (!productId) {
          throw new Error(`SKU ${item.productSku} missing during import execution`);
        }

        return {
          productId,
          quantity: item.quantity,
          unitPrice: new Prisma.Decimal(item.unitPrice.toFixed(2)),
          taxRate: new Prisma.Decimal(item.taxRate.toFixed(2)),
          discountPct: new Prisma.Decimal(item.discountPct.toFixed(2)),
        };
      });

      if (isExisting) {
        updated += 1;
      } else {
        created += 1;
      }

      if (options.dryRun) {
        continue;
      }

      await this.prisma.quoteBundleTemplate.upsert({
        where: { code },
        create: {
          code,
          name: row.name as string,
          description: row.description as string | undefined,
          currency: (row.currency as string) ?? 'EUR',
          active: row.active !== false,
          items: {
            create: normalizedItems,
          },
        },
        update: {
          name: row.name as string,
          description: row.description as string | undefined,
          currency: (row.currency as string) ?? 'EUR',
          active: row.active !== false,
          items: {
            deleteMany: {},
            create: normalizedItems,
          },
        },
      });
    }

    return {
      dryRun: options.dryRun,
      processed: rows.length,
      created,
      updated,
      skipped: 0,
    };
  }

  private parseItems(
    input: unknown,
    rowIndex: number,
    issues: OfficeImportValidationIssue[],
  ): NormalizedBundleItem[] {
    if (!Array.isArray(input) || input.length === 0) {
      issues.push({
        code: 'ITEMS_REQUIRED',
        severity: 'error',
        row: rowIndex,
        field: 'items',
        message: 'items must be a non-empty array.',
      });
      return [];
    }

    const parsed: NormalizedBundleItem[] = [];

    input.forEach((rawItem, itemIndex) => {
      if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) {
        issues.push({
          code: 'ITEM_INVALID',
          severity: 'error',
          row: rowIndex,
          field: `items[${itemIndex}]`,
          message: 'Item must be an object.',
        });
        return;
      }

      const item = rawItem as Record<string, unknown>;
      const productSku = asTrimmedString(item.productSku)?.toUpperCase();
      const quantity = asNumber(item.quantity);
      const unitPrice = asNumber(item.unitPrice);
      const taxRate = asNumber(item.taxRate);
      const discountPct = asNumber(item.discountPct) ?? 0;

      if (!productSku) {
        issues.push({
          code: 'SKU_REQUIRED',
          severity: 'error',
          row: rowIndex,
          field: `items[${itemIndex}].productSku`,
          message: 'productSku is required.',
        });
      }

      if (!quantity || quantity <= 0) {
        issues.push({
          code: 'QUANTITY_INVALID',
          severity: 'error',
          row: rowIndex,
          field: `items[${itemIndex}].quantity`,
          message: 'quantity must be greater than zero.',
        });
      }

      if (unitPrice === undefined || unitPrice < 0) {
        issues.push({
          code: 'UNIT_PRICE_INVALID',
          severity: 'error',
          row: rowIndex,
          field: `items[${itemIndex}].unitPrice`,
          message: 'unitPrice must be a non-negative number.',
        });
      }

      if (taxRate === undefined || taxRate < 0) {
        issues.push({
          code: 'TAX_RATE_INVALID',
          severity: 'error',
          row: rowIndex,
          field: `items[${itemIndex}].taxRate`,
          message: 'taxRate must be a non-negative number.',
        });
      }

      if (discountPct < 0 || discountPct > 100) {
        issues.push({
          code: 'DISCOUNT_INVALID',
          severity: 'error',
          row: rowIndex,
          field: `items[${itemIndex}].discountPct`,
          message: 'discountPct must be between 0 and 100.',
        });
      }

      parsed.push({
        productSku: productSku ?? '',
        quantity: quantity ?? 0,
        unitPrice: unitPrice ?? 0,
        taxRate: taxRate ?? 0,
        discountPct,
      });
    });

    const duplicateSkus = parsed
      .map((item) => item.productSku)
      .filter((sku, index, all) => all.indexOf(sku) !== index);

    if (duplicateSkus.length > 0) {
      Array.from(new Set(duplicateSkus)).forEach((sku) => {
        issues.push({
          code: 'DUPLICATE_ITEM_SKU',
          severity: 'error',
          row: rowIndex,
          field: 'items.productSku',
          message: `Duplicate SKU in bundle item list: ${sku}`,
        });
      });
    }

    return parsed;
  }
}
