import { BadRequestException, ConflictException, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { authenticator } from 'otplib';
import * as QRCode from 'qrcode';
import { randomBytes } from 'crypto';
import { AuthUser } from '../common/types/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import { SensitiveDataCryptoService } from '../secrets/sensitive-data-crypto.service';

const BACKUP_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

@Injectable()
export class TwoFactorAuthService {
  private readonly issuerName = 'Irrigation ERP';
  private readonly backupCodeCount = 8;

  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: SensitiveDataCryptoService,
  ) {
    authenticator.options = {
      digits: 6,
      step: 30,
      window: [1, 1],
    };
  }

  assertAdminUser(user: AuthUser): void {
    if (!user.roles.includes('ADMIN')) {
      throw new ForbiddenException('Two-factor management is restricted to admin users');
    }
  }

  async getStatus(user: AuthUser) {
    this.assertAdminUser(user);

    const [secret, activeBackupCodes] = await Promise.all([
      this.prisma.userTwoFactorSecret.findUnique({ where: { userId: user.id } }),
      this.prisma.userTwoFactorBackupCode.count({
        where: {
          userId: user.id,
          consumedAt: null,
        },
      }),
    ]);

    return {
      enabled: Boolean(secret?.confirmedAt),
      method: secret?.confirmedAt ? 'TOTP' : null,
      backupCodesRemaining: activeBackupCodes,
      hasPendingEnrollment: Boolean(secret && !secret.confirmedAt),
      confirmedAt: secret?.confirmedAt?.toISOString() ?? null,
    };
  }

  async initiateEnrollment(user: AuthUser) {
    this.assertAdminUser(user);

    const existing = await this.prisma.userTwoFactorSecret.findUnique({
      where: { userId: user.id },
    });

    if (existing?.confirmedAt) {
      throw new ConflictException('Two-factor is already enabled. Disable first to re-enroll.');
    }

    const secret = authenticator.generateSecret();
    const encrypted = this.crypto.encrypt(secret);

    await this.prisma.userTwoFactorSecret.upsert({
      where: { userId: user.id },
      update: {
        encryptedSecret: encrypted.cipherText,
        secretIv: encrypted.iv,
        secretAuthTag: encrypted.authTag,
        confirmedAt: null,
      },
      create: {
        userId: user.id,
        encryptedSecret: encrypted.cipherText,
        secretIv: encrypted.iv,
        secretAuthTag: encrypted.authTag,
      },
    });

    const otpauthUri = authenticator.keyuri(user.email, this.issuerName, secret);
    const qrCodeDataUrl = await QRCode.toDataURL(otpauthUri, {
      width: 220,
      margin: 1,
      errorCorrectionLevel: 'M',
    });

    return {
      method: 'TOTP',
      otpauthUri,
      qrCodeDataUrl,
      manualEntryKey: secret,
      issuer: this.issuerName,
    };
  }

  async confirmEnrollment(user: AuthUser, code: string) {
    this.assertAdminUser(user);

    const enrollment = await this.prisma.userTwoFactorSecret.findUnique({
      where: { userId: user.id },
    });

    if (!enrollment || enrollment.confirmedAt) {
      throw new BadRequestException('No pending two-factor enrollment found');
    }

    const secret = this.crypto.decrypt({
      cipherText: enrollment.encryptedSecret,
      iv: enrollment.secretIv,
      authTag: enrollment.secretAuthTag,
    });

    if (!this.verifyTotp(secret, code)) {
      throw new UnauthorizedException('Invalid authenticator code');
    }

    const backupCodes = this.generateBackupCodes(this.backupCodeCount);

    await this.prisma.$transaction(async (tx) => {
      await tx.userTwoFactorSecret.update({
        where: { id: enrollment.id },
        data: {
          confirmedAt: new Date(),
        },
      });

      await tx.user.update({
        where: { id: user.id },
        data: {
          twoFactorEnabled: true,
          twoFactorMethod: 'TOTP',
        },
      });

      await tx.userTwoFactorBackupCode.deleteMany({
        where: { userId: user.id },
      });

      await tx.userTwoFactorBackupCode.createMany({
        data: backupCodes.map((backupCode) => ({
          userId: user.id,
          codeHash: this.hashBackupCode(user.id, backupCode),
          codeHint: backupCode.slice(-4),
        })),
      });
    });

    return {
      enabled: true,
      backupCodes,
    };
  }

  async verifyLoginChallengeCode(userId: string, code: string): Promise<'totp' | 'backup'> {
    const activeSecret = await this.prisma.userTwoFactorSecret.findUnique({
      where: { userId },
    });

    if (!activeSecret || !activeSecret.confirmedAt) {
      throw new UnauthorizedException('Two-factor enrollment is not active');
    }

    const secret = this.crypto.decrypt({
      cipherText: activeSecret.encryptedSecret,
      iv: activeSecret.secretIv,
      authTag: activeSecret.secretAuthTag,
    });

    if (this.verifyTotp(secret, code)) {
      return 'totp';
    }

    const normalizedBackup = this.normalizeBackupCode(code);
    if (normalizedBackup.length >= 6) {
      const consumed = await this.consumeBackupCode(userId, normalizedBackup);
      if (consumed) {
        return 'backup';
      }
    }

    throw new UnauthorizedException('Invalid authentication code');
  }

  async regenerateBackupCodes(user: AuthUser, verificationCode: string) {
    this.assertAdminUser(user);

    await this.verifyLoginChallengeCode(user.id, verificationCode);

    const backupCodes = this.generateBackupCodes(this.backupCodeCount);

    await this.prisma.$transaction(async (tx) => {
      await tx.userTwoFactorBackupCode.deleteMany({
        where: { userId: user.id },
      });

      await tx.userTwoFactorBackupCode.createMany({
        data: backupCodes.map((backupCode) => ({
          userId: user.id,
          codeHash: this.hashBackupCode(user.id, backupCode),
          codeHint: backupCode.slice(-4),
        })),
      });
    });

    return {
      backupCodes,
      generatedAt: new Date().toISOString(),
    };
  }

  async disableTwoFactor(user: AuthUser, input: { passwordMatches: boolean; verificationCode: string }) {
    this.assertAdminUser(user);

    if (!input.passwordMatches) {
      throw new UnauthorizedException('Current password is invalid');
    }

    await this.verifyLoginChallengeCode(user.id, input.verificationCode);

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: {
          twoFactorEnabled: false,
          twoFactorMethod: null,
        },
      });

      await tx.userTwoFactorBackupCode.deleteMany({
        where: { userId: user.id },
      });

      await tx.userTwoFactorSecret.deleteMany({
        where: { userId: user.id },
      });
    });

    return {
      enabled: false,
      message: 'Two-factor authentication has been disabled.',
    };
  }

  async consumeBackupCode(userId: string, normalizedCode: string): Promise<boolean> {
    const result = await this.prisma.userTwoFactorBackupCode.updateMany({
      where: {
        userId,
        codeHash: this.hashBackupCode(userId, normalizedCode),
        consumedAt: null,
      },
      data: {
        consumedAt: new Date(),
      },
    });

    return result.count > 0;
  }

  private verifyTotp(secret: string, code: string): boolean {
    return authenticator.verify({
      token: this.normalizeTotpCode(code),
      secret,
    });
  }

  private normalizeTotpCode(code: string): string {
    return code.replace(/\s+/g, '').trim();
  }

  private normalizeBackupCode(code: string): string {
    return code.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  }

  private hashBackupCode(userId: string, code: string): string {
    return this.crypto.hmacLikeHash(`${userId}:${this.normalizeBackupCode(code)}`);
  }

  private generateBackupCodes(count: number): string[] {
    const codes: string[] = [];

    while (codes.length < count) {
      const value = this.generateBackupCodeValue();
      if (!codes.includes(value)) {
        codes.push(value);
      }
    }

    return codes;
  }

  private generateBackupCodeValue(): string {
    const random = randomBytes(10);
    let plain = '';

    for (let index = 0; index < 10; index += 1) {
      plain += BACKUP_CODE_ALPHABET[random[index] % BACKUP_CODE_ALPHABET.length];
    }

    return `${plain.slice(0, 5)}-${plain.slice(5)}`;
  }
}
