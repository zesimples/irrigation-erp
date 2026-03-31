import { StateTransitionDefinition, StatefulEntityType } from './state-machine.types';

function isAdminLike(context: Record<string, unknown>): boolean {
  const roles = (context.actorRoles as string[] | undefined) ?? [];
  return roles.includes('ADMIN') || roles.includes('FIELD_COORDINATOR');
}

const workOrderStartGuard: StateTransitionDefinition['guard'] = (context) => {
  const enforceAssignee = Boolean(context.enforceAssignee);
  if (!enforceAssignee) {
    return true;
  }

  const assignedTechnicianId = context.assignedTechnicianId as string | undefined;
  if (!assignedTechnicianId) {
    return false;
  }

  const actorId = context.actorId as string | undefined;
  if (!actorId) {
    return false;
  }

  if (isAdminLike(context)) {
    return true;
  }

  return assignedTechnicianId === actorId;
};

const workOrderCompleteGuard: StateTransitionDefinition['guard'] = (context) => {
  const enforceAssignee = Boolean(context.enforceAssignee);
  if (!enforceAssignee) {
    return true;
  }

  const actorId = context.actorId as string | undefined;
  const assignedTechnicianId = context.assignedTechnicianId as string | undefined;
  if (!actorId || !assignedTechnicianId) {
    return false;
  }

  return isAdminLike(context) || actorId === assignedTechnicianId;
};

export const STATE_MACHINE_DEFINITIONS: Record<
  StatefulEntityType,
  StateTransitionDefinition[]
> = {
  QUOTATION: [
    { from: 'DRAFT', to: 'SUBMITTED' },
    { from: 'SUBMITTED', to: 'APPROVED' },
    { from: 'DRAFT', to: 'APPROVED' },
    { from: 'SUBMITTED', to: 'REJECTED' },
    { from: 'DRAFT', to: 'REJECTED' },
    { from: 'APPROVED', to: 'CONVERTED' },
  ],
  SALES_ORDER: [
    { from: 'DRAFT', to: 'CONFIRMED' },
    { from: 'CONFIRMED', to: 'RESERVED' },
    { from: 'RESERVED', to: 'PARTIALLY_FULFILLED' },
    { from: 'RESERVED', to: 'FULFILLED' },
    { from: 'PARTIALLY_FULFILLED', to: 'FULFILLED' },
    { from: 'CONFIRMED', to: 'CANCELLED' },
    { from: 'RESERVED', to: 'CANCELLED' },
    { from: 'PARTIALLY_FULFILLED', to: 'CANCELLED' },
  ],
  WORK_ORDER: [
    { from: 'OPEN', to: 'ASSIGNED' },
    { from: 'ASSIGNED', to: 'ASSIGNED' },
    {
      from: 'ASSIGNED',
      to: 'IN_PROGRESS',
      guard: workOrderStartGuard,
      guardMessage: 'Only assigned technician or coordinator can start this work order',
    },
    {
      from: 'ASSIGNED',
      to: 'COMPLETED',
      guard: workOrderCompleteGuard,
      guardMessage: 'Only assigned technician or coordinator can complete this work order',
    },
    {
      from: 'IN_PROGRESS',
      to: 'COMPLETED',
      guard: workOrderCompleteGuard,
      guardMessage: 'Only assigned technician or coordinator can complete this work order',
    },
    { from: 'OPEN', to: 'CANCELLED' },
    { from: 'ASSIGNED', to: 'CANCELLED' },
    { from: 'IN_PROGRESS', to: 'CANCELLED' },
  ],
  PURCHASE_ORDER: [
    { from: 'DRAFT', to: 'ISSUED' },
    { from: 'ISSUED', to: 'PARTIALLY_RECEIVED' },
    { from: 'ISSUED', to: 'RECEIVED' },
    { from: 'PARTIALLY_RECEIVED', to: 'RECEIVED' },
    { from: 'DRAFT', to: 'CANCELLED' },
    { from: 'ISSUED', to: 'CANCELLED' },
    { from: 'PARTIALLY_RECEIVED', to: 'CANCELLED' },
  ],
};
