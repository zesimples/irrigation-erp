-- CreateEnum
CREATE TYPE "ActivityType" AS ENUM ('TODO', 'CALL', 'EMAIL', 'FOLLOW_UP', 'ON_SITE', 'REVIEW');

-- CreateEnum
CREATE TYPE "ActivityStatus" AS ENUM ('OPEN', 'DONE', 'CANCELLED');

-- CreateEnum
CREATE TYPE "DomainFilterScope" AS ENUM ('USER', 'GLOBAL');

-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "UpgradeRunStatus" AS ENUM ('PENDING', 'SUCCEEDED', 'FAILED', 'SKIPPED');

-- CreateTable
CREATE TABLE "StateTransitionEvent" (
  "id" TEXT NOT NULL,
  "entityType" TEXT NOT NULL,
  "entityId" TEXT NOT NULL,
  "fromState" TEXT NOT NULL,
  "toState" TEXT NOT NULL,
  "triggerAction" TEXT NOT NULL,
  "metadata" JSONB,
  "triggeredById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "StateTransitionEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Activity" (
  "id" TEXT NOT NULL,
  "entityType" TEXT NOT NULL,
  "entityId" TEXT NOT NULL,
  "summary" TEXT NOT NULL,
  "details" TEXT,
  "activityType" "ActivityType" NOT NULL DEFAULT 'TODO',
  "status" "ActivityStatus" NOT NULL DEFAULT 'OPEN',
  "ownerId" TEXT,
  "createdById" TEXT NOT NULL,
  "dueDate" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3),
  "completedById" TEXT,
  "followUpActivityId" TEXT,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "Activity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChatterEntry" (
  "id" TEXT NOT NULL,
  "entityType" TEXT NOT NULL,
  "entityId" TEXT NOT NULL,
  "entryType" TEXT NOT NULL DEFAULT 'NOTE',
  "body" TEXT NOT NULL,
  "attachments" JSONB,
  "metadata" JSONB,
  "authorId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "ChatterEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DomainFilter" (
  "id" TEXT NOT NULL,
  "moduleKey" TEXT NOT NULL,
  "entityType" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "scope" "DomainFilterScope" NOT NULL DEFAULT 'USER',
  "ownerId" TEXT,
  "isDefault" BOOLEAN NOT NULL DEFAULT false,
  "definition" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "DomainFilter_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KpiSnapshot" (
  "id" TEXT NOT NULL,
  "snapshotKey" TEXT NOT NULL,
  "openWorkOrders" INTEGER NOT NULL DEFAULT 0,
  "lowStockAlerts" INTEGER NOT NULL DEFAULT 0,
  "pendingPurchaseOrders" INTEGER NOT NULL DEFAULT 0,
  "openActivities" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "refreshedByJobId" TEXT,

  CONSTRAINT "KpiSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Job" (
  "id" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "status" "JobStatus" NOT NULL DEFAULT 'QUEUED',
  "payload" JSONB NOT NULL,
  "result" JSONB,
  "errorMessage" TEXT,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "maxAttempts" INTEGER NOT NULL DEFAULT 3,
  "availableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "scheduledAt" TIMESTAMP(3),
  "lockedAt" TIMESTAMP(3),
  "lockedBy" TEXT,
  "createdById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "completedAt" TIMESTAMP(3),

  CONSTRAINT "Job_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UpgradeRun" (
  "id" TEXT NOT NULL,
  "version" TEXT NOT NULL,
  "status" "UpgradeRunStatus" NOT NULL DEFAULT 'PENDING',
  "summary" TEXT NOT NULL,
  "migrationNotes" JSONB,
  "preflightReport" JSONB,
  "resultReport" JSONB,
  "errorMessage" TEXT,
  "actorId" TEXT,
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMP(3),

  CONSTRAINT "UpgradeRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StateTransitionEvent_entityType_entityId_createdAt_idx" ON "StateTransitionEvent"("entityType", "entityId", "createdAt");

-- CreateIndex
CREATE INDEX "StateTransitionEvent_triggerAction_createdAt_idx" ON "StateTransitionEvent"("triggerAction", "createdAt");

-- CreateIndex
CREATE INDEX "Activity_entityType_entityId_status_idx" ON "Activity"("entityType", "entityId", "status");

-- CreateIndex
CREATE INDEX "Activity_ownerId_status_dueDate_idx" ON "Activity"("ownerId", "status", "dueDate");

-- CreateIndex
CREATE INDEX "ChatterEntry_entityType_entityId_createdAt_idx" ON "ChatterEntry"("entityType", "entityId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "DomainFilter_moduleKey_entityType_name_ownerId_key" ON "DomainFilter"("moduleKey", "entityType", "name", "ownerId");

-- CreateIndex
CREATE INDEX "DomainFilter_moduleKey_entityType_scope_idx" ON "DomainFilter"("moduleKey", "entityType", "scope");

-- CreateIndex
CREATE UNIQUE INDEX "KpiSnapshot_snapshotKey_key" ON "KpiSnapshot"("snapshotKey");

-- CreateIndex
CREATE INDEX "Job_status_availableAt_idx" ON "Job"("status", "availableAt");

-- CreateIndex
CREATE INDEX "Job_type_status_createdAt_idx" ON "Job"("type", "status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "UpgradeRun_version_key" ON "UpgradeRun"("version");

-- CreateIndex
CREATE INDEX "UpgradeRun_status_startedAt_idx" ON "UpgradeRun"("status", "startedAt");

-- AddForeignKey
ALTER TABLE "StateTransitionEvent"
  ADD CONSTRAINT "StateTransitionEvent_triggeredById_fkey"
  FOREIGN KEY ("triggeredById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Activity"
  ADD CONSTRAINT "Activity_ownerId_fkey"
  FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Activity"
  ADD CONSTRAINT "Activity_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Activity"
  ADD CONSTRAINT "Activity_completedById_fkey"
  FOREIGN KEY ("completedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Activity"
  ADD CONSTRAINT "Activity_followUpActivityId_fkey"
  FOREIGN KEY ("followUpActivityId") REFERENCES "Activity"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChatterEntry"
  ADD CONSTRAINT "ChatterEntry_authorId_fkey"
  FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DomainFilter"
  ADD CONSTRAINT "DomainFilter_ownerId_fkey"
  FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Job"
  ADD CONSTRAINT "Job_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UpgradeRun"
  ADD CONSTRAINT "UpgradeRun_actorId_fkey"
  FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
