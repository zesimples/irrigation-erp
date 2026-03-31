"use client";

import Link from "next/link";
import { ModuleHeader } from "@/components/ui/module-header";

const LINKS = [
  {
    href: "/settings/admin/suppliers",
    title: "Suppliers",
    description: "Low-risk supplier reference list with scaffolded CRUD.",
  },
  {
    href: "/settings/admin/quote-bundles",
    title: "Quote Bundle Templates",
    description: "Reusable sales templates with standardized line editor.",
  },
  {
    href: "/settings/admin/domain-filters",
    title: "Domain Filters",
    description: "Saved list filters with user/global scope management.",
  },
  {
    href: "/settings/admin/technicians",
    title: "Technicians",
    description: "Provision technician accounts for field service assignment.",
  },
  {
    href: "/settings/admin/interoperability",
    title: "Interoperability",
    description: "Import/export adapters with dry-run integrity checks.",
  },
];

export default function HybridAdminSettingsPage() {
  return (
    <div className="page-grid">
      <ModuleHeader
        title="Hybrid Admin Workspace"
        subtitle="Low-risk office modules migrated to reusable scaffold patterns"
      />

      <div className="action-grid">
        {LINKS.map((entry) => (
          <Link key={entry.href} href={entry.href} className="action-card">
            <strong>{entry.title}</strong>
            <span className="muted">{entry.description}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
