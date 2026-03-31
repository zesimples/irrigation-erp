import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ActivityStatus, Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { KpiSnapshotsService } from '../kpi-snapshots/kpi-snapshots.service';
import { CompleteActivityDto } from './dto/complete-activity.dto';
import { CreateActivityDto } from './dto/create-activity.dto';
import { CreateFollowUpDto } from './dto/create-follow-up.dto';
import { ListActivitiesDto } from './dto/list-activities.dto';

@Injectable()
export class ActivitiesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly kpiSnapshotsService: KpiSnapshotsService,
  ) {}

  async create(dto: CreateActivityDto, actorId: string) {
    const activity = await this.prisma.activity.create({
      data: {
        entityType: dto.entityType.toUpperCase(),
        entityId: dto.entityId,
        summary: dto.summary,
        details: dto.details,
        activityType: dto.activityType ?? 'TODO',
        ownerId: dto.ownerId,
        createdById: actorId,
        dueDate: dto.dueDate ? new Date(dto.dueDate) : undefined,
      },
      include: {
        owner: { select: { id: true, fullName: true, email: true } },
        createdBy: { select: { id: true, fullName: true, email: true } },
      },
    });

    await this.auditService.log({
      actorId,
      action: 'CREATE_ACTIVITY',
      entityName: 'Activity',
      entityId: activity.id,
      afterData: activity,
      metadata: {
        entityType: activity.entityType,
        entityId: activity.entityId,
      },
    });

    await this.kpiSnapshotsService.refreshGlobal();

    return activity;
  }

  async list(query: ListActivitiesDto) {
    return this.prisma.activity.findMany({
      where: {
        entityType: query.entityType?.toUpperCase(),
        entityId: query.entityId,
        status: query.status,
        ownerId: query.ownerId,
      },
      include: {
        owner: { select: { id: true, fullName: true, email: true } },
        createdBy: { select: { id: true, fullName: true, email: true } },
        completedBy: { select: { id: true, fullName: true, email: true } },
      },
      orderBy: [{ status: 'asc' }, { dueDate: 'asc' }, { createdAt: 'desc' }],
    });
  }

  async complete(activityId: string, dto: CompleteActivityDto, actorId: string) {
    const activity = await this.prisma.activity.findUnique({ where: { id: activityId } });
    if (!activity) {
      throw new NotFoundException(`Activity ${activityId} not found`);
    }

    if (activity.status !== ActivityStatus.OPEN) {
      throw new BadRequestException('Only OPEN activities can be completed');
    }

    const completed = await this.prisma.activity.update({
      where: { id: activityId },
      data: {
        status: ActivityStatus.DONE,
        completedAt: new Date(),
        completedById: actorId,
        metadata: dto.completionNote
          ? ({ completionNote: dto.completionNote } as Prisma.InputJsonValue)
          : undefined,
      },
      include: {
        owner: { select: { id: true, fullName: true, email: true } },
        createdBy: { select: { id: true, fullName: true, email: true } },
        completedBy: { select: { id: true, fullName: true, email: true } },
      },
    });

    await this.auditService.log({
      actorId,
      action: 'COMPLETE_ACTIVITY',
      entityName: 'Activity',
      entityId: activityId,
      beforeData: activity,
      afterData: completed,
      metadata: dto.completionNote ? { completionNote: dto.completionNote } : undefined,
    });

    await this.kpiSnapshotsService.refreshGlobal();

    return completed;
  }

  async createFollowUp(activityId: string, dto: CreateFollowUpDto, actorId: string) {
    const parent = await this.prisma.activity.findUnique({ where: { id: activityId } });
    if (!parent) {
      throw new NotFoundException(`Activity ${activityId} not found`);
    }

    const followUp = await this.prisma.activity.create({
      data: {
        entityType: parent.entityType,
        entityId: parent.entityId,
        summary: dto.summary,
        details: dto.details,
        activityType: dto.activityType ?? parent.activityType,
        ownerId: dto.ownerId ?? parent.ownerId,
        createdById: actorId,
        dueDate: dto.dueDate ? new Date(dto.dueDate) : undefined,
        followUpActivityId: parent.id,
      },
      include: {
        owner: { select: { id: true, fullName: true, email: true } },
        createdBy: { select: { id: true, fullName: true, email: true } },
      },
    });

    await this.auditService.log({
      actorId,
      action: 'CREATE_ACTIVITY_FOLLOW_UP',
      entityName: 'Activity',
      entityId: followUp.id,
      afterData: followUp,
      metadata: { parentActivityId: parent.id },
    });

    await this.kpiSnapshotsService.refreshGlobal();

    return followUp;
  }
}
