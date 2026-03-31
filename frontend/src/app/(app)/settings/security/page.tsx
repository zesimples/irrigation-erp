"use client";

import { FormEvent, useEffect, useState } from "react";
import { ModuleHeader } from "@/components/ui/module-header";
import { useAuth } from "@/components/providers/auth-provider";
import { useI18n } from "@/components/providers/i18n-provider";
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
      <div className="page-grid">
        <ModuleHeader
          title={t("security.title")}
          subtitle={t("security.adminOnlySubtitle")}
        />
        <div className="state-card warning">{t("security.noAccess")}</div>
      </div>
    );
  }

  return (
    <div className="page-grid">
      <ModuleHeader
        title={t("security.title")}
        subtitle={t("security.subtitle")}
      />

      <section className="card">
        <div className="card-header">
          <h2>{t("security.twoFactorStatus")}</h2>
        </div>

        {status ? (
          <ul className="detail-list">
            <li>
              <span>{t("security.enabled")}</span>
              <strong>{status.enabled ? t("app.yes") : t("app.no")}</strong>
            </li>
            <li>
              <span>{t("security.method")}</span>
              <strong>{status.method ?? "-"}</strong>
            </li>
            <li>
              <span>{t("security.backupCodesRemaining")}</span>
              <strong>{status.backupCodesRemaining}</strong>
            </li>
          </ul>
        ) : (
          <div className="state-card">{t("security.loadingStatus")}</div>
        )}

        {!status?.enabled ? (
          <div className="row-actions" style={{ marginTop: "0.75rem" }}>
            <button type="button" className="button primary" disabled={busy} onClick={handleInitEnrollment}>
              {t("security.startEnrollment")}
            </button>
          </div>
        ) : null}
      </section>

      {pendingEnrollment ? (
        <section className="card">
          <div className="card-header">
            <h2>{t("security.enrollmentSetup")}</h2>
          </div>

          <div className="state-card warning">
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
            <pre className="json-box">{parseOtpAuthUri(pendingEnrollment.otpauthUri)}</pre>
          </div>

          <form className="form-grid" onSubmit={handleConfirmEnrollment}>
            <label>
              {t("auth.verificationCode")}
              <input
                value={verificationCode}
                onChange={(event) => setVerificationCode(event.target.value)}
                placeholder={t("security.codePlaceholder", undefined, "123456")}
                required
              />
            </label>
            <button className="button primary" type="submit" disabled={busy}>
              {t("security.confirmEnable")}
            </button>
          </form>
        </section>
      ) : null}

      {status?.enabled ? (
        <section className="card two-col-grid">
          <div>
            <h3>{t("security.regenerateCodes")}</h3>
            <form className="form-grid" onSubmit={handleRegenerateCodes}>
              <label>
                {t("security.currentTotpOrBackup")}
                <input
                  value={regenerateCode}
                  onChange={(event) => setRegenerateCode(event.target.value)}
                  required
                />
              </label>
              <button className="button" type="submit" disabled={busy}>
                {t("security.regenerateCodes")}
              </button>
            </form>
          </div>

          <div>
            <h3>{t("security.disableTwoFactor")}</h3>
            <form className="form-grid" onSubmit={handleDisable}>
              <label>
                {t("security.currentPassword")}
                <input
                  type="password"
                  value={disablePassword}
                  onChange={(event) => setDisablePassword(event.target.value)}
                  required
                />
              </label>
              <label>
                {t("security.currentTotpOrBackup")}
                <input
                  value={disableCode}
                  onChange={(event) => setDisableCode(event.target.value)}
                  required
                />
              </label>
              <button className="button" type="submit" disabled={busy}>
                {t("security.disableTwoFactor")}
              </button>
            </form>
          </div>
        </section>
      ) : null}

      {backupCodes ? (
        <section className="card">
          <h3>{t("security.backupCodesShowOnce")}</h3>
          <p className="muted">{t("security.backupCodesStore")}</p>
          <div className="chip-row">
            {backupCodes.map((code) => (
              <span key={code} className="chip">
                {code}
              </span>
            ))}
          </div>
        </section>
      ) : null}

      {message ? <div className="state-card success">{message}</div> : null}
      {error ? <div className="state-card error">{error}</div> : null}
    </div>
  );
}
