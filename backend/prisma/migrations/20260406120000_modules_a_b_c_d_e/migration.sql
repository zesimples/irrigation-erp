-- ============================================================
-- Migration: modules_a_b_c_d_e
-- Adds Modules A (SIM Lifecycle), B (Billing Engine),
-- C (Interventions & Versioned Quoting), D (Inventory Enrichment),
-- E (Software Licensing).
-- All changes are ADDITIVE — no existing columns are dropped or renamed.
-- ============================================================

-- ─── Module D — Inventory Cross-Reference Enrichment ─────────────────────────
-- Add OEM enrichment columns to Product (M5 surface)

ALTER TABLE "Product"
  ADD COLUMN "manufacturer" TEXT,
  ADD COLUMN "oemModel"     TEXT,
  ADD COLUMN "leadTimeDays" INTEGER;

-- ─── Module A — SIM Card Lifecycle ────────────────────────────────────────────

-- New enum
CREATE TYPE "SimCardStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'RETIRED');

-- New table: SimCard
CREATE TABLE "SimCard" (
  "iccid"    TEXT NOT NULL,
  "carrier"  TEXT,
  "dataPlan" TEXT,
  "status"   "SimCardStatus" NOT NULL DEFAULT 'ACTIVE',

  CONSTRAINT "SimCard_pkey" PRIMARY KEY ("iccid")
);

-- Extend InstalledAsset with SIM and installation tracking columns
ALTER TABLE "InstalledAsset"
  ADD COLUMN "simIccid"         TEXT UNIQUE,
  ADD COLUMN "installationDate" TIMESTAMP(3),
  ADD COLUMN "warrantyMonths"   INTEGER NOT NULL DEFAULT 12;

-- FK: InstalledAsset.simIccid → SimCard.iccid
ALTER TABLE "InstalledAsset"
  ADD CONSTRAINT "InstalledAsset_simIccid_fkey"
  FOREIGN KEY ("simIccid") REFERENCES "SimCard"("iccid")
  ON DELETE SET NULL ON UPDATE CASCADE;

-- New table: SimSwapHistory (append-only audit log for SIM reassignments)
CREATE TABLE "SimSwapHistory" (
  "id"               TEXT NOT NULL,
  "installedAssetId" TEXT NOT NULL,
  "oldIccid"         TEXT,
  "newIccid"         TEXT,
  "swappedAt"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "swappedById"      TEXT,

  CONSTRAINT "SimSwapHistory_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "SimSwapHistory"
  ADD CONSTRAINT "SimSwapHistory_installedAssetId_fkey"
  FOREIGN KEY ("installedAssetId") REFERENCES "InstalledAsset"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SimSwapHistory"
  ADD CONSTRAINT "SimSwapHistory_swappedById_fkey"
  FOREIGN KEY ("swappedById") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "SimSwapHistory_installedAssetId_swappedAt_idx"
  ON "SimSwapHistory"("installedAssetId", "swappedAt");

-- ─── Module B — Deferred Billing Engine ───────────────────────────────────────

CREATE TYPE "BillingRecurrence"     AS ENUM ('ANNUAL');
CREATE TYPE "BillingScheduleStatus" AS ENUM ('ACTIVE', 'PAUSED', 'CANCELLED');
CREATE TYPE "InvoiceLineStatus"     AS ENUM ('PENDING', 'BILLED', 'WAIVED', 'SKIPPED');

-- Service fee catalogue (separate from M5 inventory — these are service fees)
CREATE TABLE "ServiceFeeCatalogue" (
  "id"        TEXT NOT NULL,
  "code"      TEXT NOT NULL,
  "name"      TEXT NOT NULL,
  "unitPrice" DECIMAL(14,2) NOT NULL,
  "currency"  TEXT NOT NULL DEFAULT 'EUR',
  "active"    BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "ServiceFeeCatalogue_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ServiceFeeCatalogue_code_key" ON "ServiceFeeCatalogue"("code");

-- Billing schedule (1:1 with InstalledAsset)
CREATE TABLE "BillingSchedule" (
  "id"               TEXT NOT NULL,
  "installedAssetId" TEXT NOT NULL,
  "nextDueDate"      TIMESTAMP(3) NOT NULL,
  "recurrence"       "BillingRecurrence" NOT NULL DEFAULT 'ANNUAL',
  "status"           "BillingScheduleStatus" NOT NULL DEFAULT 'ACTIVE',
  "createdAt"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "pausedAt"         TIMESTAMP(3),
  "cancelledAt"      TIMESTAMP(3),
  "cancelReason"     TEXT,

  CONSTRAINT "BillingSchedule_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "BillingSchedule_installedAssetId_key"
  ON "BillingSchedule"("installedAssetId");

CREATE INDEX "BillingSchedule_status_nextDueDate_idx"
  ON "BillingSchedule"("status", "nextDueDate");

ALTER TABLE "BillingSchedule"
  ADD CONSTRAINT "BillingSchedule_installedAssetId_fkey"
  FOREIGN KEY ("installedAssetId") REFERENCES "InstalledAsset"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

-- Line items in a billing schedule (which fees to charge)
CREATE TABLE "BillingScheduleItem" (
  "id"             TEXT NOT NULL,
  "scheduleId"     TEXT NOT NULL,
  "feeCatalogueId" TEXT NOT NULL,
  "quantity"       INTEGER NOT NULL DEFAULT 1,

  CONSTRAINT "BillingScheduleItem_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "BillingScheduleItem_scheduleId_idx"
  ON "BillingScheduleItem"("scheduleId");

ALTER TABLE "BillingScheduleItem"
  ADD CONSTRAINT "BillingScheduleItem_scheduleId_fkey"
  FOREIGN KEY ("scheduleId") REFERENCES "BillingSchedule"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "BillingScheduleItem"
  ADD CONSTRAINT "BillingScheduleItem_feeCatalogueId_fkey"
  FOREIGN KEY ("feeCatalogueId") REFERENCES "ServiceFeeCatalogue"("id")
  ON UPDATE CASCADE;

-- Annual fee invoice lines (generated on each anniversary)
CREATE TABLE "AnnualFeeInvoiceLine" (
  "id"             TEXT NOT NULL,
  "scheduleId"     TEXT NOT NULL,
  "feeCatalogueId" TEXT NOT NULL,
  "dueDate"        TIMESTAMP(3) NOT NULL,
  "unitPrice"      DECIMAL(14,2) NOT NULL,
  "status"         "InvoiceLineStatus" NOT NULL DEFAULT 'PENDING',
  "skippedReason"  TEXT,
  "generatedAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "billedAt"       TIMESTAMP(3),

  CONSTRAINT "AnnualFeeInvoiceLine_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AnnualFeeInvoiceLine_scheduleId_dueDate_idx"
  ON "AnnualFeeInvoiceLine"("scheduleId", "dueDate");

CREATE INDEX "AnnualFeeInvoiceLine_status_dueDate_idx"
  ON "AnnualFeeInvoiceLine"("status", "dueDate");

ALTER TABLE "AnnualFeeInvoiceLine"
  ADD CONSTRAINT "AnnualFeeInvoiceLine_scheduleId_fkey"
  FOREIGN KEY ("scheduleId") REFERENCES "BillingSchedule"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AnnualFeeInvoiceLine"
  ADD CONSTRAINT "AnnualFeeInvoiceLine_feeCatalogueId_fkey"
  FOREIGN KEY ("feeCatalogueId") REFERENCES "ServiceFeeCatalogue"("id")
  ON UPDATE CASCADE;

-- ─── Module C — Intervention Tracking & Versioned Quoting ────────────────────

CREATE TYPE "InterventionType" AS ENUM ('PREVENTIVE', 'CORRECTIVE', 'ACCIDENT');
CREATE TYPE "ProposalStatus"   AS ENUM ('DRAFT', 'SENT', 'ACCEPTED', 'REJECTED');

CREATE TABLE "Intervention" (
  "id"                TEXT NOT NULL,
  "installedAssetId"  TEXT NOT NULL,
  "workOrderId"       TEXT,
  "type"              "InterventionType" NOT NULL,
  "description"       TEXT NOT NULL,
  "damageDescription" TEXT,
  "attachments"       JSONB,
  "technicianId"      TEXT,
  "createdAt"         TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "Intervention_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Intervention_installedAssetId_createdAt_idx"
  ON "Intervention"("installedAssetId", "createdAt");

CREATE INDEX "Intervention_workOrderId_idx"
  ON "Intervention"("workOrderId");

ALTER TABLE "Intervention"
  ADD CONSTRAINT "Intervention_installedAssetId_fkey"
  FOREIGN KEY ("installedAssetId") REFERENCES "InstalledAsset"("id")
  ON UPDATE CASCADE;

ALTER TABLE "Intervention"
  ADD CONSTRAINT "Intervention_workOrderId_fkey"
  FOREIGN KEY ("workOrderId") REFERENCES "WorkOrder"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Intervention"
  ADD CONSTRAINT "Intervention_technicianId_fkey"
  FOREIGN KEY ("technicianId") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

-- Versioned proposals (PRP-YYYY-XXXX numbering)
CREATE TABLE "Proposal" (
  "id"             TEXT NOT NULL,
  "proposalNumber" TEXT NOT NULL,
  "version"        INTEGER NOT NULL DEFAULT 1,
  "interventionId" TEXT,
  "customerId"     TEXT NOT NULL,
  "status"         "ProposalStatus" NOT NULL DEFAULT 'DRAFT',
  "currency"       TEXT NOT NULL DEFAULT 'EUR',
  "notes"          TEXT,
  "totalNet"       DECIMAL(14,2) NOT NULL,
  "totalGross"     DECIMAL(14,2) NOT NULL,
  "createdById"    TEXT NOT NULL,
  "archivedAt"     TIMESTAMP(3),
  "createdAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"      TIMESTAMP(3) NOT NULL,

  CONSTRAINT "Proposal_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Proposal_proposalNumber_version_key"
  ON "Proposal"("proposalNumber", "version");

CREATE INDEX "Proposal_customerId_status_createdAt_idx"
  ON "Proposal"("customerId", "status", "createdAt");

CREATE INDEX "Proposal_interventionId_idx"
  ON "Proposal"("interventionId");

ALTER TABLE "Proposal"
  ADD CONSTRAINT "Proposal_interventionId_fkey"
  FOREIGN KEY ("interventionId") REFERENCES "Intervention"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Proposal"
  ADD CONSTRAINT "Proposal_customerId_fkey"
  FOREIGN KEY ("customerId") REFERENCES "Customer"("id")
  ON UPDATE CASCADE;

ALTER TABLE "Proposal"
  ADD CONSTRAINT "Proposal_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "User"("id")
  ON UPDATE CASCADE;

-- Proposal line items
CREATE TABLE "ProposalLineItem" (
  "id"                  TEXT NOT NULL,
  "proposalId"          TEXT NOT NULL,
  "productId"           TEXT,
  "descriptionSnapshot" TEXT NOT NULL,
  "quantity"            INTEGER NOT NULL,
  "unitPrice"           DECIMAL(14,2) NOT NULL,
  "isPriceOverridden"   BOOLEAN NOT NULL DEFAULT false,
  "taxRate"             DECIMAL(5,2) NOT NULL,
  "discountPct"         DECIMAL(5,2) NOT NULL DEFAULT 0,
  "lineTotal"           DECIMAL(14,2) NOT NULL,

  CONSTRAINT "ProposalLineItem_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ProposalLineItem_proposalId_idx"
  ON "ProposalLineItem"("proposalId");

ALTER TABLE "ProposalLineItem"
  ADD CONSTRAINT "ProposalLineItem_proposalId_fkey"
  FOREIGN KEY ("proposalId") REFERENCES "Proposal"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ProposalLineItem"
  ADD CONSTRAINT "ProposalLineItem_productId_fkey"
  FOREIGN KEY ("productId") REFERENCES "Product"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

-- ─── Module E — Software Licensing Enforcement ───────────────────────────────

CREATE TYPE "LicenseStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'REVOKED');

CREATE TABLE "AppLicense" (
  "id"               TEXT NOT NULL,
  "customerId"       TEXT NOT NULL,
  "installedAssetId" TEXT NOT NULL,
  "status"           "LicenseStatus" NOT NULL DEFAULT 'ACTIVE',
  "activatedAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"        TIMESTAMP(3) NOT NULL,

  CONSTRAINT "AppLicense_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AppLicense_installedAssetId_key"
  ON "AppLicense"("installedAssetId");

CREATE INDEX "AppLicense_customerId_status_idx"
  ON "AppLicense"("customerId", "status");

ALTER TABLE "AppLicense"
  ADD CONSTRAINT "AppLicense_customerId_fkey"
  FOREIGN KEY ("customerId") REFERENCES "Customer"("id")
  ON UPDATE CASCADE;

ALTER TABLE "AppLicense"
  ADD CONSTRAINT "AppLicense_installedAssetId_fkey"
  FOREIGN KEY ("installedAssetId") REFERENCES "InstalledAsset"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "LicenseTransitionLog" (
  "id"          TEXT NOT NULL,
  "licenseId"   TEXT NOT NULL,
  "oldStatus"   "LicenseStatus" NOT NULL,
  "newStatus"   "LicenseStatus" NOT NULL,
  "reason"      TEXT NOT NULL,
  "triggeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "LicenseTransitionLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "LicenseTransitionLog_licenseId_triggeredAt_idx"
  ON "LicenseTransitionLog"("licenseId", "triggeredAt");

ALTER TABLE "LicenseTransitionLog"
  ADD CONSTRAINT "LicenseTransitionLog_licenseId_fkey"
  FOREIGN KEY ("licenseId") REFERENCES "AppLicense"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
