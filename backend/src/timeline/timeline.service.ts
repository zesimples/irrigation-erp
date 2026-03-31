import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface TimelineItem {
  id: string;
  kind: 'note' | 'transition' | 'activity' | 'audit' | 'asset_event';
  createdAt: Date;
  author?: { id: string; fullName: string; email: string } | null;
  title: string;
  body?: string;
  metadata?: Prisma.JsonValue | null;
}

function mapEntityTypeToAuditEntityName(entityType: string): string {
  const normalized = entityType.toUpperCase();
  if (normalized === 'SALES_ORDER') return 'SalesOrder';
  if (normalized === 'WORK_ORDER') return 'WorkOrder';
  if (normalized === 'CUSTOMER') return 'Customer';
  if (normalized === 'INSTALLED_ASSET') return 'InstalledAsset';
  if (normalized === 'PURCHASE_ORDER') return 'PurchaseOrder';
  if (normalized === 'QUOTATION') return 'Quotation';
  return entityType;
}

@Injectable()
export class TimelineService {
  constructor(private readonly prisma: PrismaService) {}

  async addNote(entityType: string, entityId: string, body: string, authorId?: string, attachments?: Array<Record<string, unknown>>) {
    return this.prisma.chatterEntry.create({
      data: {
        entityType: entityType.toUpperCase(),
        entityId,
        body,
        authorId,
        attachments: attachments as Prisma.InputJsonValue | undefined,
      },
      include: {
        author: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
      },
    });
  }

  async getTimeline(entityType: string, entityId: string, take = 100): Promise<TimelineItem[]> {
    const normalizedType = entityType.toUpperCase();
    const auditEntityName = mapEntityTypeToAuditEntityName(normalizedType);

    const [notes, transitions, activities, audits, assetEvents] = await Promise.all([
      this.prisma.chatterEntry.findMany({
        where: { entityType: normalizedType, entityId },
        include: {
          author: { select: { id: true, fullName: true, email: true } },
        },
        orderBy: { createdAt: 'desc' },
        take,
      }),
      this.prisma.stateTransitionEvent.findMany({
        where: { entityType: normalizedType, entityId },
        include: {
          triggeredBy: { select: { id: true, fullName: true, email: true } },
        },
        orderBy: { createdAt: 'desc' },
        take,
      }),
      this.prisma.activity.findMany({
        where: { entityType: normalizedType, entityId },
        include: {
          createdBy: { select: { id: true, fullName: true, email: true } },
          owner: { select: { id: true, fullName: true, email: true } },
          completedBy: { select: { id: true, fullName: true, email: true } },
        },
        orderBy: { createdAt: 'desc' },
        take,
      }),
      this.prisma.auditLog.findMany({
        where: {
          entityName: auditEntityName,
          entityId,
        },
        include: {
          actor: {
            select: {
              id: true,
              fullName: true,
              email: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        take,
      }),
      normalizedType === 'INSTALLED_ASSET'
        ? this.prisma.assetHistoryEvent.findMany({
            where: { installedAssetId: entityId },
            orderBy: { createdAt: 'desc' },
            take,
          })
        : Promise.resolve([]),
    ]);

    const entries: TimelineItem[] = [
      ...notes.map((note) => ({
        id: `note:${note.id}`,
        kind: 'note' as const,
        createdAt: note.createdAt,
        author: note.author,
        title: 'Note',
        body: note.body,
        metadata: note.attachments,
      })),
      ...transitions.map((transition) => ({
        id: `transition:${transition.id}`,
        kind: 'transition' as const,
        createdAt: transition.createdAt,
        author: transition.triggeredBy,
        title: `${transition.fromState} → ${transition.toState}`,
        body: transition.triggerAction,
        metadata: transition.metadata,
      })),
      ...activities.map((activity) => ({
        id: `activity:${activity.id}`,
        kind: 'activity' as const,
        createdAt: activity.createdAt,
        author: activity.createdBy,
        title: `${activity.activityType} · ${activity.status}`,
        body: activity.summary,
        metadata: {
          owner: activity.owner,
          dueDate: activity.dueDate,
          completedAt: activity.completedAt,
          completedBy: activity.completedBy,
          details: activity.details,
        } as Prisma.JsonObject,
      })),
      ...audits.map((audit) => ({
        id: `audit:${audit.id}`,
        kind: 'audit' as const,
        createdAt: audit.createdAt,
        author: audit.actor,
        title: audit.action,
        body: `${audit.entityName} ${audit.entityId}`,
        metadata: audit.metadata,
      })),
      ...assetEvents.map((event) => ({
        id: `asset-event:${event.id}`,
        kind: 'asset_event' as const,
        createdAt: event.createdAt,
        author: null,
        title: event.eventType,
        body: event.notes ?? undefined,
        metadata: {
          performedById: event.performedById,
          workOrderId: event.workOrderId,
        } as Prisma.JsonObject,
      })),
    ];

    return entries.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, take);
  }
}
