import {
  Activity,
  AdminScaffoldEntity,
  Quotation,
  AdminScaffoldListResponse,
  AnnualFeeInvoiceLine,
  AppLicense,
  AuthLoginOutcome,
  AuthUser,
  BillingSchedule,
  ConnectivityAnomaly,
  Customer,
  DomainFilter,
  EnrichedProduct,
  EnrichedStockAlert,
  EquipmentDataQuarantineRecord,
  EquipmentSyncRun,
  InstalledAsset,
  Intervention,
  InventoryBalance,
  IrrigationKpiSnapshot,
  JobRecord,
  KpiSnapshot,
  OfficeInteropAdapter,
  OfficeInteropImportResult,
  OfficeInteropValidationResult,
  PasswordPolicy,
  Proposal,
  PurchaseOrder,
  QuoteBundleTemplate,
  ReorderRecommendation,
  SalesOrder,
  ServiceContract,
  ServiceFeeCatalogue,
  SimCard,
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

  // ─── Module D — Inventory Enrichment ───────────────────────────────────────
  listEnrichedProducts: () => apiRequest<EnrichedProduct[]>("inventory-enrichment/products"),
  updateProductEnrichment: (productId: string, payload: { manufacturer?: string; oemModel?: string; leadTimeDays?: number }) =>
    apiRequest<EnrichedProduct>(`inventory-enrichment/products/${productId}/enrichment`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  listEnrichedStockAlerts: () => apiRequest<EnrichedStockAlert[]>("inventory-enrichment/stock-alerts"),

  // ─── Module A — SIM Lifecycle ───────────────────────────────────────────────
  listSims: () => apiRequest<SimCard[]>("sim-lifecycle/sims"),
  getSim: (iccid: string) => apiRequest<SimCard>(`sim-lifecycle/sims/${iccid}`),
  createSim: (payload: { iccid: string; carrier?: string; dataPlan?: string; status?: string }) =>
    apiRequest<SimCard>("sim-lifecycle/sims", { method: "POST", body: JSON.stringify(payload) }),
  updateSimStatus: (iccid: string, status: string) =>
    apiRequest<SimCard>(`sim-lifecycle/sims/${iccid}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }),
  assignSim: (assetId: string, iccid: string) =>
    apiRequest<InstalledAsset>(`sim-lifecycle/assets/${assetId}/assign-sim`, {
      method: "POST",
      body: JSON.stringify({ iccid }),
    }),
  unassignSim: (assetId: string) =>
    apiRequest<{ assetId: string; unassignedIccid: string }>(`sim-lifecycle/assets/${assetId}/sim`, {
      method: "DELETE",
    }),
  getSimHistory: (assetId: string) =>
    apiRequest<{ id: string; oldIccid: string | null; newIccid: string | null; swappedAt: string; swappedBy?: { id: string; fullName: string } | null }[]>(
      `sim-lifecycle/assets/${assetId}/sim-history`,
    ),
  setInstallationDate: (assetId: string, payload: { installationDate: string; warrantyMonths?: number }) =>
    apiRequest<InstalledAsset>(`sim-lifecycle/assets/${assetId}/installation-date`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  listConnectivityAnomalies: () => apiRequest<ConnectivityAnomaly[]>("sim-lifecycle/connectivity-anomalies"),

  // ─── Module B — Billing Engine ─────────────────────────────────────────────
  listFeeCatalogue: () => apiRequest<ServiceFeeCatalogue[]>("billing-engine/fees"),
  createFeeCatalogue: (payload: { code: string; name: string; unitPrice: number; currency?: string }) =>
    apiRequest<ServiceFeeCatalogue>("billing-engine/fees", { method: "POST", body: JSON.stringify(payload) }),
  updateFeeCatalogue: (id: string, payload: { name?: string; unitPrice?: number; active?: boolean }) =>
    apiRequest<ServiceFeeCatalogue>(`billing-engine/fees/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  getBillingSchedule: (assetId: string) =>
    apiRequest<BillingSchedule | null>(`billing-engine/schedules/asset/${assetId}`),
  pauseBillingSchedule: (assetId: string, reason?: string) =>
    apiRequest<BillingSchedule>(`billing-engine/schedules/asset/${assetId}/pause`, {
      method: "POST",
      body: JSON.stringify({ reason }),
    }),
  resumeBillingSchedule: (assetId: string, nextDueDate?: string) =>
    apiRequest<BillingSchedule>(`billing-engine/schedules/asset/${assetId}/resume`, {
      method: "POST",
      body: JSON.stringify({ nextDueDate }),
    }),
  cancelBillingSchedule: (assetId: string, reason?: string) =>
    apiRequest<BillingSchedule>(`billing-engine/schedules/asset/${assetId}/cancel`, {
      method: "POST",
      body: JSON.stringify({ reason }),
    }),
  listPendingInvoiceLines: () => apiRequest<AnnualFeeInvoiceLine[]>("billing-engine/invoice-lines/pending"),

  // ─── Module C — Interventions & Proposals ──────────────────────────────────
  listInterventions: (assetId?: string) =>
    apiRequest<Intervention[]>("interventions", { query: { assetId } }),
  getIntervention: (id: string) => apiRequest<Intervention>(`interventions/${id}`),
  createIntervention: (payload: {
    installedAssetId: string;
    workOrderId?: string;
    type: string;
    description: string;
    damageDescription?: string;
    attachments?: string[];
  }) =>
    apiRequest<Intervention>("interventions", { method: "POST", body: JSON.stringify(payload) }),
  listProposals: (customerId?: string) =>
    apiRequest<Proposal[]>(`interventions/proposals/by-customer/${customerId ?? "all"}`),
  getProposal: (id: string) => apiRequest<Proposal>(`interventions/proposals/${id}`),
  createProposal: (payload: {
    interventionId?: string;
    customerId: string;
    currency?: string;
    notes?: string;
    lineItems: Array<{
      productId?: string;
      descriptionSnapshot: string;
      quantity: number;
      unitPrice?: number;
      taxRate: number;
      discountPct?: number;
    }>;
  }) =>
    apiRequest<{ proposal: Proposal; coverageBanner: string | null }>("interventions/proposals", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateProposalStatus: (id: string, status: string) =>
    apiRequest<Proposal>(`interventions/proposals/${id}/status`, {
      method: "POST",
      body: JSON.stringify({ status }),
    }),

  // ─── Module E — Software Licensing ─────────────────────────────────────────
  listLicenses: (customerId?: string) =>
    apiRequest<AppLicense[]>("licensing", { query: { customerId } }),
  getLicense: (id: string) => apiRequest<AppLicense>(`licensing/${id}`),
  createLicense: (payload: { customerId: string; installedAssetId: string }) =>
    apiRequest<AppLicense>("licensing", { method: "POST", body: JSON.stringify(payload) }),
  revokeLicense: (id: string, reason: string) =>
    apiRequest<AppLicense>(`licensing/${id}`, {
      method: "DELETE",
      body: JSON.stringify({ reason }),
    }),
  runLicenseSuspensionCheck: () =>
    apiRequest<{ suspended: number; reactivated: number; skipped: number }>(
      "licensing/run-suspension-check",
      { method: "POST" },
    ),
};
