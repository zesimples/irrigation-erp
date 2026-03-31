import { Injectable } from '@nestjs/common';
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
  asTrimmedString,
  buildValidationResult,
} from './validation.utils';

@Injectable()
export class SuppliersOfficeAdapter implements OfficeDataAdapter {
  readonly metadata: OfficeDatasetMetadata = {
    key: 'suppliers',
    label: 'Suppliers',
    description: 'Procurement supplier contacts and activation status.',
    supportsExport: true,
    supportsImport: true,
    sampleSchema: {
      code: 'SUP-PT-001',
      name: 'Agri Supply Hub',
      email: 'sales@agrisupplyhub.pt',
      phone: '+351210000010',
      active: true,
    },
  };

  constructor(private readonly prisma: PrismaService) {}

  async exportRows(limit = 200) {
    const rows = await this.prisma.supplier.findMany({
      take: Math.max(1, Math.min(1000, limit)),
      orderBy: { code: 'asc' },
    });

    return rows.map((row) => ({
      code: row.code,
      name: row.name,
      email: row.email,
      phone: row.phone,
      active: row.active,
      createdAt: row.createdAt.toISOString(),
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
        email: asTrimmedString(row.email),
        phone: asTrimmedString(row.phone),
        active: asBoolean(row.active) ?? true,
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
          message: `Duplicate supplier code in payload: ${code}`,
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

    const existing = await this.prisma.supplier.findMany({
      where: {
        code: { in: codes },
      },
      select: {
        code: true,
      },
    });

    const existingCodeSet = new Set(existing.map((entry) => entry.code));

    let created = 0;
    let updated = 0;

    for (const row of rows) {
      const code = row.code as string;
      const isExisting = existingCodeSet.has(code);

      if (isExisting) {
        updated += 1;
      } else {
        created += 1;
      }

      if (options.dryRun) {
        continue;
      }

      await this.prisma.supplier.upsert({
        where: { code },
        create: {
          code,
          name: row.name as string,
          email: row.email as string | undefined,
          phone: row.phone as string | undefined,
          active: row.active !== false,
        },
        update: {
          name: row.name as string,
          email: row.email as string | undefined,
          phone: row.phone as string | undefined,
          active: row.active !== false,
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
}
