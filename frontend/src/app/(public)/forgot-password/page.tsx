"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { authRequestPasswordReset, ApiError } from "@/lib/api-client";
import { useI18n } from "@/components/providers/i18n-provider";
import { AUTH_EXPOSE_RESET_TOKEN } from "@/lib/config";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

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
    <div className="min-h-screen grid place-items-center p-4 bg-gradient-to-br from-purple-50 via-slate-50 to-slate-200">
      <Card className="w-full max-w-[680px]">
        <CardContent className="p-8 space-y-6">
          <h1 className="text-2xl font-bold">{t("auth.forgotPassword.title")}</h1>
          <p className="text-muted-foreground">{t("auth.forgotPassword.subtitle")}</p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label>{t("auth.accountEmail")}</Label>
              <Input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </div>

            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? t("auth.requesting") : t("auth.requestPasswordReset")}
            </Button>
          </form>

          {message ? (
            <Card className="border-green-200 bg-green-50">
              <CardContent className="p-4 text-green-800">{message}</CardContent>
            </Card>
          ) : null}

          {error ? (
            <Card className="border-destructive bg-destructive/10">
              <CardContent className="p-4 text-destructive">{error}</CardContent>
            </Card>
          ) : null}

          {AUTH_EXPOSE_RESET_TOKEN && resetToken ? (
            <Card className="border-amber-200 bg-amber-50">
              <CardContent className="p-4 text-amber-800">
                <p>
                  <strong>{t("auth.devToken")}</strong> {resetToken}
                </p>
                <p>
                  {t("auth.continueAt")}{" "}
                  <Link href={`/reset-password?token=${encodeURIComponent(resetToken)}`}>
                    /reset-password
                  </Link>
                </p>
              </CardContent>
            </Card>
          ) : null}

          <p className="text-muted-foreground">
            <Link href="/login">{t("app.backToLogin")}</Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
