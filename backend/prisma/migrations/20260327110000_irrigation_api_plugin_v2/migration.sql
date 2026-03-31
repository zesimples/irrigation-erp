-- CreateEnum
CREATE TYPE "EquipmentSyncJobKind" AS ENUM ('DEVICES', 'TELEMETRY', 'METADATA', 'FULL');

-- CreateEnum
CREATE TYPE "EquipmentSyncRunStatus" AS ENUM ('RUNNING', 'RETRYING', 'SUCCEEDED', 'FAILED', 'PARTIAL');

-- CreateEnum
CREATE TYPE "EquipmentSyncTriggerType" AS ENUM ('SCHEDULED', 'ON_DEMAND');

-- AlterTable
ALTER TABLE "TelemetrySample"
  ADD COLUMN "sampleKey" TEXT,
  ADD COLUMN "sourceDedupeKey" TEXT,
  ADD COLUMN "sourceRunId" TEXT;

-- CreateTable
CREATE TABLE "EquipmentSyncRun" (
  "id" TEXT NOT NULL,
  "providerKey" TEXT NOT NULL,
  "jobKind" "EquipmentSyncJobKind" NOT NULL,
  "triggerType" "EquipmentSyncTriggerType" NOT NULL,
  "status" "EquipmentSyncRunStatus" NOT NULL DEFAULT 'RUNNING',
  "requestedById" TEXT,
  "attempt" INTEGER NOT NULL DEFAULT 1,
  "maxAttempts" INTEGER NOT NULL DEFAULT 3,
  "retryBackoffMs" INTEGER NOT NULL DEFAULT 30000,
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "finishedAt" TIMESTAMP(3),
  "nextRetryAt" TIMESTAMP(3),
  "stats" JSONB,
  "errorTrace" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "EquipmentSyncRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EquipmentSyncCheckpoint" (
  "id" TEXT NOT NULL,
  "providerKey" TEXT NOT NULL,
  "streamKind" TEXT NOT NULL,
  "cursor" TEXT,
  "lastSyncedAt" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "EquipmentSyncCheckpoint_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EquipmentDataQuarantine" (
  "id" TEXT NOT NULL,
  "runId" TEXT,
  "providerKey" TEXT NOT NULL,
  "streamKind" TEXT NOT NULL,
  "dedupeKey" TEXT,
  "reasonCode" TEXT NOT NULL,
  "reasonMessage" TEXT NOT NULL,
  "rawPayload" JSONB NOT NULL,
  "observedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "resolvedAt" TIMESTAMP(3),
  "resolutionNotes" TEXT,
  "resolvedById" TEXT,

  CONSTRAINT "EquipmentDataQuarantine_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TelemetrySample_sampleKey_key" ON "TelemetrySample"("sampleKey");

-- CreateIndex
CREATE INDEX "TelemetrySample_sourceRunId_idx" ON "TelemetrySample"("sourceRunId");

-- CreateIndex
CREATE INDEX "EquipmentSyncRun_providerKey_status_startedAt_idx" ON "EquipmentSyncRun"("providerKey", "status", "startedAt");

-- CreateIndex
CREATE INDEX "EquipmentSyncRun_jobKind_triggerType_createdAt_idx" ON "EquipmentSyncRun"("jobKind", "triggerType", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "EquipmentSyncCheckpoint_providerKey_streamKind_key" ON "EquipmentSyncCheckpoint"("providerKey", "streamKind");

-- CreateIndex
CREATE INDEX "EquipmentSyncCheckpoint_providerKey_updatedAt_idx" ON "EquipmentSyncCheckpoint"("providerKey", "updatedAt");

-- CreateIndex
CREATE INDEX "EquipmentDataQuarantine_providerKey_streamKind_createdAt_idx" ON "EquipmentDataQuarantine"("providerKey", "streamKind", "createdAt");

-- CreateIndex
CREATE INDEX "EquipmentDataQuarantine_reasonCode_resolvedAt_idx" ON "EquipmentDataQuarantine"("reasonCode", "resolvedAt");

-- CreateIndex
CREATE INDEX "EquipmentDataQuarantine_runId_idx" ON "EquipmentDataQuarantine"("runId");

-- AddForeignKey
ALTER TABLE "TelemetrySample"
  ADD CONSTRAINT "TelemetrySample_sourceRunId_fkey"
  FOREIGN KEY ("sourceRunId") REFERENCES "EquipmentSyncRun"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EquipmentSyncRun"
  ADD CONSTRAINT "EquipmentSyncRun_requestedById_fkey"
  FOREIGN KEY ("requestedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EquipmentDataQuarantine"
  ADD CONSTRAINT "EquipmentDataQuarantine_runId_fkey"
  FOREIGN KEY ("runId") REFERENCES "EquipmentSyncRun"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EquipmentDataQuarantine"
  ADD CONSTRAINT "EquipmentDataQuarantine_resolvedById_fkey"
  FOREIGN KEY ("resolvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
