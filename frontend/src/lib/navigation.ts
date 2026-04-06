export interface NavItem {
  label: string;
  href: string;
  icon: string;
  permissions?: string[];
  roles?: string[];
}

export const NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: "📊" },
  {
    label: "CRM Clients",
    href: "/crm/clients",
    icon: "👥",
    permissions: ["crm.customers.read"],
  },
  {
    label: "Sales",
    href: "/sales/quotations",
    icon: "🧾",
    permissions: ["sales.orders.read", "sales.quotations.write"],
  },
  {
    label: "Inventory",
    href: "/inventory",
    icon: "📦",
    permissions: ["inventory.stock.read"],
  },
  {
    label: "SIM Lifecycle",
    href: "/sim-lifecycle",
    icon: "📡",
    permissions: ["installed_assets.read"],
  },
  {
    label: "Work Orders",
    href: "/field-service/work-orders",
    icon: "🛠️",
    permissions: ["field_service.work_orders.read"],
  },
  {
    label: "Installed Assets",
    href: "/installed-assets",
    icon: "🏷️",
    permissions: ["installed_assets.read"],
  },
  {
    label: "Purchasing",
    href: "/purchasing",
    icon: "🧰",
    permissions: ["purchasing.purchase_orders.read"],
  },
  {
    label: "Telemetry Integration",
    href: "/telemetry/integration",
    icon: "🛰️",
    permissions: ["telemetry.read"],
  },
  {
    label: "Security",
    href: "/settings/security",
    icon: "🔐",
    roles: ["ADMIN"],
  },
  {
    label: "Hybrid Admin",
    href: "/settings/admin",
    icon: "🧩",
    roles: ["ADMIN"],
  },
  {
    label: "Inventory Enrichment",
    href: "/inventory-enrichment",
    icon: "🔬",
    permissions: ["inventory.read"],
  },
  {
    label: "Billing Engine",
    href: "/billing-engine",
    icon: "💶",
    permissions: ["billing.read"],
  },
  {
    label: "Interventions",
    href: "/interventions",
    icon: "🔧",
    permissions: ["interventions.read"],
  },
  {
    label: "Licensing",
    href: "/licensing",
    icon: "🔑",
    permissions: ["licensing.read"],
  },
  { label: "Seeded Demo", href: "/demo", icon: "🧭", roles: ["ADMIN"] },
];
