"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ModuleHeader } from "@/components/ui/module-header";
import { ErrorState, LoadingState } from "@/components/ui/states";
import { PermissionGate } from "@/components/auth/permission-gate";
import { StatusBadge } from "@/components/ui/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Pagination, paginateItems } from "@/components/ui/pagination";
import { api } from "@/lib/api-client";
import { Customer, InstalledAsset, Intervention, Proposal, Technician } from "@/lib/types";
import { toDateTime } from "@/lib/utils";
import { useI18n } from "@/components/providers/i18n-provider";

const PAGE_SIZE = 20;
const INTERVENTION_TYPES = ["PREVENTIVE", "CORRECTIVE", "ACCIDENT"] as const;

export default function InterventionsPage() {
  const { t } = useI18n();
  const [interventions, setInterventions] = useState<Intervention[]>([]);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [assets, setAssets] = useState<InstalledAsset[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [technicians, setTechnicians] = useState<Technician[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState<string | null>(null);

  const [createForm, setCreateForm] = useState({
    installedAssetId: "",
    type: "PREVENTIVE" as string,
    description: "",
    damageDescription: "",
    attachments: "",
    technicianId: "",
  });

  const [proposalForm, setProposalForm] = useState({
    interventionId: "",
    customerId: "",
    description: "",
    quantity: "1",
    unitPrice: "",
    taxRate: "23",
  });

  const [selectedIntervention, setSelectedIntervention] = useState<Intervention | null>(null);
  const [coverageBanner, setCoverageBanner] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [interventionData, proposalData, assetData, customerData, technicianData] = await Promise.all([
        api.listInterventions(),
        api.listProposals(),
        api.listInstalledAssets(),
        api.listCustomers(),
        api.listTechnicians(),
      ]);
      setInterventions(interventionData);
      setProposals(proposalData);
      setAssets(assetData);
      setCustomers(customerData);
      setTechnicians(technicianData);
      if (!createForm.installedAssetId && assetData[0]) {
        setCreateForm((prev) => ({ ...prev, installedAssetId: assetData[0].id }));
      }
      if (!proposalForm.customerId && customerData[0]) {
        setProposalForm((prev) => ({ ...prev, customerId: customerData[0].id }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t("interventions.error.load"));
    } finally {
      setLoading(false);
    }
  }, [t, createForm.installedAssetId, proposalForm.customerId]);

  useEffect(() => { void load(); }, [load]);

  const filtered = useMemo(() => {
    const text = query.toLowerCase().trim();
    setPage(1);
    if (!text) return interventions;
    return interventions.filter((i) =>
      [i.installedAsset?.assetTag, i.type, i.technician?.fullName]
        .filter(Boolean).join(" ").toLowerCase().includes(text),
    );
  }, [interventions, query]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = paginateItems(filtered, page, PAGE_SIZE);

  async function handleCreate() {
    if (!createForm.installedAssetId || !createForm.description) return;
    setBusy("create");
    try {
      await api.createIntervention({
        installedAssetId: createForm.installedAssetId,
        type: createForm.type,
        description: createForm.description,
        damageDescription: createForm.type === "ACCIDENT" ? createForm.damageDescription : undefined,
        attachments: createForm.type === "ACCIDENT" && createForm.attachments
          ? createForm.attachments.split(",").map((s) => s.trim()).filter(Boolean)
          : undefined,
        workOrderId: undefined,
      });
      setCreateForm((prev) => ({ ...prev, description: "", damageDescription: "", attachments: "" }));
      await load();
    } finally {
      setBusy(null);
    }
  }

  async function handleCreateProposal() {
    if (!proposalForm.customerId || !proposalForm.description) return;
    setBusy("proposal");
    try {
      const result = await api.createProposal({
        interventionId: proposalForm.interventionId || undefined,
        customerId: proposalForm.customerId,
        lineItems: [{
          descriptionSnapshot: proposalForm.description,
          quantity: Number(proposalForm.quantity) || 1,
          unitPrice: proposalForm.unitPrice ? Number(proposalForm.unitPrice) : undefined,
          taxRate: Number(proposalForm.taxRate) || 0,
        }],
      });
      setCoverageBanner(result.coverageBanner);
      setProposalForm((prev) => ({ ...prev, description: "", quantity: "1", unitPrice: "", interventionId: "" }));
      await load();
    } finally {
      setBusy(null);
    }
  }

  if (loading) return <LoadingState label={t("interventions.loading")} />;
  if (error) return <ErrorState error={error} onRetry={() => void load()} />;

  return (
    <PermissionGate permission="interventions.read">
      <div className="space-y-6">
        <ModuleHeader
          title={t("interventions.title")}
          subtitle={t("interventions.subtitle")}
          actions={
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("interventions.searchPlaceholder")}
            />
          }
        />

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>{t("interventions.title")}</CardTitle>
              <span className="text-muted-foreground text-sm">
                {t("interventions.rowsCount", { count: filtered.length })}
              </span>
            </div>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("interventions.assetTag")}</TableHead>
                  <TableHead>{t("interventions.type")}</TableHead>
                  <TableHead>{t("workOrders.description")}</TableHead>
                  <TableHead>{t("interventions.technician")}</TableHead>
                  <TableHead>{t("crm.clients.created")}</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginated.map((intervention) => (
                  <TableRow key={intervention.id}>
                    <TableCell>{intervention.installedAsset?.assetTag ?? intervention.installedAssetId}</TableCell>
                    <TableCell>
                      <StatusBadge status={intervention.type} />
                    </TableCell>
                    <TableCell className="max-w-xs truncate">{intervention.description}</TableCell>
                    <TableCell>{intervention.technician?.fullName ?? t("workOrders.unassigned")}</TableCell>
                    <TableCell>{toDateTime(intervention.createdAt)}</TableCell>
                    <TableCell>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setSelectedIntervention(
                          selectedIntervention?.id === intervention.id ? null : intervention
                        )}
                      >
                        {t("interventions.proposals")}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {filtered.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-muted-foreground">
                      {t("interventions.noInterventions")}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
            {totalPages > 1 && (
              <div className="pt-4 border-t mt-4">
                <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} />
              </div>
            )}
          </CardContent>
        </Card>

        {selectedIntervention && (
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>
                  {t("interventions.proposals")} — {selectedIntervention.installedAsset?.assetTag}
                </CardTitle>
                <Button size="sm" variant="outline" onClick={() => setSelectedIntervention(null)}>
                  {t("app.clear")}
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("interventions.proposalNumber")}</TableHead>
                    <TableHead>{t("interventions.proposalVersion")}</TableHead>
                    <TableHead>{t("interventions.proposalStatus")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(selectedIntervention.proposals ?? []).length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={3} className="text-center text-muted-foreground">
                        {t("interventions.noProposals")}
                      </TableCell>
                    </TableRow>
                  ) : (
                    (selectedIntervention.proposals ?? []).map((p) => (
                      <TableRow key={p.id}>
                        <TableCell className="font-mono">{p.proposalNumber}</TableCell>
                        <TableCell>v{p.version}</TableCell>
                        <TableCell><StatusBadge status={p.status} /></TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>{t("interventions.proposals")}</CardTitle>
              <span className="text-muted-foreground text-sm">{proposals.length}</span>
            </div>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("interventions.proposalNumber")}</TableHead>
                  <TableHead>{t("interventions.proposalVersion")}</TableHead>
                  <TableHead>{t("interventions.customer")}</TableHead>
                  <TableHead>{t("interventions.proposalTotal")}</TableHead>
                  <TableHead>{t("interventions.proposalStatus")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {proposals.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground">
                      {t("interventions.noProposals")}
                    </TableCell>
                  </TableRow>
                ) : (
                  proposals.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="font-mono">{p.proposalNumber}</TableCell>
                      <TableCell>v{p.version}</TableCell>
                      <TableCell>{p.customer?.legalName ?? p.customerId}</TableCell>
                      <TableCell>{Number(p.totalGross).toFixed(2)} {p.currency}</TableCell>
                      <TableCell><StatusBadge status={p.status} /></TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card>
            <CardHeader><CardTitle>{t("interventions.createIntervention")}</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <label>
                {t("interventions.selectAsset")}
                <select
                  value={createForm.installedAssetId}
                  onChange={(e) => setCreateForm((prev) => ({ ...prev, installedAssetId: e.target.value }))}
                >
                  {assets.map((a) => (
                    <option key={a.id} value={a.id}>{a.assetTag}</option>
                  ))}
                </select>
              </label>
              <label>
                {t("interventions.type")}
                <select
                  value={createForm.type}
                  onChange={(e) => setCreateForm((prev) => ({ ...prev, type: e.target.value }))}
                >
                  {INTERVENTION_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {t(`interventions.interventionType.${type}`, undefined, type)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t("workOrders.description")}
                <Input
                  value={createForm.description}
                  onChange={(e) => setCreateForm((prev) => ({ ...prev, description: e.target.value }))}
                />
              </label>
              {createForm.type === "ACCIDENT" && (
                <>
                  <p className="text-sm text-amber-600">{t("interventions.accidentNote")}</p>
                  <label>
                    {t("interventions.damageDescription")}
                    <Input
                      value={createForm.damageDescription}
                      onChange={(e) => setCreateForm((prev) => ({ ...prev, damageDescription: e.target.value }))}
                    />
                  </label>
                  <label>
                    {t("interventions.attachments")}
                    <Input
                      value={createForm.attachments}
                      onChange={(e) => setCreateForm((prev) => ({ ...prev, attachments: e.target.value }))}
                      placeholder="https://…, https://…"
                    />
                  </label>
                </>
              )}
              <label>
                {t("interventions.selectTechnician")}
                <select
                  value={createForm.technicianId}
                  onChange={(e) => setCreateForm((prev) => ({ ...prev, technicianId: e.target.value }))}
                >
                  <option value="">{t("workOrders.unassigned")}</option>
                  {technicians.map((tech) => (
                    <option key={tech.id} value={tech.id}>{tech.fullName}</option>
                  ))}
                </select>
              </label>
              <Button disabled={busy === "create" || !createForm.description} onClick={() => void handleCreate()}>
                {busy === "create" ? t("interventions.creating") : t("interventions.createIntervention")}
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>{t("interventions.createProposal")}</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              {coverageBanner && (
                <div className="p-3 bg-blue-50 border border-blue-200 rounded text-sm text-blue-700">
                  {coverageBanner}
                </div>
              )}
              <label>
                {t("interventions.customer")}
                <select
                  value={proposalForm.customerId}
                  onChange={(e) => setProposalForm((prev) => ({ ...prev, customerId: e.target.value }))}
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>{c.code} · {c.legalName}</option>
                  ))}
                </select>
              </label>
              <label>
                {t("interventions.type")} (intervention)
                <select
                  value={proposalForm.interventionId}
                  onChange={(e) => setProposalForm((prev) => ({ ...prev, interventionId: e.target.value }))}
                >
                  <option value="">{t("app.none")}</option>
                  {interventions.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.installedAsset?.assetTag} · {i.type}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t("workOrders.description")}
                <Input
                  value={proposalForm.description}
                  onChange={(e) => setProposalForm((prev) => ({ ...prev, description: e.target.value }))}
                  placeholder={t("interventions.addProposalLine")}
                />
              </label>
              <label>
                {t("sales.quotations.unitPrice")}
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  value={proposalForm.unitPrice}
                  onChange={(e) => setProposalForm((prev) => ({ ...prev, unitPrice: e.target.value }))}
                />
              </label>
              <label>
                {t("sales.quotations.taxPct")}
                <Input
                  type="number"
                  min={0}
                  max={100}
                  value={proposalForm.taxRate}
                  onChange={(e) => setProposalForm((prev) => ({ ...prev, taxRate: e.target.value }))}
                />
              </label>
              <Button
                disabled={busy === "proposal" || !proposalForm.description || !proposalForm.customerId}
                onClick={() => void handleCreateProposal()}
              >
                {busy === "proposal" ? t("interventions.creating") : t("interventions.createProposal")}
              </Button>
            </CardContent>
          </Card>
        </section>
      </div>
    </PermissionGate>
  );
}
