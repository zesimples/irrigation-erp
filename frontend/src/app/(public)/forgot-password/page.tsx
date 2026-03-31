"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { authRequestPasswordReset, ApiError } from "@/lib/api-client";
import { useI18n } from "@/components/providers/i18n-provider";
import { AUTH_EXPOSE_RESET_TOKEN } from "@/lib/config";

export default function ForgotPasswordPage() {
  const { t } = useI18n();
  const [email, setEmail] = useState("admin@irri-erp.local");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [resetToken, setResetToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setMessage(null);
    setResetToken(null);

    try {
      const response = await authRequestPasswordReset(email);
      setMessage(response.message);
      setResetToken(response.resetToken ?? null);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError(t("auth.failedPasswordResetRequest"));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <h1>{t("auth.forgotPassword.title")}</h1>
        <p>{t("auth.forgotPassword.subtitle")}</p>

        <form onSubmit={handleSubmit} className="form-grid">
          <label>
            {t("auth.accountEmail")}
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </label>

          <button type="submit" className="button primary" disabled={submitting}>
            {submitting ? t("auth.requesting") : t("auth.requestPasswordReset")}
          </button>
        </form>

        {message ? <div className="state-card success">{message}</div> : null}
        {error ? <div className="state-card error">{error}</div> : null}

        {AUTH_EXPOSE_RESET_TOKEN && resetToken ? (
          <div className="state-card warning">
            <p>
              <strong>{t("auth.devToken")}</strong> {resetToken}
            </p>
            <p>
              {t("auth.continueAt")} {" "}
              <Link href={`/reset-password?token=${encodeURIComponent(resetToken)}`}>
                /reset-password
              </Link>
            </p>
          </div>
        ) : null}

        <p>
          <Link href="/login">{t("app.backToLogin")}</Link>
        </p>
      </div>
    </div>
  );
}
