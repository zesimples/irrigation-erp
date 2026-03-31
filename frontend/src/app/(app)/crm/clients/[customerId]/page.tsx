"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { ModuleHeader } from "@/components/ui/module-header";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { PermissionGate } from "@/components/auth/permission-gate";
import { ActivityWidget } from "@/components/engagement/activity-widget";
import { TimelinePanel } from "@/components/engagement/timeline-panel";
import { api, apiRequest } from "@/lib/api-client";
import { Customer } from "@/lib/types";
import { jsonView } from "@/lib/utils";
import { useAuth } from "@/components/providers/auth-provider";
import { useI18n } from "@/components/providers/i18n-provider";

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

  if (loading) return <LoadingState label={t("crm.detail.loading", undefined, "Loading customer detail…")} />;
  if (error) return <ErrorState error={error} onRetry={() => void load()} />;
  if (!customer) return <ErrorState error={t("crm.detail.notFound", undefined, "Customer not found")} />;

  return (
    <PermissionGate permission="crm.customers.read">
      <div className="page-grid">
        <ModuleHeader
          title={`${customer.legalName}`}
          subtitle={t("crm.detail.subtitle", { code: customer.code }, `CRM customer ${customer.code}`)}
          actions={
            <Link href="/crm/clients" className="button ghost">
              {t("app.backToList")}
            </Link>
          }
        />

        <section className="two-col-grid">
          <article className="card">
            <div className="card-header">
              <h2>{t("crm.detail.accountDetails", undefined, "Account details")}</h2>
            </div>
            <ul className="detail-list">
              <li>
                <span>{t("crm.clients.vatNumber", undefined, "VAT")}</span>
                <strong>{customer.vatNumber || "—"}</strong>
              </li>
              <li>
                <span>{t("auth.email")}</span>
                <strong>{customer.email || "—"}</strong>
              </li>
              <li>
                <span>{t("crm.clients.phone", undefined, "Phone")}</span>
                <strong>{customer.phone || "—"}</strong>
              </li>
            </ul>
            <pre className="json-box">{jsonView(customer.billingAddress)}</pre>
          </article>

          <article className="card">
            <div className="card-header">
              <h2>{t("crm.clients.sites", undefined, "Sites")} ({customer.sites.length})</h2>
            </div>
            <div className="list-stack">
              {customer.sites.map((site) => (
                <div key={site.id} className="list-row">
                  <strong>{site.siteCode}</strong>
                  <span>{site.siteName}</span>
                  <small>
                    {site.irrigationType || t("crm.detail.noIrrigationType", undefined, "No irrigation type")}
                  </small>
                </div>
              ))}
            </div>
          </article>
        </section>

        <section className="card">
          <div className="card-header">
            <h2>{t("crm.clients.contacts", undefined, "Contacts")} ({customer.contacts.length})</h2>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{t("crm.detail.name", undefined, "Name")}</th>
                  <th>{t("crm.detail.role", undefined, "Role")}</th>
                  <th>{t("auth.email")}</th>
                  <th>{t("crm.clients.phone", undefined, "Phone")}</th>
                  <th>{t("crm.detail.primary", undefined, "Primary")}</th>
                </tr>
              </thead>
              <tbody>
                {customer.contacts.map((contact) => (
                  <tr key={contact.id}>
                    <td>{contact.fullName}</td>
                    <td>{contact.jobTitle || "—"}</td>
                    <td>{contact.email || "—"}</td>
                    <td>{contact.phone || "—"}</td>
                    <td>{contact.isPrimary ? t("app.yes") : t("app.no")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {hasPermission("crm.customers.write") ? (
          <section className="two-col-grid">
            <article className="card">
              <div className="card-header">
                <h2>{t("crm.detail.addSite", undefined, "Add site")}</h2>
              </div>
              <form className="form-grid" onSubmit={submitSite}>
                <label>
                  {t("crm.detail.siteCode", undefined, "Site code")}
                  <input
                    required
                    value={siteForm.siteCode}
                    onChange={(event) =>
                      setSiteForm((prev) => ({ ...prev, siteCode: event.target.value }))
                    }
                  />
                </label>
                <label>
                  {t("crm.detail.siteName", undefined, "Site name")}
                  <input
                    required
                    value={siteForm.siteName}
                    onChange={(event) =>
                      setSiteForm((prev) => ({ ...prev, siteName: event.target.value }))
                    }
                  />
                </label>
                <label>
                  {t("crm.detail.irrigationType", undefined, "Irrigation type")}
                  <input
                    value={siteForm.irrigationType}
                    onChange={(event) =>
                      setSiteForm((prev) => ({ ...prev, irrigationType: event.target.value }))
                    }
                  />
                </label>
                <div className="two-col-grid">
                  <label>
                    {t("crm.detail.city", undefined, "City")}
                    <input
                      value={siteForm.city}
                      onChange={(event) =>
                        setSiteForm((prev) => ({ ...prev, city: event.target.value }))
                      }
                    />
                  </label>
                  <label>
                    {t("crm.detail.country", undefined, "Country")}
                    <input
                      value={siteForm.country}
                      onChange={(event) =>
                        setSiteForm((prev) => ({ ...prev, country: event.target.value }))
                      }
                    />
                  </label>
                </div>
                <button type="submit" className="button primary" disabled={submittingSite}>
                  {submittingSite
                    ? t("app.saving")
                    : t("crm.detail.addSite", undefined, "Add site")}
                </button>
              </form>
            </article>

            <article className="card">
              <div className="card-header">
                <h2>{t("crm.detail.addContact", undefined, "Add contact")}</h2>
              </div>
              <form className="form-grid" onSubmit={submitContact}>
                <label>
                  {t("crm.detail.fullName", undefined, "Full name")}
                  <input
                    required
                    value={contactForm.fullName}
                    onChange={(event) =>
                      setContactForm((prev) => ({ ...prev, fullName: event.target.value }))
                    }
                  />
                </label>
                <label>
                  {t("crm.detail.jobTitle", undefined, "Job title")}
                  <input
                    value={contactForm.jobTitle}
                    onChange={(event) =>
                      setContactForm((prev) => ({ ...prev, jobTitle: event.target.value }))
                    }
                  />
                </label>
                <label>
                  {t("auth.email")}
                  <input
                    type="email"
                    value={contactForm.email}
                    onChange={(event) =>
                      setContactForm((prev) => ({ ...prev, email: event.target.value }))
                    }
                  />
                </label>
                <label>
                  {t("crm.clients.phone", undefined, "Phone")}
                  <input
                    value={contactForm.phone}
                    onChange={(event) =>
                      setContactForm((prev) => ({ ...prev, phone: event.target.value }))
                    }
                  />
                </label>
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={contactForm.isPrimary}
                    onChange={(event) =>
                      setContactForm((prev) => ({ ...prev, isPrimary: event.target.checked }))
                    }
                  />
                  {t("crm.detail.setPrimaryContact", undefined, "Set as primary contact")}
                </label>
                <button type="submit" className="button primary" disabled={submittingContact}>
                  {submittingContact
                    ? t("app.saving")
                    : t("crm.detail.addContact", undefined, "Add contact")}
                </button>
              </form>
            </article>
          </section>
        ) : null}

        <section className="two-col-grid">
          <ActivityWidget entityType="CUSTOMER" entityId={customer.id} />
          <TimelinePanel entityType="CUSTOMER" entityId={customer.id} />
        </section>
      </div>
    </PermissionGate>
  );
}
