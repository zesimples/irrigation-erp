import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../common/types/auth-user';
import { UpdateProductEnrichmentDto } from './dto/update-product-enrichment.dto';

@Injectable()
export class InventoryEnrichmentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async listProducts() {
    const products = await this.prisma.product.findMany({
      orderBy: { sku: 'asc' },
    });

    return products.map((p: typeof products[number]) => this.withMargin(p));
  }

  async getProduct(productId: string) {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
    });

    if (!product) {
      throw new NotFoundException(`Product ${productId} not found`);
    }

    return this.withMargin(product);
  }

  async updateEnrichment(
    productId: string,
    dto: UpdateProductEnrichmentDto,
    user: AuthUser,
  ) {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
    });

    if (!product) {
      throw new NotFoundException(`Product ${productId} not found`);
    }

    const data: Record<string, unknown> = {};
    if (dto.manufacturer !== undefined) data['manufacturer'] = dto.manufacturer;
    if (dto.oemModel !== undefined) data['oemModel'] = dto.oemModel;
    if (dto.leadTimeDays !== undefined) data['leadTimeDays'] = dto.leadTimeDays;

    const updated = await this.prisma.product.update({
      where: { id: productId },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      data: data as any,
    });

    await this.auditService.log({
      actorId: user.id,
      action: 'UPDATE_PRODUCT_ENRICHMENT',
      entityName: 'Product',
      entityId: productId,
      beforeData: {
        manufacturer: product.manufacturer,
        oemModel: product.oemModel,
        leadTimeDays: product.leadTimeDays,
      },
      afterData: {
        manufacturer: updated.manufacturer,
        oemModel: updated.oemModel,
        leadTimeDays: updated.leadTimeDays,
      },
    });

    return this.withMargin(updated);
  }

  /**
   * Return open stock alerts enriched with lead time from the product.
   * Extends M5's reorder recommendations without replacing them.
   */
  async listEnrichedStockAlerts() {
    const alerts = await this.prisma.stockAlert.findMany({
      where: { status: 'OPEN' },
      include: {
        product: {
          select: {
            id: true,
            sku: true,
            name: true,
            leadTimeDays: true,
            manufacturer: true,
            oemModel: true,
          },
        },
        location: { select: { code: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return alerts.map((alert: (typeof alerts)[number]) => ({
      ...alert,
      leadTimeDays: alert.product.leadTimeDays ?? null,
      leadTimeMessage:
        alert.product.leadTimeDays != null
          ? `Item ${alert.product.sku} below threshold — typical reorder takes ${alert.product.leadTimeDays} day(s).`
          : null,
    }));
  }

  private withMargin(product: {
    id: string;
    sku: string;
    name: string;
    manufacturer: string | null;
    oemModel: string | null;
    leadTimeDays: number | null;
    [key: string]: unknown;
  }) {
    // Margin % = (selling - purchase) / selling * 100
    // purchasePrice / sellingPrice live on Product since the spec describes
    // the M5 inventory_items table having those fields. In this codebase
    // Product does not have these columns yet; margin is computed only when
    // both values are present (guard ensures no runtime errors).
    const purchase = (product as Record<string, unknown>)['purchasePrice'];
    const selling = (product as Record<string, unknown>)['sellingPrice'];

    let marginPct: number | null = null;
    if (
      typeof purchase === 'number' &&
      typeof selling === 'number' &&
      selling > 0
    ) {
      marginPct = ((selling - purchase) / selling) * 100;
    } else if (
      purchase != null &&
      selling != null &&
      typeof (selling as { toNumber?: () => number }).toNumber === 'function'
    ) {
      const s = (selling as { toNumber: () => number }).toNumber();
      const p = (purchase as { toNumber: () => number }).toNumber();
      marginPct = s > 0 ? ((s - p) / s) * 100 : null;
    }

    return { ...product, marginPct };
  }
}
