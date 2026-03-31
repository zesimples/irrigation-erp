export type Numeric = number | string;

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  roles: string[];
  permissions: string[];
  tokenVersion: number;
}

export interface AuthBackendLoginResponse {
  tokenType: string;
  accessToken: string;
  refreshToken: string;
  accessTtl: string | number;
  refreshTtl: string | number;
  user: AuthUser;
  requiresTwoFactor?: false;
}

export interface AuthLoginClientSuccess {
  user: AuthUser;
  requiresTwoFactor?: false;
}

export interface AuthTwoFactorChallengeResponse {
  requiresTwoFactor: true;
  challengeId: string;
  challengeToken: string;
  method: "TOTP" | "EMAIL_OTP";
  expiresInSeconds: number;
}

export interface TwoFactorStatus {
  enabled: boolean;
  method: "TOTP" | null;
  backupCodesRemaining: number;
  hasPendingEnrollment: boolean;
  confirmedAt: string | null;
}

export interface TwoFactorEnrollmentInitResponse {
  method: "TOTP";
  otpauthUri: string;
  qrCodeDataUrl: string;
  manualEntryKey: string;
  issuer: string;
}

export interface TwoFactorEnrollmentConfirmResponse {
  enabled: boolean;
  backupCodes: string[];
}

export interface TwoFactorBackupCodesResponse {
  backupCodes: string[];
  generatedAt: string;
}

export type AuthLoginOutcome = AuthLoginClientSuccess | AuthTwoFactorChallengeResponse;

export interface PasswordPolicy {
  minLength: number;
  requireUppercase: boolean;
  requireLowercase: boolean;
  requireNumber: boolean;
  requireSymbol: boolean;
  preventEmailPart: boolean;
}

export interface TechnicianProfile {
  id: string;
  skillLevel: string;
  certifications?: string | null;
}

export interface Technician {
  id: string;
  email: string;
  fullName: string;
  active: boolean;
  createdAt: string;
  technician: TechnicianProfile;
  stockLocations: Array<{ id: string; code: string; name: string }>;
}

export interface CustomerContact {
  id: string;
  customerId: string;
  fullName: string;
  email?: string;
  phone?: string;
  jobTitle?: string;
  isPrimary: boolean;
  createdAt: string;
}

export interface CustomerSite {
  id: string;
  customerId: string;
  siteCode: string;
  siteName: string;
  address?: Record<string, unknown>;
  latitude?: Numeric;
  longitude?: Numeric;
  irrigationType?: string;
  active: boolean;
  createdAt: string;
}

export interface Customer {
  id: string;
  code: string;
  legalName: string;
  vatNumber?: string;
  email?: string;
  phone?: string;
  status: "ACTIVE" | "INACTIVE";
  billingAddress?: Record<string, unknown>;
  notes?: string;
  createdAt: string;
  updatedAt: string;
  contacts: CustomerContact[];
  sites: CustomerSite[];
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  unitOfMeasure: string;
  requiresSerial: boolean;
  reorderPoint: number;
  active?: boolean;
}

export interface StockLocation {
  id: string;
  code: string;
  name: string;
  type: "WAREHOUSE" | "TECHNICIAN_VAN" | "FIELD";
  warehouseId?: string;
  technicianUserId?: string;
  active: boolean;
  warehouse?: Warehouse;
  technician?: { id: string; fullName: string; email: string };
}

export interface Warehouse {
  id: string;
  code: string;
  name: string;
  location?: string;
}

export interface InventoryBalance {
  id: string;
  productId: string;
  warehouseId?: string;
  locationId: string;
  quantityOnHand: number;
  quantityReserved: number;
  updatedAt: string;
  product: Product;
  warehouse?: Warehouse;
  location: StockLocation;
}

export interface StockAlert {
  id: string;
  productId: string;
  locationId: string;
  threshold: number;
  availableQuantity: number;
  status: "OPEN" | "ACKNOWLEDGED" | "RESOLVED";
  message?: string;
  acknowledgedAt?: string;
  product: Product;
  location: StockLocation;
  acknowledgedBy?: { id: string; fullName: string };
  createdAt: string;
}

export interface SalesOrderItem {
  id: string;
  salesOrderId: string;
  productId: string;
  quantityOrdered: number;
  quantityReserved: number;
  quantityInstalled: number;
  unitPrice: Numeric;
  taxRate: Numeric;
  lineTotal: Numeric;
  product?: Product;
}

export interface SalesOrder {
  id: string;
  orderNumber: string;
  quotationId?: string;
  customerId: string;
  siteId?: string;
  status:
    | "DRAFT"
    | "CONFIRMED"
    | "RESERVED"
    | "PARTIALLY_FULFILLED"
    | "FULFILLED"
    | "CANCELLED";
  currency: string;
  totalNet: Numeric;
  totalTax: Numeric;
  totalGross: Numeric;
  createdAt: string;
  updatedAt: string;
  customer?: Customer;
  site?: CustomerSite;
  items: SalesOrderItem[];
  reservations?: StockReservation[];
  workOrders?: WorkOrder[];
}

export interface StockReservationLine {
  id: string;
  reservationId: string;
  salesOrderItemId: string;
  productId: string;
  quantity: number;
  serialUnitId?: string;
  product?: Product;
  serialUnit?: SerialUnit;
}

export interface StockReservation {
  id: string;
  salesOrderId: string;
  sourceLocationId: string;
  warehouseId?: string;
  status: "ACTIVE" | "RELEASED" | "CONSUMED";
  createdAt: string;
  sourceLocation?: StockLocation;
  lines: StockReservationLine[];
}

export interface SerialUnit {
  id: string;
  serialNumber: string;
  productId: string;
  warehouseId?: string;
  currentLocationId?: string;
  status: "IN_STOCK" | "RESERVED" | "INSTALLED" | "RETURNED" | "SCRAPPED";
}

export interface WorkOrderCloseReport {
  id: string;
  workOrderId: string;
  summaryNotes?: string;
  checklist?: Record<string, unknown>[];
  partsUsed?: Record<string, unknown>[];
  photos?: Record<string, unknown>[];
  signature?: Record<string, unknown>;
  offlineQueuedAt?: string;
  submittedFrom?: string;
}

export interface WorkOrderCoverage {
  warranty: {
    active: boolean;
    until?: string | null;
  };
  serviceContract?: {
    id: string;
    contractNumber: string;
    status: "ACTIVE" | "PAUSED" | "EXPIRED" | "CANCELLED";
    includedVisits: number;
    consumedVisits: number;
    remainingVisits: number;
    endDate?: string | null;
  } | null;
  covered: boolean;
}

export interface WorkOrder {
  id: string;
  workOrderNumber: string;
  type: "INSTALLATION" | "MAINTENANCE" | "REPAIR";
  customerId: string;
  siteId?: string;
  salesOrderId?: string;
  installedAssetId?: string;
  serviceContractId?: string;
  status: "OPEN" | "ASSIGNED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
  priority: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  description: string;
  scheduledStart?: string;
  scheduledEnd?: string;
  assignedTechnicianId?: string;
  completionNotes?: string;
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
  customer?: Customer;
  site?: CustomerSite;
  assignedTechnician?: { id: string; fullName: string; email: string };
  installedAsset?: InstalledAsset;
  salesOrder?: SalesOrder;
  serviceContract?: {
    id: string;
    contractNumber: string;
    status: "ACTIVE" | "PAUSED" | "EXPIRED" | "CANCELLED";
    includedVisits: number;
    consumedVisits: number;
  };
  closeReport?: WorkOrderCloseReport;
  coverage?: WorkOrderCoverage;
}

export interface InstalledAssetHistoryEvent {
  id: string;
  installedAssetId: string;
  workOrderId?: string;
  eventType: "INSTALLED" | "MAINTENANCE" | "REPAIR" | "MOVE" | "INSPECTION";
  notes?: string;
  performedById?: string;
  createdAt: string;
}

export interface InstalledAssetCalibrationEvent {
  id: string;
  installedAssetId: string;
  calibratedAt: string;
  calibrationType?: string;
  notes?: string;
  performedById?: string;
}

export interface InstalledAsset {
  id: string;
  assetTag: string;
  customerId: string;
  siteId?: string;
  productId: string;
  serialUnitId?: string;
  salesOrderItemId?: string;
  installationWorkOrderId?: string;
  installedAt: string;
  warrantyUntil?: string;
  firmwareVersion?: string;
  installationDepthCm?: number;
  irrigationZone?: string;
  cropContext?: string;
  soilContext?: string;
  lastCalibrationAt?: string;
  calibrationIntervalDays?: number;
  status: "ACTIVE" | "INACTIVE" | "RETIRED";
  customer?: Customer;
  site?: CustomerSite;
  product?: Product;
  serialUnit?: SerialUnit;
  telemetryDevice?: {
    id: string;
    providerKey: string;
    externalId: string;
    healthStatus: "HEALTHY" | "WARNING" | "CRITICAL" | "STALE" | "OFFLINE";
    lastSeenAt?: string;
    lastBatteryPct?: number;
    lastSignalPct?: number;
  };
  historyEvents: InstalledAssetHistoryEvent[];
  calibrationHistory?: InstalledAssetCalibrationEvent[];
}

export interface Supplier {
  id: string;
  code: string;
  name: string;
  email?: string;
  phone?: string;
  active?: boolean;
}

export interface PurchaseOrderItem {
  id: string;
  purchaseOrderId: string;
  productId: string;
  quantityOrdered: number;
  quantityReceived: number;
  unitCost: Numeric;
  product?: Product;
}

export interface PurchaseOrder {
  id: string;
  poNumber: string;
  supplierId: string;
  warehouseId: string;
  status: "DRAFT" | "ISSUED" | "PARTIALLY_RECEIVED" | "RECEIVED" | "CANCELLED";
  createdAt: string;
  updatedAt: string;
  supplier?: Supplier;
  warehouse?: Warehouse;
  items: PurchaseOrderItem[];
}

export interface QuotationItem {
  id: string;
  productId: string;
  descriptionSnapshot: string;
  quantity: number;
  unitPrice: Numeric;
  taxRate: Numeric;
  discountPct: Numeric;
  lineTotal: Numeric;
  product?: Product;
}

export interface Quotation {
  id: string;
  quotationNumber: string;
  customerId: string;
  siteId?: string;
  status: "DRAFT" | "SUBMITTED" | "APPROVED" | "CONVERTED";
  currency: string;
  validUntil?: string;
  totalNet: Numeric;
  totalTax: Numeric;
  totalGross: Numeric;
  createdAt: string;
  updatedAt: string;
  customer?: Customer;
  items: QuotationItem[];
  salesOrder?: { id: string } | null;
}

export interface QuotationWorkspace {
  id: string;
  quotationNumber: string;
  customerId: string;
  customerName: string;
  status: "DRAFT" | "SUBMITTED" | "APPROVED" | "CONVERTED";
  createdAt: string;
  convertedOrderId?: string;
}

export interface Activity {
  id: string;
  entityType: string;
  entityId: string;
  summary: string;
  details?: string;
  activityType: "TODO" | "CALL" | "EMAIL" | "FOLLOW_UP" | "ON_SITE" | "REVIEW";
  status: "OPEN" | "DONE" | "CANCELLED";
  dueDate?: string;
  owner?: { id: string; fullName: string; email: string };
  createdBy?: { id: string; fullName: string; email: string };
  completedBy?: { id: string; fullName: string; email: string };
  completedAt?: string;
  createdAt: string;
}

export interface TimelineEntry {
  id: string;
  kind: "note" | "transition" | "activity" | "audit" | "asset_event";
  createdAt: string;
  title: string;
  body?: string;
  metadata?: Record<string, unknown>;
  author?: { id: string; fullName: string; email: string } | null;
}

export interface DomainFilter {
  id: string;
  moduleKey: string;
  entityType: string;
  name: string;
  description?: string;
  scope: "USER" | "GLOBAL";
  isDefault: boolean;
  definition: Record<string, unknown>;
  owner?: { id: string; fullName: string; email: string };
}

export interface AdminScaffoldEntity {
  key: "suppliers" | "quote-bundle-templates" | "domain-filters";
  label: string;
  description: string;
  lowRisk: true;
  readPermission: string;
  writePermission: string;
  statusField?: string;
  searchableFields: string[];
}

export interface AdminScaffoldListResponse<TRecord = Record<string, unknown>> {
  entity: AdminScaffoldEntity;
  page: number;
  pageSize: number;
  total: number;
  items: TRecord[];
}

export interface OfficeInteropAdapter {
  key: string;
  label: string;
  description: string;
  supportsExport: boolean;
  supportsImport: boolean;
  sampleSchema: Record<string, unknown>;
}

export interface OfficeInteropValidationIssue {
  code: string;
  severity: "error" | "warning";
  row: number;
  field?: string;
  message: string;
}

export interface OfficeInteropValidationResult {
  dataset: string;
  valid: boolean;
  stats: {
    rowsReceived: number;
    errorCount: number;
    warningCount: number;
  };
  issues: OfficeInteropValidationIssue[];
  normalizedRows: Record<string, unknown>[];
}

export interface OfficeInteropImportResult {
  dataset: string;
  dryRun: boolean;
  accepted: boolean;
  message?: string;
  processed?: number;
  created?: number;
  updated?: number;
  skipped?: number;
  validation: OfficeInteropValidationResult;
}

export interface KpiSnapshot {
  snapshotKey: string;
  openWorkOrders: number;
  lowStockAlerts: number;
  pendingPurchaseOrders: number;
  openActivities: number;
  updatedAt: string;
}

export interface IrrigationKpiSnapshot {
  snapshotKey: string;
  activeDevicesHealthy: number;
  activeDevicesWarning: number;
  activeDevicesCritical: number;
  staleDevices: number;
  avgDataFreshnessMinutes: number;
  mttrByEquipmentType?: Record<string, number>;
  repeatFailuresByModel?: Record<string, number>;
  updatedAt: string;
}

export interface QuoteBundleTemplate {
  id: string;
  code: string;
  name: string;
  description?: string;
  currency: string;
  active?: boolean;
  items: Array<{
    id: string;
    productId: string;
    quantity: number;
    unitPrice: number;
    taxRate: number;
    discountPct: number;
    product?: Product;
  }>;
}

export interface ReorderRecommendation {
  productId: string;
  locationId: string;
  available: number;
  minThreshold: number;
  consumedRecent: number;
  failureUsageRecent: number;
  predictedForHorizon: number;
  recommendedQuantity: number;
  confidenceScore: number;
  rationale: string;
  product?: Product;
  location?: StockLocation;
}

export interface ServiceContract {
  id: string;
  contractNumber: string;
  customerId: string;
  siteId?: string;
  status: "ACTIVE" | "PAUSED" | "EXPIRED" | "CANCELLED";
  startDate: string;
  endDate?: string;
  includedVisits: number;
  consumedVisits: number;
}

export interface JobRecord {
  id: string;
  type: string;
  status: "QUEUED" | "RUNNING" | "SUCCEEDED" | "FAILED" | "CANCELLED";
  errorMessage?: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

export interface EquipmentProviderHealth {
  ok: boolean;
  checkedAt: string;
  latencyMs: number;
  detail?: string;
}

export interface EquipmentProviderStatus {
  key: string;
  kind: "mock" | "http";
  adapterClass: string;
  active: boolean;
  health: EquipmentProviderHealth;
}

export interface EquipmentSyncRun {
  id: string;
  providerKey: string;
  jobKind: "DEVICES" | "TELEMETRY" | "METADATA" | "FULL";
  triggerType: "SCHEDULED" | "ON_DEMAND";
  status: "RUNNING" | "RETRYING" | "SUCCEEDED" | "FAILED" | "PARTIAL";
  attempt: number;
  maxAttempts: number;
  retryBackoffMs: number;
  startedAt: string;
  finishedAt?: string | null;
  nextRetryAt?: string | null;
  stats?: Record<string, unknown>;
  errorTrace?: Record<string, unknown>;
}

export interface EquipmentSyncCheckpoint {
  id: string;
  providerKey: string;
  streamKind: string;
  cursor?: string | null;
  lastSyncedAt?: string | null;
  updatedAt: string;
}

export interface EquipmentDataQuarantineRecord {
  id: string;
  runId?: string | null;
  providerKey: string;
  streamKind: string;
  dedupeKey?: string | null;
  reasonCode: string;
  reasonMessage: string;
  rawPayload: Record<string, unknown>;
  observedAt?: string | null;
  createdAt: string;
  resolvedAt?: string | null;
  resolutionNotes?: string | null;
  resolvedBy?: {
    id: string;
    fullName: string;
    email: string;
  } | null;
  run?: {
    id: string;
    status: string;
    jobKind: string;
  } | null;
}

export interface TelemetryIntegrationQualityMetrics {
  unresolvedCount: number;
  recentCount: number;
  duplicateConflictsLast24h: number;
  byReason: Array<{
    reasonCode: string;
    count: number;
  }>;
  byProvider: Array<{
    providerKey: string;
    count: number;
  }>;
}

export interface TelemetryIntegrationStatus {
  activeProviderKey: string;
  syncEnabled: boolean;
  syncIntervalSeconds: number;
  maxPageSize: number;
  maxPagesPerRun: number;
  retryBackoffMs: number;
  providers: EquipmentProviderStatus[];
  latestRuns: EquipmentSyncRun[];
  checkpoints: EquipmentSyncCheckpoint[];
  quality: TelemetryIntegrationQualityMetrics;
}

export interface ApiErrorPayload {
  statusCode: number;
  message: string | string[];
  error?: string;
}
