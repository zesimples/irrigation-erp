"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/providers/auth-provider";
import { useI18n } from "@/components/providers/i18n-provider";
import { DEFAULT_DEMO_CREDENTIALS } from "@/lib/config";

const seededUsers = [
  "admin@irri-erp.local",
  "sales@irri-erp.local",
  "inventory@irri-erp.local",
  "field@irri-erp.local",
  "tech.ana@irri-erp.local",
  "purchasing@irri-erp.local",
];

export default function LoginPage() {
  const router = useRouter();
  const {
    user,
    login,
    verifyTwoFactor,
    pendingTwoFactor,
    loading,
    error,
    clearError,
  } = useAuth();
  const { t } = useI18n();

  const [email, setEmail] = useState(DEFAULT_DEMO_CREDENTIALS.email);
  const [password, setPassword] = useState(DEFAULT_DEMO_CREDENTIALS.password);
  const [twoFactorCode, setTwoFactorCode] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user) {
      router.replace("/dashboard");
    }
  }, [router, user]);

  const handlePrimarySubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    clearError();
    setSubmitting(true);

    try {
      if (pendingTwoFactor) {
        await verifyTwoFactor(twoFactorCode);
        return;
      }

      await login(email, password);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <h1>{t("auth.login.title")}</h1>
        <p>{t("auth.login.subtitle")}</p>

        <form onSubmit={handlePrimarySubmit} className="form-grid">
          {!pendingTwoFactor ? (
            <>
              <label>
                {t("auth.email")}
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                />
              </label>

              <label>
                {t("auth.password")}
                <input
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                />
              </label>
            </>
          ) : (
            <>
              <div className="state-card warning">
                {t("auth.twoFactorRequired", { method: pendingTwoFactor.method })}
              </div>
              <label>
                {t("auth.verificationCode")}
                <input
                  type="text"
                  value={twoFactorCode}
                  onChange={(event) => setTwoFactorCode(event.target.value)}
                  placeholder={t("auth.codePlaceholder", undefined, "123456 or ABCDE-12345")}
                  required
                />
              </label>
            </>
          )}

          <button type="submit" className="button primary" disabled={submitting || loading}>
            {submitting
              ? pendingTwoFactor
                ? t("auth.verifying")
                : t("auth.signingIn")
              : pendingTwoFactor
                ? t("auth.verifyCode")
                : t("auth.signIn")}
          </button>
        </form>

        {error ? <div className="state-card error">{error}</div> : null}

        <p>
          <Link href="/forgot-password">{t("auth.forgotPassword")}</Link>
        </p>

        {!pendingTwoFactor ? (
          <div className="seeded-users">
            <strong>{t("auth.seededUsers")}</strong>
            <div className="chip-row">
              {seededUsers.map((seededEmail) => (
                <button
                  type="button"
                  key={seededEmail}
                  className="chip"
                  onClick={() => {
                    setEmail(seededEmail);
                    setPassword("ChangeMe123!");
                  }}
                >
                  {seededEmail}
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
