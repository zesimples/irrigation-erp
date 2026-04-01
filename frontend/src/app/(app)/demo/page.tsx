import Link from "next/link";
import { ModuleHeader } from "@/components/ui/module-header";
import { getServerI18n } from "@/lib/i18n/server";

export default async function DemoPage() {
  const { t } = await getServerI18n();
  return (
    <div className="space-y-6">
      <ModuleHeader
        title={t("demo.title")}
        subtitle={t("demo.subtitle")}
      />

      <section className="rounded-xl border border-border bg-card text-card-foreground shadow-sm p-6">
        <ol className="list-decimal list-inside space-y-4">
          <li>
            <strong>{t("demo.step1.title", undefined, "Login")}</strong>
            <p className="ml-5 text-muted-foreground">{t("demo.step1.text", undefined, "Use admin@irri-erp.local / ChangeMe123! to unlock all modules.")}</p>
          </li>
          <li>
            <strong>{t("demo.step2.title", undefined, "CRM verification")}</strong>
            <p className="ml-5 text-muted-foreground">
              {t("demo.step2.prefix", undefined, "Open")} <Link href="/crm/clients">{t("nav.CRM Clients")}</Link>{" "}
              {t("demo.step2.suffix", undefined, "and inspect")}
              <em> CUST-AGRO-LIS-001 · Agro Vale do Lis Lda</em>.
            </p>
          </li>
          <li>
            <strong>{t("demo.step3.title", undefined, "Sales flow")}</strong>
            <p className="ml-5 text-muted-foreground">
              {t("demo.step3.prefix", undefined, "Go to")} <Link href="/sales/quotations">{t("demo.salesQuotations", undefined, "Sales Quotations")}</Link>,{" "}
              {t("demo.step3.suffix", undefined, "create a quotation, submit, approve, and convert to an order.")}
            </p>
          </li>
          <li>
            <strong>{t("demo.step4.title", undefined, "Reservation and trace")}</strong>
            <p className="ml-5 text-muted-foreground">
              {t("demo.step4.prefix", undefined, "Open the sales order detail and reserve stock. Confirm serial trace from")}
              <Link href="/inventory"> {t("nav.Inventory")}</Link>.
            </p>
          </li>
          <li>
            <strong>{t("demo.step5.title", undefined, "Field execution")}</strong>
            <p className="ml-5 text-muted-foreground">
              {t("demo.step5.prefix", undefined, "In")} <Link href="/field-service/work-orders">{t("nav.Work Orders")}</Link>,{" "}
              {t("demo.step5.suffix", undefined, "create/assign/start an installation WO and complete installation from WO detail.")}
            </p>
          </li>
          <li>
            <strong>{t("demo.step6.title", undefined, "Asset timeline")}</strong>
            <p className="ml-5 text-muted-foreground">
              {t("demo.step6.prefix", undefined, "Validate generated records in")} <Link href="/installed-assets">{t("nav.Installed Assets")}</Link>.
            </p>
          </li>
          <li>
            <strong>{t("demo.step7.title", undefined, "Purchasing receive")}</strong>
            <p className="ml-5 text-muted-foreground">
              {t("demo.step7.prefix", undefined, "Use")} <Link href="/purchasing">{t("nav.Purchasing")}</Link>{" "}
              {t("demo.step7.suffix", undefined, "to create a supplier + PO, issue it, then post a goods receipt.")}
            </p>
          </li>
        </ol>
      </section>
    </div>
  );
}
