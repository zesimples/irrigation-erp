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
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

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
    <div className="min-h-screen grid place-items-center p-4 bg-gradient-to-br from-purple-50 via-slate-50 to-slate-200">
      <Card className="w-full max-w-[680px]">
        <CardContent className="p-8 space-y-6">
          <h1 className="text-2xl font-bold">{t("auth.resetPassword.title")}</h1>
          <p className="text-muted-foreground">{t("auth.resetPassword.subtitle")}</p>

          {policy ? (
            <Card className="border-amber-200 bg-amber-50">
              <CardContent className="p-4 text-amber-800">
                <strong>{t("auth.passwordPolicy")}</strong>
                <ul className="list-disc pl-5 mt-1 space-y-0.5">
                  <li>{t("auth.minLength", { value: policy.minLength })}</li>
                  {policy.requireUppercase ? <li>{t("auth.uppercaseRequired")}</li> : null}
                  {policy.requireLowercase ? <li>{t("auth.lowercaseRequired")}</li> : null}
                  {policy.requireNumber ? <li>{t("auth.numberRequired")}</li> : null}
                  {policy.requireSymbol ? <li>{t("auth.symbolRequired")}</li> : null}
                </ul>
              </CardContent>
            </Card>
          ) : null}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label>{t("auth.resetToken")}</Label>
              <Input
                type="text"
                value={token}
                onChange={(event) => setToken(event.target.value)}
                required
              />
            </div>

            <div className="space-y-2">
              <Label>{t("auth.newPassword")}</Label>
              <Input
                type="password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                required
              />
            </div>

            <div className="space-y-2">
              <Label>{t("auth.confirmNewPassword")}</Label>
              <Input
                type="password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                required
              />
            </div>

            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? t("auth.updating") : t("auth.updatePassword")}
            </Button>
          </form>

          {success ? (
            <Card className="border-green-200 bg-green-50">
              <CardContent className="p-4 text-green-800">{success}</CardContent>
            </Card>
          ) : null}

          {error ? (
            <Card className="border-destructive bg-destructive/10">
              <CardContent className="p-4 text-destructive">{error}</CardContent>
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
