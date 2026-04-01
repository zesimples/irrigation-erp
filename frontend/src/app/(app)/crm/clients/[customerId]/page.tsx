"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Plus } from "lucide-react";
import { PermissionGate } from "@/components/auth/permission-gate";
import { ActivityWidget } from "@/components/engagement/activity-widget";
import { TimelinePanel } from "@/components/engagement/timeline-panel";
import { useAuth } from "@/components/providers/auth-provider";
import { useI18n } from "@/components/providers/i18n-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ModuleHeader } from "@/components/ui/module-header";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, apiRequest } from "@/lib/api-client";
import { Customer } from "@/lib/types";
import { jsonView } from "@/lib/utils";

export default function CrmClientDetailPage() {
  const params = useParams<{ customerId: string }>();
  const customerId = params.customerId;
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submittingSite, setSubmittingSite] = useState(false);
  const [submittingContact, setSubmittingContact] = useState(false);

  const [siteForm, setSiteForm] = useState({
    siteCode: "",
    siteName: "",
    irrigationType: "",
    city: "",
    country: "",
  });

  const [contactForm, setContactForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    jobTitle: "",
    isPrimary: true,
  });

  const { hasPermission } = useAuth();
  const { t } = useI18n();

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.getCustomer(customerId);
      setCustomer(response);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("crm.detail.error.load", undefined, "Failed to load customer detail"));
    } finally {
      setLoading(false);
    }
  }, [customerId, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const submitSite = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmittingSite(true);
    try {
      await apiRequest(`crm/customers/${customerId}/sites`, {
        method: "POST",
        body: JSON.stringify({
          siteCode: siteForm.siteCode,
          siteName: siteForm.siteName,
          irrigationType: siteForm.irrigationType || undefined,
          address:
            siteForm.city || siteForm.country
              ? {
                  city: siteForm.city || undefined,
                  country: siteForm.country || undefined,
                }
              : undefined,
        }),
      });

      setSiteForm({
        siteCode: "",
        siteName: "",
        irrigationType: "",
        city: "",
        country: "",
      });
      await load();
    } finally {
      setSubmittingSite(false);
    }
  };

  const submitContact = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmittingContact(true);
    try {
      await apiRequest(`crm/customers/${customerId}/contacts`, {
        method: "POST",
        body: JSON.stringify({
          fullName: contactForm.fullName,
          email: contactForm.email || undefined,
          phone: contactForm.phone || undefined,
          jobTitle: contactForm.jobTitle || undefined,
          isPrimary: contactForm.isPrimary,
        }),
      });

      setContactForm({
        fullName: "",
        email: "",
        phone: "",
        jobTitle: "",
        isPrimary: false,
      });
      await load();
    } finally {
      setSubmittingContact(false);
    }
  };

  if (loading) return <LoadingState label={t("crm.detail.loading", undefined, "Loading customer detail...")} />;
  if (error) return <ErrorState error={error} onRetry={() => void load()} />;
  if (!customer) return <ErrorState error={t("crm.detail.notFound", undefined, "Customer not found")} />;

  return (
    <PermissionGate permission="crm.customers.read">
      <div className="space-y-6">
        <ModuleHeader
          title={`${customer.legalName}`}
          subtitle={t("crm.detail.subtitle", { code: customer.code }, `CRM customer ${customer.code}`)}
          actions={
            <Button variant="ghost" asChild>
              <Link href="/crm/clients">
                {t("app.backToList")}
              </Link>
            </Button>
          }
        />

        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card>
            <CardHeader>
              <CardTitle>{t("crm.detail.accountDetails", undefined, "Account details")}</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2">
                <li className="flex justify-between">
                  <span className="text-muted-foreground">{t("crm.clients.vatNumber", undefined, "VAT")}</span>
                  <strong>{customer.vatNumber || "\u2014"}</strong>
                </li>
                <li className="flex justify-between">
                  <span className="text-muted-foreground">{t("auth.email")}</span>
                  <strong>{customer.email || "\u2014"}</strong>
                </li>
                <li className="flex justify-between">
                  <span className="text-muted-foreground">{t("crm.clients.phone", undefined, "Phone")}</span>
                  <strong>{customer.phone || "\u2014"}</strong>
                </li>
              </ul>
              <pre className="mt-4 rounded-md bg-muted p-3 text-xs overflow-auto">{jsonView(customer.billingAddress)}</pre>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("crm.clients.sites", undefined, "Sites")} ({customer.sites.length})</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {customer.sites.map((site) => (
                  <div key={site.id} className="rounded-lg border p-3 space-y-1">
                    <strong>{site.siteCode}</strong>
                    <span className="block">{site.siteName}</span>
                    <small className="text-muted-foreground">
                      {site.irrigationType || t("crm.detail.noIrrigationType", undefined, "No irrigation type")}
                    </small>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </section>

        <Card>
          <CardHeader>
            <CardTitle>{t("crm.clients.contacts", undefined, "Contacts")} ({customer.contacts.length})</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("crm.detail.name", undefined, "Name")}</TableHead>
                  <TableHead>{t("crm.detail.role", undefined, "Role")}</TableHead>
                  <TableHead>{t("auth.email")}</TableHead>
                  <TableHead>{t("crm.clients.phone", undefined, "Phone")}</TableHead>
                  <TableHead>{t("crm.detail.primary", undefined, "Primary")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {customer.contacts.map((contact) => (
                  <TableRow key={contact.id}>
                    <TableCell>{contact.fullName}</TableCell>
                    <TableCell>{contact.jobTitle || "\u2014"}</TableCell>
                    <TableCell>{contact.email || "\u2014"}</TableCell>
                    <TableCell>{contact.phone || "\u2014"}</TableCell>
                    <TableCell>{contact.isPrimary ? t("app.yes") : t("app.no")}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {hasPermission("crm.customers.write") ? (
          <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card>
              <CardHeader>
                <CardTitle>{t("crm.detail.addSite", undefined, "Add site")}</CardTitle>
              </CardHeader>
              <CardContent>
                <form className="space-y-4" onSubmit={submitSite}>
                  <label className="block space-y-1">
                    <span className="text-sm font-medium">{t("crm.detail.siteCode", undefined, "Site code")}</span>
                    <Input
                      required
                      value={siteForm.siteCode}
                      onChange={(event) =>
                        setSiteForm((prev) => ({ ...prev, siteCode: event.target.value }))
                      }
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-sm font-medium">{t("crm.detail.siteName", undefined, "Site name")}</span>
                    <Input
                      required
                      value={siteForm.siteName}
                      onChange={(event) =>
                        setSiteForm((prev) => ({ ...prev, siteName: event.target.value }))
                      }
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-sm font-medium">{t("crm.detail.irrigationType", undefined, "Irrigation type")}</span>
                    <Input
                      value={siteForm.irrigationType}
                      onChange={(event) =>
                        setSiteForm((prev) => ({ ...prev, irrigationType: event.target.value }))
                      }
                    />
                  </label>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <label className="space-y-1">
                      <span className="text-sm font-medium">{t("crm.detail.city", undefined, "City")}</span>
                      <Input
                        value={siteForm.city}
                        onChange={(event) =>
                          setSiteForm((prev) => ({ ...prev, city: event.target.value }))
                        }
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-sm font-medium">{t("crm.detail.country", undefined, "Country")}</span>
                      <Input
                        value={siteForm.country}
                        onChange={(event) =>
                          setSiteForm((prev) => ({ ...prev, country: event.target.value }))
                        }
                      />
                    </label>
                  </div>
                  <Button type="submit" disabled={submittingSite}>
                    <Plus className="mr-2 h-4 w-4" />
                    {submittingSite
                      ? t("app.saving")
                      : t("crm.detail.addSite", undefined, "Add site")}
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{t("crm.detail.addContact", undefined, "Add contact")}</CardTitle>
              </CardHeader>
              <CardContent>
                <form className="space-y-4" onSubmit={submitContact}>
                  <label className="block space-y-1">
                    <span className="text-sm font-medium">{t("crm.detail.fullName", undefined, "Full name")}</span>
                    <Input
                      required
                      value={contactForm.fullName}
                      onChange={(event) =>
                        setContactForm((prev) => ({ ...prev, fullName: event.target.value }))
                      }
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-sm font-medium">{t("crm.detail.jobTitle", undefined, "Job title")}</span>
                    <Input
                      value={contactForm.jobTitle}
                      onChange={(event) =>
                        setContactForm((prev) => ({ ...prev, jobTitle: event.target.value }))
                      }
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-sm font-medium">{t("auth.email")}</span>
                    <Input
                      type="email"
                      value={contactForm.email}
                      onChange={(event) =>
                        setContactForm((prev) => ({ ...prev, email: event.target.value }))
                      }
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-sm font-medium">{t("crm.clients.phone", undefined, "Phone")}</span>
                    <Input
                      value={contactForm.phone}
                      onChange={(event) =>
                        setContactForm((prev) => ({ ...prev, phone: event.target.value }))
                      }
                    />
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={contactForm.isPrimary}
                      onChange={(event) =>
                        setContactForm((prev) => ({ ...prev, isPrimary: event.target.checked }))
                      }
                    />
                    {t("crm.detail.setPrimaryContact", undefined, "Set as primary contact")}
                  </label>
                  <Button type="submit" disabled={submittingContact}>
                    <Plus className="mr-2 h-4 w-4" />
                    {submittingContact
                      ? t("app.saving")
                      : t("crm.detail.addContact", undefined, "Add contact")}
                  </Button>
                </form>
              </CardContent>
            </Card>
          </section>
        ) : null}

        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <ActivityWidget entityType="CUSTOMER" entityId={customer.id} />
          <TimelinePanel entityType="CUSTOMER" entityId={customer.id} />
        </section>
      </div>
    </PermissionGate>
  );
}
