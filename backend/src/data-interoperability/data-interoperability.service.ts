import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../common/types/auth-user';
import { CustomersOfficeAdapter } from './adapters/customers-office.adapter';
import { OfficeDataAdapter } from './adapters/office-data.adapter';
import { QuoteBundlesOfficeAdapter } from './adapters/quote-bundles-office.adapter';
import { SuppliersOfficeAdapter } from './adapters/suppliers-office.adapter';

@Injectable()
export class DataInteroperabilityService {
  private readonly adapters: Record<string, OfficeDataAdapter>;

  constructor(
    customersAdapter: CustomersOfficeAdapter,
    suppliersAdapter: SuppliersOfficeAdapter,
    quoteBundlesAdapter: QuoteBundlesOfficeAdapter,
    private readonly auditService: AuditService,
  ) {
    this.adapters = {
      [customersAdapter.metadata.key]: customersAdapter,
      [suppliersAdapter.metadata.key]: suppliersAdapter,
      [quoteBundlesAdapter.metadata.key]: quoteBundlesAdapter,
    };
  }

  listAdapters() {
    return Object.values(this.adapters).map((adapter) => adapter.metadata);
  }

  async exportDataset(dataset: string, limit: number | undefined, user: AuthUser) {
    const adapter = this.getAdapter(dataset);
    const rows = await adapter.exportRows(limit);

    await this.auditService.log({
      actorId: user.id,
      action: 'INTEROP_EXPORT',
      entityName: 'DataInteroperability',
      entityId: dataset,
      metadata: {
        limit,
        exportedRows: rows.length,
      },
    });

    return {
      dataset,
      count: rows.length,
      rows,
    };
  }

  async validateImport(dataset: string, rows: unknown[], user: AuthUser) {
    const adapter = this.getAdapter(dataset);
    this.assertRowsLimit(rows);
    return adapter.validateRows(rows, user);
  }

  async importDataset(
    dataset: string,
    rows: unknown[],
    dryRun: boolean,
    user: AuthUser,
  ) {
    const adapter = this.getAdapter(dataset);
    this.assertRowsLimit(rows);

    const validation = await adapter.validateRows(rows, user);

    if (!validation.valid) {
      return {
        dataset,
        dryRun: true,
        accepted: false,
        message: 'Validation failed. Fix errors before importing.',
        validation,
      };
    }

    if (!dryRun && !user.roles.includes('ADMIN')) {
      throw new ForbiddenException('Only ADMIN users can execute non-dry-run imports');
    }

    const result = await adapter.importRows(validation.normalizedRows, {
      dryRun,
      user,
    });

    await this.auditService.log({
      actorId: user.id,
      action: dryRun ? 'INTEROP_IMPORT_DRY_RUN' : 'INTEROP_IMPORT_EXECUTE',
      entityName: 'DataInteroperability',
      entityId: dataset,
      metadata: {
        processed: result.processed,
        created: result.created,
        updated: result.updated,
        skipped: result.skipped,
      },
    });

    return {
      dataset,
      accepted: true,
      ...result,
      validation,
    };
  }

  private getAdapter(dataset: string) {
    const adapter = this.adapters[dataset];
    if (!adapter) {
      throw new NotFoundException(`Unsupported interoperability dataset: ${dataset}`);
    }

    return adapter;
  }

  private assertRowsLimit(rows: unknown[]) {
    if (rows.length > 5000) {
      throw new BadRequestException(
        'Import payload too large. Max 5000 rows per request for integrity verification.',
      );
    }
  }
}
