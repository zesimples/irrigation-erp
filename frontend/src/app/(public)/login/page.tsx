"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/providers/auth-provider";
import { useI18n } from "@/components/providers/i18n-provider";
import { DEFAULT_DEMO_CREDENTIALS } from "@/lib/config";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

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
    <div className="min-h-screen grid place-items-center p-4 bg-gradient-to-br from-purple-50 via-slate-50 to-slate-200">
      <Card className="w-full max-w-[680px]">
        <CardContent className="p-8 space-y-6">
          <h1 className="text-2xl font-bold">{t("auth.login.title")}</h1>
          <p className="text-muted-foreground">{t("auth.login.subtitle")}</p>

          <form onSubmit={handlePrimarySubmit} className="space-y-4">
            {!pendingTwoFactor ? (
              <>
                <div className="space-y-2">
                  <Label>{t("auth.email")}</Label>
                  <Input
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label>{t("auth.password")}</Label>
                  <Input
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                  />
                </div>
              </>
            ) : (
              <>
                <Card className="border-amber-200 bg-amber-50">
                  <CardContent className="p-4 text-amber-800">
                    {t("auth.twoFactorRequired", { method: pendingTwoFactor.method })}
                  </CardContent>
                </Card>
                <div className="space-y-2">
                  <Label>{t("auth.verificationCode")}</Label>
                  <Input
                    type="text"
                    value={twoFactorCode}
                    onChange={(event) => setTwoFactorCode(event.target.value)}
                    placeholder={t("auth.codePlaceholder", undefined, "123456 or ABCDE-12345")}
                    required
                  />
                </div>
              </>
            )}

            <Button type="submit" className="w-full" disabled={submitting || loading}>
              {submitting
                ? pendingTwoFactor
                  ? t("auth.verifying")
                  : t("auth.signingIn")
                : pendingTwoFactor
                  ? t("auth.verifyCode")
                  : t("auth.signIn")}
            </Button>
          </form>

          {error ? (
            <Card className="border-destructive bg-destructive/10">
              <CardContent className="p-4 text-destructive">
                {error}
              </CardContent>
            </Card>
          ) : null}

          <p className="text-muted-foreground">
            <Link href="/forgot-password">{t("auth.forgotPassword")}</Link>
          </p>

          {!pendingTwoFactor ? (
            <div className="space-y-3">
              <strong>{t("auth.seededUsers")}</strong>
              <div className="flex flex-wrap gap-2">
                {seededUsers.map((seededEmail) => (
                  <button
                    type="button"
                    key={seededEmail}
                    className="inline-flex items-center rounded-full border border-purple-300 px-3 py-1 text-sm bg-purple-50 cursor-pointer hover:bg-purple-100 transition-colors"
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
        </CardContent>
      </Card>
    </div>
  );
}
