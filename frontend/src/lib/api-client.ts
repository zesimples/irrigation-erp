import {
  Activity,
  AdminScaffoldEntity,
  Quotation,
  AdminScaffoldListResponse,
  AuthLoginOutcome,
  AuthUser,
  Customer,
  DomainFilter,
  EquipmentDataQuarantineRecord,
  EquipmentSyncRun,
  InstalledAsset,
  InventoryBalance,
  IrrigationKpiSnapshot,
  JobRecord,
  KpiSnapshot,
  OfficeInteropAdapter,
  OfficeInteropImportResult,
  OfficeInteropValidationResult,
  PasswordPolicy,
  PurchaseOrder,
  QuoteBundleTemplate,
  ReorderRecommendation,
  SalesOrder,
  ServiceContract,
  StockAlert,
  StockLocation,
  TimelineEntry,
  TelemetryIntegrationQualityMetrics,
  TelemetryIntegrationStatus,
  Technician,
  TwoFactorBackupCodesResponse,
  TwoFactorEnrollmentConfirmResponse,
  TwoFactorEnrollmentInitResponse,
  TwoFactorStatus,
  SerialUnit,
  WorkOrder,
} from "@/lib/types";

export class ApiError extends Error {
  status: number;
  details?: unknown;

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

async function parseResponse<T>(response: Response): Promise<T> {
  const contentType = response.headers.get("content-type") ?? "";
  const isJson = contentType.includes("application/json");
  const payload = isJson ? await response.json() : await response.text();

  if (!response.ok) {
    const requestId = response.headers.get("x-request-id") ?? undefined;

    const message =
      typeof payload === "object" && payload
        ? "message" in payload
          ? Array.isArray(payload.message)
            ? payload.message.join(", ")
            : String(payload.message)
          : "error" in payload
            ? String(payload.error)
            : "detail" in payload
              ? String(payload.detail)
              : `Request failed (${response.status}${response.statusText ? ` ${response.statusText}` : ""})`
        : typeof payload === "string"
          ? payload
          : `Request failed (${response.status}${response.statusText ? ` ${response.statusText}` : ""})`;

    const enrichedMessage = requestId ? `${message} [request-id: ${requestId}]` : message;

    throw new ApiError(enrichedMessage, response.status, payload);
  }

  return payload as T;
}

function buildIdempotencyKey(path: string): string {
  const base =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2);

  return `${path}:${Date.now()}:${base}`;
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit & { query?: Record<string, string | number | undefined> } = {},
): Promise<T> {
  const { query, ...rest } = init;
  const search = new URLSearchParams();

  Object.entries(query ?? {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      search.set(key, String(value));
    }
  });

  const queryString = search.toString();
  const url = `/api/backend/${path}${queryString ? `?${queryString}` : ""}`;

  const method = (rest.method ?? "GET").toUpperCase();
  const headers = new Headers({
    "Content-Type": "application/json",
    ...(rest.headers ?? {}),
  });

  if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    const key = headers.get("x-idempotency-key") ?? headers.get("idempotency-key");
    const resolvedKey = key ?? buildIdempotencyKey(path);
    headers.set("x-idempotency-key", resolvedKey);
    headers.set("idempotency-key", resolvedKey);
  }

  const response = await fetch(url, {
    ...rest,
    headers,
  });

  return parseResponse<T>(response);
}

export async function authLogin(email: string, password: string) {
  const response = await fetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });

  return parseResponse<AuthLoginOutcome>(response);
}

export async function authVerifyTwoFactor(
  challengeId: string,
  challengeToken: string,
  code: string,
) {
  const response = await fetch("/api/auth/verify-2fa", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ challengeId, challengeToken, code }),
  });

  return parseResponse<{ user: AuthUser }>(response);
}

export async function fetchTwoFactorStatus() {
  return apiRequest<TwoFactorStatus>("auth/2fa/status");
}

export async function initTwoFactorEnrollment() {
  return apiRequest<TwoFactorEnrollmentInitResponse>("auth/2fa/enroll/init", {
    method: "POST",
  });
}

export async function confirmTwoFactorEnrollment(code: string) {
  return apiRequest<TwoFactorEnrollmentConfirmResponse>("auth/2fa/enroll/confirm", {
    method: "POST",
    body: JSON.stringify({ code }),
  });
}

export async function regenerateTwoFactorBackupCodes(verificationCode: string) {
  return apiRequest<TwoFactorBackupCodesResponse>("auth/2fa/backup-codes/regenerate", {
    method: "POST",
    body: JSON.stringify({ verificationCode }),
  });
}

export async function disableTwoFactor(password: string, verificationCode: string) {
  return apiRequest<{ enabled: boolean; message: string }>("auth/2fa/disable", {
    method: "POST",
    body: JSON.stringify({ password, verificationCode }),
  });
}

export async function authRequestPasswordReset(email: string) {
  const response = await fetch("/api/auth/password-reset/request", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });

  return parseResponse<{ message: string; resetToken?: string }>(response);
}

export async function authConfirmPasswordReset(token: string, newPassword: string) {
  const response = await fetch("/api/auth/password-reset/confirm", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, newPassword }),
  });

  return parseResponse<{ message: string }>(response);
}

export async function fetchPasswordPolicy() {
  const response = await fetch("/api/auth/password-policy", {
    cache: "no-store",
  });

  return parseResponse<PasswordPolicy>(response);
}

export async function authLogout() {
  const response = await fetch("/api/auth/logout", {
    method: "POST",
  });

  return parseResponse<{ success: boolean }>(response);
}

export async function authMe() {
  const response = await fetch("/api/auth/me", {
    cache: "no-store",
  });

  return parseResponse<{ user: AuthUser }>(response);
}

export const api = {
  listCustomers: (query?: { filterId?: string; domain?: string }) =>
    apiRequest<Customer[]>("crm/customers", { query }),
  getCustomer: (customerId: string) => apiRequest<Customer>(`crm/customers/${customerId}`),

  listSalesOrders: () => apiRequest<SalesOrder[]>("sales/orders"),
  getSalesOrder: (orderId: string) => apiRequest<SalesOrder>(`sales/orders/${orderId}`),
  cancelSalesOrder: (orderId: string) =>
    apiRequest<SalesOrder>(`sales/orders/${orderId}/cancel`, { method: "POST" }),
  listQuoteBundles: () => apiRequest<QuoteBundleTemplate[]>("sales/quote-bundles"),

  listQuotations: () => apiRequest<Quotation[]>("sales/quotations"),

  listSerialUnits: (locationId: string, productId: string) =>
    apiRequest<SerialUnit[]>("inventory/serials", { query: { locationId, productId } }),
  listBalances: (query?: { filterId?: string; domain?: string }) =>
    apiRequest<InventoryBalance[]>("inventory/balances", { query }),
  listAlerts: (status?: string) => apiRequest<StockAlert[]>("inventory/alerts", { query: { status } }),
  listLocations: () => apiRequest<StockLocation[]>("inventory/locations"),

  listWorkOrders: (query?: { filterId?: string; domain?: string }) =>
    apiRequest<WorkOrder[]>("field-service/work-orders", { query }),
  getWorkOrder: (workOrderId: string) =>
    apiRequest<WorkOrder>(`field-service/work-orders/${workOrderId}`),
  getWorkOrderCoverage: (workOrderId: string) =>
    apiRequest<WorkOrder["coverage"]>(`field-service/work-orders/${workOrderId}/coverage`),
  listServiceContracts: (customerId?: string) =>
    apiRequest<ServiceContract[]>("field-service/work-orders/service-contracts/list", {
      query: { customerId },
    }),

  listInstalledAssets: () => apiRequest<InstalledAsset[]>("installed-assets"),
  getInstalledAsset: (assetId: string) => apiRequest<InstalledAsset>(`installed-assets/${assetId}`),
  updateAssetDigitalTwin: (assetId: string, payload: Record<string, unknown>) =>
    apiRequest<InstalledAsset>(`installed-assets/${assetId}/digital-twin`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  addAssetCalibration: (assetId: string, payload: Record<string, unknown>) =>
    apiRequest<InstalledAsset>(`installed-assets/${assetId}/calibrations`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  replaceAssetSerial: (assetId: string, payload: Record<string, unknown>) =>
    apiRequest<InstalledAsset>(`installed-assets/${assetId}/replace-serial`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  listPurchaseOrders: () => apiRequest<PurchaseOrder[]>("purchasing/purchase-orders"),
  listReorderRecommendations: () =>
    apiRequest<ReorderRecommendation[]>("purchasing/reorder-recommendations"),

  listActivities: (query: {
    entityType?: string;
    entityId?: string;
    status?: string;
    ownerId?: string;
  }) => apiRequest<Activity[]>("activities", { query }),
  createActivity: (payload: Record<string, unknown>) =>
    apiRequest<Activity>("activities", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  completeActivity: (activityId: string, completionNote?: string) =>
    apiRequest<Activity>(`activities/${activityId}/complete`, {
      method: "POST",
      body: JSON.stringify({ completionNote }),
    }),
  createFollowUpActivity: (activityId: string, payload: Record<string, unknown>) =>
    apiRequest<Activity>(`activities/${activityId}/follow-up`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getTimeline: (entityType: string, entityId: string) =>
    apiRequest<TimelineEntry[]>(`timeline/${entityType}/${entityId}`),
  addTimelineNote: (
    entityType: string,
    entityId: string,
    payload: { body: string; attachments?: Record<string, unknown>[] },
  ) =>
    apiRequest<TimelineEntry>(`timeline/${entityType}/${entityId}/notes`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  listDomainFilters: (query?: { moduleKey?: string; entityType?: string }) =>
    apiRequest<DomainFilter[]>("domain-filters", { query }),
  createDomainFilter: (payload: Record<string, unknown>) =>
    apiRequest<DomainFilter>("domain-filters", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  listAdminScaffoldEntities: () =>
    apiRequest<AdminScaffoldEntity[]>("admin/scaffold/entities"),
  listAdminScaffoldRecords: <TRecord = Record<string, unknown>>(
    entityKey: AdminScaffoldEntity["key"],
    query?: { q?: string; status?: string; page?: number; pageSize?: number },
  ) => apiRequest<AdminScaffoldListResponse<TRecord>>(`admin/scaffold/${entityKey}`, { query }),
  createAdminScaffoldRecord: (
    entityKey: AdminScaffoldEntity["key"],
    payload: Record<string, unknown>,
  ) =>
    apiRequest<Record<string, unknown>>(`admin/scaffold/${entityKey}`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateAdminScaffoldRecord: (
    entityKey: AdminScaffoldEntity["key"],
    recordId: string,
    payload: Record<string, unknown>,
  ) =>
    apiRequest<Record<string, unknown>>(`admin/scaffold/${entityKey}/${recordId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  validateAdminScaffoldPayload: (
    entityKey: AdminScaffoldEntity["key"],
    payload: {
      operation: "create" | "update";
      payload: Record<string, unknown>;
      recordId?: string;
    },
  ) =>
    apiRequest<{
      valid: boolean;
      normalized: Record<string, unknown>;
      warnings: string[];
    }>(`admin/scaffold/${entityKey}/validate`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  listInteroperabilityAdapters: () =>
    apiRequest<OfficeInteropAdapter[]>("interoperability/adapters"),
  exportInteroperabilityDataset: (dataset: string, limit = 200) =>
    apiRequest<{ dataset: string; count: number; rows: Record<string, unknown>[] }>(
      `interoperability/${dataset}/export`,
      { query: { limit } },
    ),
  validateInteroperabilityImport: (dataset: string, rows: Record<string, unknown>[]) =>
    apiRequest<OfficeInteropValidationResult>(`interoperability/${dataset}/import/validate`, {
      method: "POST",
      body: JSON.stringify({ rows }),
    }),
  importInteroperabilityDataset: (
    dataset: string,
    rows: Record<string, unknown>[],
    dryRun = true,
  ) =>
    apiRequest<OfficeInteropImportResult>(`interoperability/${dataset}/import`, {
      method: "POST",
      body: JSON.stringify({ rows, dryRun }),
    }),

  getKpiSnapshot: () => apiRequest<KpiSnapshot>("dashboard/kpi-snapshot"),
  getIrrigationKpiSnapshot: () =>
    apiRequest<IrrigationKpiSnapshot>("dashboard/irrigation-kpi-snapshot"),

  getTelemetryIntegrationStatus: () =>
    apiRequest<TelemetryIntegrationStatus>("telemetry/integration/status"),
  triggerTelemetrySync: (payload: {
    providerKey?: string;
    jobKind?: "DEVICES" | "TELEMETRY" | "METADATA" | "FULL";
    maxAttempts?: number;
  }) =>
    apiRequest<EquipmentSyncRun>("telemetry/integration/sync", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  listTelemetrySyncRuns: (query?: {
    limit?: number;
    status?: "RUNNING" | "RETRYING" | "SUCCEEDED" | "FAILED" | "PARTIAL";
  }) => apiRequest<EquipmentSyncRun[]>("telemetry/integration/runs", { query }),
  getTelemetrySyncRun: (runId: string) =>
    apiRequest<EquipmentSyncRun>(`telemetry/integration/runs/${runId}`),
  listTelemetryQuarantine: (query?: {
    providerKey?: string;
    unresolvedOnly?: "true" | "false";
    limit?: number;
  }) => apiRequest<EquipmentDataQuarantineRecord[]>("telemetry/integration/quarantine", { query }),
  resolveTelemetryQuarantine: (recordId: string, resolutionNotes?: string) =>
    apiRequest<EquipmentDataQuarantineRecord>(
      `telemetry/integration/quarantine/${recordId}/resolve`,
      {
        method: "POST",
        body: JSON.stringify({ resolutionNotes }),
      },
    ),
  getTelemetryQuality: (providerKey?: string) =>
    apiRequest<TelemetryIntegrationQualityMetrics>("telemetry/integration/quality", {
      query: { providerKey },
    }),

  listJobs: (limit = 20) => apiRequest<JobRecord[]>("jobs", { query: { limit } }),

  cancelPurchaseOrder: (purchaseOrderId: string) =>
    apiRequest<PurchaseOrder>(`purchasing/purchase-orders/${purchaseOrderId}/cancel`, {
      method: "POST",
    }),

  listTechnicians: () => apiRequest<Technician[]>("field-service/technicians"),
  setTechnicianActive: (userId: string, active: boolean) =>
    apiRequest<Technician>(`field-service/technicians/${userId}`, {
      method: "PATCH",
      body: JSON.stringify({ active }),
    }),
  createTechnician: (payload: {
    fullName: string;
    email: string;
    password: string;
    skillLevel: string;
    certifications?: string;
  }) =>
    apiRequest<Technician>("field-service/technicians", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  createTechnicianVanLocation: (userId: string) =>
    apiRequest<StockLocation>(`field-service/technicians/${userId}/van-location`, {
      method: "POST",
    }),
};
