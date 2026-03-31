"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import {
  authConfirmPasswordReset,
  fetchPasswordPolicy,
  ApiError,
} from "@/lib/api-client";
import { useI18n } from "@/components/providers/i18n-provider";
import { PasswordPolicy } from "@/lib/types";

export default function ResetPasswordPage() {
  const { t } = useI18n();
  const [token, setToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [policy, setPolicy] = useState<PasswordPolicy | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tokenFromQuery = params.get("token");
    if (tokenFromQuery) {
      setToken(tokenFromQuery);
    }

    void (async () => {
      try {
        const fetchedPolicy = await fetchPasswordPolicy();
        setPolicy(fetchedPolicy);
      } catch {
        setPolicy(null);
      }
    })();
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccess(null);

    try {
      if (newPassword !== confirmPassword) {
        throw new Error(t("auth.passwordConfirmationMismatch"));
      }

      const response = await authConfirmPasswordReset(token, newPassword);
      setSuccess(response.message);
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : t("auth.resetFailed"));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <h1>{t("auth.resetPassword.title")}</h1>
        <p>{t("auth.resetPassword.subtitle")}</p>

        {policy ? (
          <div className="state-card warning">
            <strong>{t("auth.passwordPolicy")}</strong>
            <ul>
              <li>{t("auth.minLength", { value: policy.minLength })}</li>
              {policy.requireUppercase ? <li>{t("auth.uppercaseRequired")}</li> : null}
              {policy.requireLowercase ? <li>{t("auth.lowercaseRequired")}</li> : null}
              {policy.requireNumber ? <li>{t("auth.numberRequired")}</li> : null}
              {policy.requireSymbol ? <li>{t("auth.symbolRequired")}</li> : null}
            </ul>
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="form-grid">
          <label>
            {t("auth.resetToken")}
            <input
              type="text"
              value={token}
              onChange={(event) => setToken(event.target.value)}
              required
            />
          </label>

          <label>
            {t("auth.newPassword")}
            <input
              type="password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              required
            />
          </label>

          <label>
            {t("auth.confirmNewPassword")}
            <input
              type="password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              required
            />
          </label>

          <button type="submit" className="button primary" disabled={submitting}>
            {submitting ? t("auth.updating") : t("auth.updatePassword")}
          </button>
        </form>

        {success ? <div className="state-card success">{success}</div> : null}
        {error ? <div className="state-card error">{error}</div> : null}

        <p>
          <Link href="/login">{t("app.backToLogin")}</Link>
        </p>
      </div>
    </div>
  );
}
