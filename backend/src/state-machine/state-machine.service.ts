import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { STATE_MACHINE_DEFINITIONS } from './state-machine.config';
import {
  EnforceTransitionInput,
  StateTransitionDefinition,
  StatefulEntityType,
} from './state-machine.types';

@Injectable()
export class StateMachineService {
  constructor(private readonly prisma: PrismaService) {}

  getAllowedTransitions(entityType: StatefulEntityType, fromState: string): string[] {
    return STATE_MACHINE_DEFINITIONS[entityType]
      .filter((definition) => definition.from === fromState)
      .map((definition) => definition.to);
  }

  assertTransitionAllowed(
    entityType: StatefulEntityType,
    fromState: string,
    toState: string,
    context: Record<string, unknown> = {},
  ): StateTransitionDefinition {
    const definition = STATE_MACHINE_DEFINITIONS[entityType].find(
      (candidate) => candidate.from === fromState && candidate.to === toState,
    );

    if (!definition) {
      const allowed = this.getAllowedTransitions(entityType, fromState);
      throw new BadRequestException(
        `Invalid ${entityType} transition ${fromState} -> ${toState}. Allowed from ${fromState}: ${allowed.join(', ') || 'none'}`,
      );
    }

    if (definition.guard && !definition.guard(context)) {
      throw new BadRequestException(
        definition.guardMessage ??
          `Guard rejected transition ${entityType} ${fromState} -> ${toState}`,
      );
    }

    return definition;
  }

  async enforceAndRecord(input: EnforceTransitionInput): Promise<void> {
    this.assertTransitionAllowed(
      input.entityType,
      input.fromState,
      input.toState,
      {
        ...(input.context ?? {}),
        actorId: input.actorId,
      },
    );

    const client = input.tx ?? this.prisma;

    await client.stateTransitionEvent.create({
      data: {
        entityType: input.entityType,
        entityId: input.entityId,
        fromState: input.fromState,
        toState: input.toState,
        triggerAction: input.triggerAction,
        triggeredById: input.actorId,
        metadata: input.metadata,
      },
    });
  }

  async listEntityTransitions(
    entityType: string,
    entityId: string,
    take = 50,
  ): Promise<
    Array<{
      id: string;
      fromState: string;
      toState: string;
      triggerAction: string;
      createdAt: Date;
      triggeredBy: { id: string; fullName: string; email: string } | null;
      metadata: Prisma.JsonValue | null;
    }>
  > {
    return this.prisma.stateTransitionEvent.findMany({
      where: {
        entityType,
        entityId,
      },
      include: {
        triggeredBy: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take,
    });
  }
}
