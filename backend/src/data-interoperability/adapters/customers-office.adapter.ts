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
  asTrimmedString,
  buildValidationResult,
} from './validation.utils';

@Injectable()
export class CustomersOfficeAdapter implements OfficeDataAdapter {
  readonly metadata: OfficeDatasetMetadata = {
    key: 'customers',
    label: 'CRM Customers',
    description: 'Backoffice customer master data without property/work-order migration.',
    supportsExport: true,
    supportsImport: true,
    sampleSchema: {
      code: 'CUST-1001',
      legalName: 'Farm Vale Lda',
      vatNumber: 'PT123456789',
      email: 'ops@farmvale.pt',
      phone: '+351210000000',
      active: true,
      notes: 'Imported from office spreadsheet',
    },
  };

  constructor(private readonly prisma: PrismaService) {}

  async exportRows(limit = 200) {
    const records = await this.prisma.customer.findMany({
      take: Math.max(1, Math.min(1000, limit)),
      orderBy: { createdAt: 'desc' },
      include: {
        contacts: {
          where: { isPrimary: true },
          orderBy: { createdAt: 'asc' },
          take: 1,
        },
        sites: {
          select: {
            id: true,
          },
        },
      },
    });

    return records.map((customer) => ({
      code: customer.code,
      legalName: customer.legalName,
      vatNumber: customer.vatNumber,
      email: customer.email,
      phone: customer.phone,
      active: customer.status === 'ACTIVE',
      notes: customer.notes,
      primaryContactName: customer.contacts[0]?.fullName,
      siteCount: customer.sites.length,
      updatedAt: customer.updatedAt.toISOString(),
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
      const legalName = asTrimmedString(row.legalName);
      const active = asBoolean(row.active);

      if (!code) {
        issues.push({
          code: 'CODE_REQUIRED',
          severity: 'error',
          row: index,
          field: 'code',
          message: 'code is required.',
        });
      }

      if (!legalName) {
        issues.push({
          code: 'LEGAL_NAME_REQUIRED',
          severity: 'error',
          row: index,
          field: 'legalName',
          message: 'legalName is required.',
        });
      }

      normalizedRows.push({
        code,
        legalName,
        vatNumber: asTrimmedString(row.vatNumber),
        email: asTrimmedString(row.email),
        phone: asTrimmedString(row.phone),
        active: active ?? true,
        notes: asTrimmedString(row.notes),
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
          message: `Duplicate customer code in payload: ${code}`,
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

    const existing = await this.prisma.customer.findMany({
      where: {
        code: { in: codes },
      },
      select: {
        id: true,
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

      await this.prisma.customer.upsert({
        where: { code },
        create: {
          code,
          legalName: row.legalName as string,
          vatNumber: row.vatNumber as string | undefined,
          email: row.email as string | undefined,
          phone: row.phone as string | undefined,
          status: row.active === false ? 'INACTIVE' : 'ACTIVE',
          notes: row.notes as string | undefined,
          createdById: options.user.id,
        },
        update: {
          legalName: row.legalName as string,
          vatNumber: row.vatNumber as string | undefined,
          email: row.email as string | undefined,
          phone: row.phone as string | undefined,
          status: row.active === false ? 'INACTIVE' : 'ACTIVE',
          notes: row.notes as string | undefined,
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
