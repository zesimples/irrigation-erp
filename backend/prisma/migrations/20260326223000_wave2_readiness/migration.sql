-- CreateTable
CREATE TABLE "UserTwoFactorSecret" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "encryptedSecret" TEXT NOT NULL,
  "secretIv" TEXT NOT NULL,
  "secretAuthTag" TEXT NOT NULL,
  "confirmedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "UserTwoFactorSecret_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserTwoFactorBackupCode" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "codeHash" TEXT NOT NULL,
  "codeHint" TEXT NOT NULL,
  "consumedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "UserTwoFactorBackupCode_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "UserTwoFactorSecret_userId_key" ON "UserTwoFactorSecret"("userId");

-- CreateIndex
CREATE INDEX "UserTwoFactorSecret_confirmedAt_idx" ON "UserTwoFactorSecret"("confirmedAt");

-- CreateIndex
CREATE UNIQUE INDEX "UserTwoFactorBackupCode_userId_codeHash_key" ON "UserTwoFactorBackupCode"("userId", "codeHash");

-- CreateIndex
CREATE INDEX "UserTwoFactorBackupCode_userId_consumedAt_idx" ON "UserTwoFactorBackupCode"("userId", "consumedAt");

-- AddForeignKey
ALTER TABLE "UserTwoFactorSecret"
  ADD CONSTRAINT "UserTwoFactorSecret_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserTwoFactorBackupCode"
  ADD CONSTRAINT "UserTwoFactorBackupCode_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
