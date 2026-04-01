"use client";

import Link from "next/link";
import { Settings } from "lucide-react";
import { ModuleHeader } from "@/components/ui/module-header";
import { Card, CardContent } from "@/components/ui/card";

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
    <div className="space-y-6">
      <ModuleHeader
        title="Hybrid Admin Workspace"
        subtitle="Low-risk office modules migrated to reusable scaffold patterns"
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {LINKS.map((entry) => (
          <Link key={entry.href} href={entry.href} className="block">
            <Card className="rounded-lg border p-3 bg-muted space-y-2 hover:border-primary/50 transition-colors h-full">
              <CardContent className="p-0">
                <strong>{entry.title}</strong>
                <span className="text-muted-foreground text-sm block">{entry.description}</span>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
