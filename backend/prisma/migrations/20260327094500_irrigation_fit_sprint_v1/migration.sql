-- CreateEnum
CREATE TYPE "TelemetryDeviceType" AS ENUM ('STATION', 'PROBE');

-- CreateEnum
CREATE TYPE "DeviceHealthStatus" AS ENUM ('HEALTHY', 'WARNING', 'CRITICAL', 'STALE', 'OFFLINE');

-- CreateEnum
CREATE TYPE "TelemetryAlertEventType" AS ENUM ('NO_DATA_TIMEOUT', 'BATTERY_LOW', 'SIGNAL_LOW', 'SENSOR_OUT_OF_RANGE', 'SENSOR_DRIFT');

-- CreateEnum
CREATE TYPE "TelemetryAlertSeverity" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

-- CreateEnum
CREATE TYPE "TelemetryAlertStatus" AS ENUM ('OPEN', 'ACKNOWLEDGED', 'RESOLVED');

-- CreateEnum
CREATE TYPE "ServiceContractStatus" AS ENUM ('ACTIVE', 'PAUSED', 'EXPIRED', 'CANCELLED');

-- AlterTable
ALTER TABLE "WorkOrder"
  ADD COLUMN "serviceContractId" TEXT;

-- AlterTable
ALTER TABLE "InstalledAsset"
  ADD COLUMN "firmwareVersion" TEXT,
  ADD COLUMN "installationDepthCm" DECIMAL(8,2),
  ADD COLUMN "irrigationZone" TEXT,
  ADD COLUMN "cropContext" TEXT,
  ADD COLUMN "soilContext" TEXT,
  ADD COLUMN "lastCalibrationAt" TIMESTAMP(3),
  ADD COLUMN "calibrationIntervalDays" INTEGER;

-- CreateTable
CREATE TABLE "InstalledAssetCalibration" (
  "id" TEXT NOT NULL,
  "installedAssetId" TEXT NOT NULL,
  "calibratedAt" TIMESTAMP(3) NOT NULL,
  "calibrationType" TEXT,
  "notes" TEXT,
  "referenceReading" JSONB,
  "performedById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "InstalledAssetCalibration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkOrderCloseReport" (
  "id" TEXT NOT NULL,
  "workOrderId" TEXT NOT NULL,
  "summaryNotes" TEXT,
  "checklist" JSONB,
  "photos" JSONB,
  "signature" JSONB,
  "partsUsed" JSONB,
  "offlineQueuedAt" TIMESTAMP(3),
  "submittedFrom" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "WorkOrderCloseReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ServiceContract" (
  "id" TEXT NOT NULL,
  "contractNumber" TEXT NOT NULL,
  "customerId" TEXT NOT NULL,
  "siteId" TEXT,
  "status" "ServiceContractStatus" NOT NULL DEFAULT 'ACTIVE',
  "startDate" TIMESTAMP(3) NOT NULL,
  "endDate" TIMESTAMP(3),
  "includedVisits" INTEGER NOT NULL DEFAULT 0,
  "consumedVisits" INTEGER NOT NULL DEFAULT 0,
  "terms" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "ServiceContract_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ServiceContractVisit" (
  "id" TEXT NOT NULL,
  "contractId" TEXT NOT NULL,
  "workOrderId" TEXT NOT NULL,
  "consumedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "notes" TEXT,

  CONSTRAINT "ServiceContractVisit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TelemetryDevice" (
  "id" TEXT NOT NULL,
  "providerKey" TEXT NOT NULL,
  "externalId" TEXT NOT NULL,
  "deviceType" "TelemetryDeviceType" NOT NULL,
  "name" TEXT,
  "equipmentType" TEXT,
  "model" TEXT,
  "customerId" TEXT,
  "siteId" TEXT,
  "installedAssetId" TEXT,
  "parentDeviceId" TEXT,
  "metadata" JSONB,
  "lastSeenAt" TIMESTAMP(3),
  "lastBatteryPct" INTEGER,
  "lastSignalPct" INTEGER,
  "stale" BOOLEAN NOT NULL DEFAULT false,
  "healthStatus" "DeviceHealthStatus" NOT NULL DEFAULT 'OFFLINE',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "TelemetryDevice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TelemetrySample" (
  "id" TEXT NOT NULL,
  "deviceId" TEXT NOT NULL,
  "observedAt" TIMESTAMP(3) NOT NULL,
  "batteryPct" INTEGER,
  "signalPct" INTEGER,
  "metrics" JSONB NOT NULL,
  "rawPayload" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "TelemetrySample_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TelemetryRetentionPolicy" (
  "id" TEXT NOT NULL,
  "providerKey" TEXT NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "rawRetentionDays" INTEGER NOT NULL DEFAULT 30,
  "normalizedRetentionDays" INTEGER NOT NULL DEFAULT 365,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "TelemetryRetentionPolicy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TelemetryAlertRule" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "equipmentType" TEXT,
  "customerId" TEXT,
  "siteId" TEXT,
  "noDataTimeoutMinutes" INTEGER,
  "batteryLowThreshold" INTEGER,
  "signalLowThreshold" INTEGER,
  "sensorMetricKey" TEXT,
  "sensorMinValue" DECIMAL(14,4),
  "sensorMaxValue" DECIMAL(14,4),
  "sensorDriftThreshold" DECIMAL(14,4),
  "priorityOverride" "WorkOrderPriority",
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "TelemetryAlertRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TelemetryAlertEvent" (
  "id" TEXT NOT NULL,
  "deviceId" TEXT NOT NULL,
  "ruleId" TEXT,
  "eventType" "TelemetryAlertEventType" NOT NULL,
  "severity" "TelemetryAlertSeverity" NOT NULL,
  "status" "TelemetryAlertStatus" NOT NULL DEFAULT 'OPEN',
  "message" TEXT NOT NULL,
  "metricKey" TEXT,
  "metricValue" DECIMAL(14,4),
  "previousMetricValue" DECIMAL(14,4),
  "context" JSONB,
  "triggeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "resolvedAt" TIMESTAMP(3),
  "triggeredWorkOrderId" TEXT,

  CONSTRAINT "TelemetryAlertEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuoteBundleTemplate" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "currency" TEXT NOT NULL DEFAULT 'EUR',
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "QuoteBundleTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuoteBundleTemplateItem" (
  "id" TEXT NOT NULL,
  "bundleId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL,
  "unitPrice" DECIMAL(14,2) NOT NULL,
  "taxRate" DECIMAL(5,2) NOT NULL,
  "discountPct" DECIMAL(5,2) NOT NULL DEFAULT 0,

  CONSTRAINT "QuoteBundleTemplateItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IrrigationKpiMaterializedSnapshot" (
  "id" TEXT NOT NULL,
  "snapshotKey" TEXT NOT NULL,
  "activeDevicesHealthy" INTEGER NOT NULL DEFAULT 0,
  "activeDevicesWarning" INTEGER NOT NULL DEFAULT 0,
  "activeDevicesCritical" INTEGER NOT NULL DEFAULT 0,
  "staleDevices" INTEGER NOT NULL DEFAULT 0,
  "avgDataFreshnessMinutes" INTEGER NOT NULL DEFAULT 0,
  "mttrByEquipmentType" JSONB,
  "repeatFailuresByModel" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "refreshedByJobId" TEXT,

  CONSTRAINT "IrrigationKpiMaterializedSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "InstalledAssetCalibration_installedAssetId_calibratedAt_idx" ON "InstalledAssetCalibration"("installedAssetId", "calibratedAt");

-- CreateIndex
CREATE UNIQUE INDEX "WorkOrderCloseReport_workOrderId_key" ON "WorkOrderCloseReport"("workOrderId");

-- CreateIndex
CREATE UNIQUE INDEX "ServiceContract_contractNumber_key" ON "ServiceContract"("contractNumber");

-- CreateIndex
CREATE INDEX "ServiceContract_customerId_siteId_status_idx" ON "ServiceContract"("customerId", "siteId", "status");

-- CreateIndex
CREATE INDEX "ServiceContract_startDate_endDate_idx" ON "ServiceContract"("startDate", "endDate");

-- CreateIndex
CREATE UNIQUE INDEX "ServiceContractVisit_workOrderId_key" ON "ServiceContractVisit"("workOrderId");

-- CreateIndex
CREATE INDEX "ServiceContractVisit_contractId_consumedAt_idx" ON "ServiceContractVisit"("contractId", "consumedAt");

-- CreateIndex
CREATE UNIQUE INDEX "TelemetryDevice_providerKey_externalId_key" ON "TelemetryDevice"("providerKey", "externalId");

-- CreateIndex
CREATE UNIQUE INDEX "TelemetryDevice_installedAssetId_key" ON "TelemetryDevice"("installedAssetId");

-- CreateIndex
CREATE INDEX "TelemetryDevice_healthStatus_stale_idx" ON "TelemetryDevice"("healthStatus", "stale");

-- CreateIndex
CREATE INDEX "TelemetryDevice_lastSeenAt_idx" ON "TelemetryDevice"("lastSeenAt");

-- CreateIndex
CREATE INDEX "TelemetryDevice_equipmentType_idx" ON "TelemetryDevice"("equipmentType");

-- CreateIndex
CREATE INDEX "TelemetrySample_deviceId_observedAt_idx" ON "TelemetrySample"("deviceId", "observedAt");

-- CreateIndex
CREATE INDEX "TelemetrySample_observedAt_idx" ON "TelemetrySample"("observedAt");

-- CreateIndex
CREATE UNIQUE INDEX "TelemetryRetentionPolicy_providerKey_key" ON "TelemetryRetentionPolicy"("providerKey");

-- CreateIndex
CREATE UNIQUE INDEX "TelemetryAlertRule_code_key" ON "TelemetryAlertRule"("code");

-- CreateIndex
CREATE INDEX "TelemetryAlertRule_enabled_equipmentType_idx" ON "TelemetryAlertRule"("enabled", "equipmentType");

-- CreateIndex
CREATE INDEX "TelemetryAlertRule_customerId_siteId_idx" ON "TelemetryAlertRule"("customerId", "siteId");

-- CreateIndex
CREATE INDEX "TelemetryAlertEvent_deviceId_status_triggeredAt_idx" ON "TelemetryAlertEvent"("deviceId", "status", "triggeredAt");

-- CreateIndex
CREATE INDEX "TelemetryAlertEvent_eventType_severity_status_idx" ON "TelemetryAlertEvent"("eventType", "severity", "status");

-- CreateIndex
CREATE UNIQUE INDEX "QuoteBundleTemplate_code_key" ON "QuoteBundleTemplate"("code");

-- CreateIndex
CREATE INDEX "QuoteBundleTemplateItem_bundleId_idx" ON "QuoteBundleTemplateItem"("bundleId");

-- CreateIndex
CREATE INDEX "QuoteBundleTemplateItem_productId_idx" ON "QuoteBundleTemplateItem"("productId");

-- CreateIndex
CREATE UNIQUE INDEX "IrrigationKpiMaterializedSnapshot_snapshotKey_key" ON "IrrigationKpiMaterializedSnapshot"("snapshotKey");

-- CreateIndex
CREATE INDEX "WorkOrder_serviceContractId_idx" ON "WorkOrder"("serviceContractId");

-- AddForeignKey
ALTER TABLE "InstalledAssetCalibration"
  ADD CONSTRAINT "InstalledAssetCalibration_installedAssetId_fkey"
  FOREIGN KEY ("installedAssetId") REFERENCES "InstalledAsset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InstalledAssetCalibration"
  ADD CONSTRAINT "InstalledAssetCalibration_performedById_fkey"
  FOREIGN KEY ("performedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOrderCloseReport"
  ADD CONSTRAINT "WorkOrderCloseReport_workOrderId_fkey"
  FOREIGN KEY ("workOrderId") REFERENCES "WorkOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServiceContract"
  ADD CONSTRAINT "ServiceContract_customerId_fkey"
  FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServiceContract"
  ADD CONSTRAINT "ServiceContract_siteId_fkey"
  FOREIGN KEY ("siteId") REFERENCES "CustomerSite"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServiceContractVisit"
  ADD CONSTRAINT "ServiceContractVisit_contractId_fkey"
  FOREIGN KEY ("contractId") REFERENCES "ServiceContract"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServiceContractVisit"
  ADD CONSTRAINT "ServiceContractVisit_workOrderId_fkey"
  FOREIGN KEY ("workOrderId") REFERENCES "WorkOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TelemetryDevice"
  ADD CONSTRAINT "TelemetryDevice_customerId_fkey"
  FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TelemetryDevice"
  ADD CONSTRAINT "TelemetryDevice_siteId_fkey"
  FOREIGN KEY ("siteId") REFERENCES "CustomerSite"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TelemetryDevice"
  ADD CONSTRAINT "TelemetryDevice_installedAssetId_fkey"
  FOREIGN KEY ("installedAssetId") REFERENCES "InstalledAsset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TelemetryDevice"
  ADD CONSTRAINT "TelemetryDevice_parentDeviceId_fkey"
  FOREIGN KEY ("parentDeviceId") REFERENCES "TelemetryDevice"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TelemetrySample"
  ADD CONSTRAINT "TelemetrySample_deviceId_fkey"
  FOREIGN KEY ("deviceId") REFERENCES "TelemetryDevice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TelemetryAlertRule"
  ADD CONSTRAINT "TelemetryAlertRule_customerId_fkey"
  FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TelemetryAlertRule"
  ADD CONSTRAINT "TelemetryAlertRule_siteId_fkey"
  FOREIGN KEY ("siteId") REFERENCES "CustomerSite"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TelemetryAlertEvent"
  ADD CONSTRAINT "TelemetryAlertEvent_deviceId_fkey"
  FOREIGN KEY ("deviceId") REFERENCES "TelemetryDevice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TelemetryAlertEvent"
  ADD CONSTRAINT "TelemetryAlertEvent_ruleId_fkey"
  FOREIGN KEY ("ruleId") REFERENCES "TelemetryAlertRule"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TelemetryAlertEvent"
  ADD CONSTRAINT "TelemetryAlertEvent_triggeredWorkOrderId_fkey"
  FOREIGN KEY ("triggeredWorkOrderId") REFERENCES "WorkOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuoteBundleTemplateItem"
  ADD CONSTRAINT "QuoteBundleTemplateItem_bundleId_fkey"
  FOREIGN KEY ("bundleId") REFERENCES "QuoteBundleTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuoteBundleTemplateItem"
  ADD CONSTRAINT "QuoteBundleTemplateItem_productId_fkey"
  FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOrder"
  ADD CONSTRAINT "WorkOrder_serviceContractId_fkey"
  FOREIGN KEY ("serviceContractId") REFERENCES "ServiceContract"("id") ON DELETE SET NULL ON UPDATE CASCADE;
