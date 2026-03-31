import { ForbiddenException, Injectable } from '@nestjs/common';
import { AuthUser } from '../common/types/auth-user';

@Injectable()
export class RecordAccessService {
  private isAdminLike(user: AuthUser): boolean {
    return (
      user.roles.includes('ADMIN') ||
      user.roles.includes('FIELD_COORDINATOR') ||
      user.roles.includes('INVENTORY_MANAGER') ||
      user.roles.includes('SALES_MANAGER') ||
      user.roles.includes('PURCHASING_MANAGER')
    );
  }

  workOrderWhere(user: AuthUser): Record<string, unknown> | undefined {
    if (this.isAdminLike(user)) {
      return undefined;
    }

    if (user.roles.includes('TECHNICIAN')) {
      return {
        assignedTechnicianId: user.id,
      };
    }

    return undefined;
  }

  installedAssetWhere(user: AuthUser): Record<string, unknown> | undefined {
    if (this.isAdminLike(user)) {
      return undefined;
    }

    if (user.roles.includes('TECHNICIAN')) {
      return {
        OR: [
          {
            installationWorkOrder: {
              assignedTechnicianId: user.id,
            },
          },
          {
            maintenanceWorkOrders: {
              some: {
                assignedTechnicianId: user.id,
              },
            },
          },
        ],
      };
    }

    return undefined;
  }

  inventoryBalanceWhere(user: AuthUser): Record<string, unknown> | undefined {
    if (this.isAdminLike(user)) {
      return undefined;
    }

    if (user.roles.includes('TECHNICIAN')) {
      return {
        location: {
          technicianUserId: user.id,
        },
      };
    }

    return undefined;
  }

  assertWorkOrderAccess(user: AuthUser, workOrder: { assignedTechnicianId: string | null }) {
    if (this.isAdminLike(user)) {
      return;
    }

    if (user.roles.includes('TECHNICIAN') && workOrder.assignedTechnicianId !== user.id) {
      throw new ForbiddenException('Technicians can only access assigned work orders');
    }
  }

  assertInstalledAssetAccess(
    user: AuthUser,
    input: {
      installationWorkOrderAssignedTechnicianId?: string | null;
      maintenanceAssignedTechnicianIds?: string[];
    },
  ) {
    if (this.isAdminLike(user)) {
      return;
    }

    if (user.roles.includes('TECHNICIAN')) {
      const isOwnerInstallation =
        input.installationWorkOrderAssignedTechnicianId === user.id;
      const isOwnerMaintenance =
        input.maintenanceAssignedTechnicianIds?.includes(user.id) ?? false;

      if (!isOwnerInstallation && !isOwnerMaintenance) {
        throw new ForbiddenException('Technicians can only access their assigned assets');
      }
    }
  }
}
