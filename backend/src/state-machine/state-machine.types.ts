import { Prisma } from '@prisma/client';

export type StatefulEntityType =
  | 'QUOTATION'
  | 'SALES_ORDER'
  | 'WORK_ORDER'
  | 'PURCHASE_ORDER';

export interface TransitionContext {
  actorId?: string;
  actorRoles?: string[];
  actorPermissions?: string[];
  [key: string]: unknown;
}

export interface StateTransitionDefinition {
  from: string;
  to: string;
  guard?: (context: TransitionContext) => boolean;
  guardMessage?: string;
}

export interface EnforceTransitionInput {
  entityType: StatefulEntityType;
  entityId: string;
  fromState: string;
  toState: string;
  triggerAction: string;
  actorId?: string;
  metadata?: Prisma.InputJsonValue;
  context?: TransitionContext;
  tx?: Prisma.TransactionClient;
}
