"use client";

import { FormEvent, useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { ModuleHeader } from "@/components/ui/module-header";
import { useAuth } from "@/components/providers/auth-provider";
import { useI18n } from "@/components/providers/i18n-provider";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  ApiError,
  confirmTwoFactorEnrollment,
  disableTwoFactor,
  fetchTwoFactorStatus,
  initTwoFactorEnrollment,
  regenerateTwoFactorBackupCodes,
} from "@/lib/api-client";
import {
  TwoFactorBackupCodesResponse,
  TwoFactorEnrollmentConfirmResponse,
  TwoFactorEnrollmentInitResponse,
  TwoFactorStatus,
} from "@/lib/types";

function parseOtpAuthUri(uri: string): string {
  return uri;
}

export default function SecuritySettingsPage() {
  const { user } = useAuth();
  const { t } = useI18n();

  const [status, setStatus] = useState<TwoFactorStatus | null>(null);
  const [pendingEnrollment, setPendingEnrollment] =
    useState<TwoFactorEnrollmentInitResponse | null>(null);
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);
  const [verificationCode, setVerificationCode] = useState("");
  const [regenerateCode, setRegenerateCode] = useState("");
  const [disablePassword, setDisablePassword] = useState("");
  const [disableCode, setDisableCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isAdmin = user?.roles.includes("ADMIN") ?? false;

  const loadStatus = async () => {
    const nextStatus = await fetchTwoFactorStatus();
    setStatus(nextStatus);
  };

  useEffect(() => {
    if (!isAdmin) return;

    void loadStatus();
  }, [isAdmin]);

  const handleInitEnrollment = async () => {
    setBusy(true);
    setError(null);
    setMessage(null);

    try {
      const response = await initTwoFactorEnrollment();
      setPendingEnrollment(response);
      setBackupCodes(null);
      setMessage(
        t(
          "security.message.enrollmentInitialized",
          undefined,
          "Enrollment initialized. Scan the otpauth URI in your authenticator app.",
        ),
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t("security.error.initEnrollment", undefined, "Failed to initialize 2FA enrollment"),
      );
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmEnrollment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);

    try {
      const response: TwoFactorEnrollmentConfirmResponse =
        await confirmTwoFactorEnrollment(verificationCode);
      setBackupCodes(response.backupCodes);
      setPendingEnrollment(null);
      setVerificationCode("");
      await loadStatus();
      setMessage(
        t(
          "security.message.twoFactorEnabled",
          undefined,
          "Two-factor authentication enabled. Store backup codes securely.",
        ),
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t("security.error.confirmEnrollment", undefined, "Failed to confirm 2FA enrollment"),
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRegenerateCodes = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);

    try {
      const response: TwoFactorBackupCodesResponse =
        await regenerateTwoFactorBackupCodes(regenerateCode);
      setBackupCodes(response.backupCodes);
      setRegenerateCode("");
      await loadStatus();
      setMessage(
        t(
          "security.message.backupCodesRegenerated",
          undefined,
          "Backup codes regenerated. Previous codes are no longer valid.",
        ),
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t("security.error.regenerateCodes", undefined, "Failed to regenerate backup codes"),
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDisable = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);

    try {
      const response = await disableTwoFactor(disablePassword, disableCode);
      setDisableCode("");
      setDisablePassword("");
      setPendingEnrollment(null);
      setBackupCodes(null);
      await loadStatus();
      setMessage(response.message);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError(t("security.error.disable2fa", undefined, "Failed to disable 2FA"));
      }
    } finally {
      setBusy(false);
    }
  };

  if (!isAdmin) {
    return (
      <div className="space-y-6">
        <ModuleHeader
          title={t("security.title")}
          subtitle={t("security.adminOnlySubtitle")}
        />
        <Card className="border-amber-200 bg-amber-50">
          <CardContent className="p-4 text-amber-800">
            {t("security.noAccess")}
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <ModuleHeader
        title={t("security.title")}
        subtitle={t("security.subtitle")}
      />

      <Card>
        <CardHeader>
          <CardTitle>{t("security.twoFactorStatus")}</CardTitle>
        </CardHeader>
        <CardContent className="p-6">
          {status ? (
            <ul className="space-y-2">
              <li className="flex items-center justify-between">
                <span>{t("security.enabled")}</span>
                <strong>{status.enabled ? t("app.yes") : t("app.no")}</strong>
              </li>
              <li className="flex items-center justify-between">
                <span>{t("security.method")}</span>
                <strong>{status.method ?? "-"}</strong>
              </li>
              <li className="flex items-center justify-between">
                <span>{t("security.backupCodesRemaining")}</span>
                <strong>{status.backupCodesRemaining}</strong>
              </li>
            </ul>
          ) : (
            <Card className="border-dashed">
              <CardContent className="p-4 text-muted-foreground">
                {t("security.loadingStatus")}
              </CardContent>
            </Card>
          )}

          {!status?.enabled ? (
            <div className="flex items-center gap-2 mt-3">
              <Button disabled={busy} onClick={handleInitEnrollment}>
                <ShieldCheck className="mr-2 h-4 w-4" />
                {t("security.startEnrollment")}
              </Button>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {pendingEnrollment ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("security.enrollmentSetup")}</CardTitle>
          </CardHeader>
          <CardContent className="p-6">
            <Card className="border-amber-200 bg-amber-50">
              <CardContent className="p-4 text-amber-800">
                <p>{t("security.scanQr")}</p>
                <p>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={pendingEnrollment.qrCodeDataUrl}
                    alt={t("security.qrAlt", undefined, "TOTP enrollment QR code")}
                    width={220}
                    height={220}
                    style={{ borderRadius: 8, border: "1px solid var(--border)", background: "white" }}
                  />
                </p>
                <p>{t("security.manualKey")}</p>
                <p>
                  <strong>{pendingEnrollment.manualEntryKey}</strong>
                </p>
                <pre className="mt-3 rounded-lg bg-slate-900 text-slate-200 p-3 max-h-44 overflow-auto text-xs font-mono">{parseOtpAuthUri(pendingEnrollment.otpauthUri)}</pre>
              </CardContent>
            </Card>

            <form className="space-y-4 mt-4" onSubmit={handleConfirmEnrollment}>
              <label className="space-y-1">
                <span className="text-sm font-medium">{t("auth.verificationCode")}</span>
                <Input
                  value={verificationCode}
                  onChange={(event) => setVerificationCode(event.target.value)}
                  placeholder={t("security.codePlaceholder", undefined, "123456")}
                  required
                />
              </label>
              <Button type="submit" disabled={busy}>
                {t("security.confirmEnable")}
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {status?.enabled ? (
        <Card>
          <CardContent className="p-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <h3 className="text-lg font-semibold mb-3">{t("security.regenerateCodes")}</h3>
                <form className="space-y-4" onSubmit={handleRegenerateCodes}>
                  <label className="space-y-1">
                    <span className="text-sm font-medium">{t("security.currentTotpOrBackup")}</span>
                    <Input
                      value={regenerateCode}
                      onChange={(event) => setRegenerateCode(event.target.value)}
                      required
                    />
                  </label>
                  <Button variant="outline" type="submit" disabled={busy}>
                    {t("security.regenerateCodes")}
                  </Button>
                </form>
              </div>

              <div>
                <h3 className="text-lg font-semibold mb-3">{t("security.disableTwoFactor")}</h3>
                <form className="space-y-4" onSubmit={handleDisable}>
                  <label className="space-y-1">
                    <span className="text-sm font-medium">{t("security.currentPassword")}</span>
                    <Input
                      type="password"
                      value={disablePassword}
                      onChange={(event) => setDisablePassword(event.target.value)}
                      required
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-sm font-medium">{t("security.currentTotpOrBackup")}</span>
                    <Input
                      value={disableCode}
                      onChange={(event) => setDisableCode(event.target.value)}
                      required
                    />
                  </label>
                  <Button variant="outline" type="submit" disabled={busy}>
                    {t("security.disableTwoFactor")}
                  </Button>
                </form>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {backupCodes ? (
        <Card>
          <CardContent className="p-6">
            <h3 className="text-lg font-semibold">{t("security.backupCodesShowOnce")}</h3>
            <p className="text-muted-foreground text-sm">{t("security.backupCodesStore")}</p>
            <div className="chip-row mt-3">
              {backupCodes.map((code) => (
                <span key={code} className="chip">
                  {code}
                </span>
              ))}
            </div>
          </CardContent>
        </Card>
      ) : null}

      {message ? (
        <Card className="border-green-200 bg-green-50">
          <CardContent className="p-4 text-green-800">{message}</CardContent>
        </Card>
      ) : null}
      {error ? (
        <Card className="border-destructive/50 bg-destructive/5">
          <CardContent className="p-4 text-destructive">{error}</CardContent>
        </Card>
      ) : null}
    </div>
  );
}
