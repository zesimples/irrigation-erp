"use client";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { WorkOrder, SalesOrder, IrrigationKpiSnapshot } from "@/lib/types";

const COLORS = {
  primary: "#7c3aed",
  info: "#2563eb",
  success: "#16a34a",
  warning: "#d97706",
  danger: "#dc2626",
  muted: "#94a3b8",
};

interface WorkOrderChartProps {
  workOrders: WorkOrder[];
  title: string;
}

export function WorkOrderStatusChart({ workOrders, title }: WorkOrderChartProps) {
  const statusCounts: Record<string, number> = {};
  workOrders.forEach((wo) => {
    statusCounts[wo.status] = (statusCounts[wo.status] || 0) + 1;
  });

  const data = Object.entries(statusCounts).map(([status, count]) => ({
    status,
    count,
  }));

  if (data.length === 0) return null;

  const barColor = (status: string) => {
    const map: Record<string, string> = {
      OPEN: COLORS.muted,
      ASSIGNED: COLORS.info,
      IN_PROGRESS: COLORS.warning,
      COMPLETED: COLORS.success,
      CANCELLED: COLORS.danger,
    };
    return map[status] ?? COLORS.primary;
  };

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={data} margin={{ top: 5, right: 5, bottom: 5, left: -10 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey="status" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
            <Tooltip
              contentStyle={{
                borderRadius: "8px",
                border: "1px solid #e2e8f0",
                fontSize: "13px",
              }}
            />
            <Bar dataKey="count" radius={[4, 4, 0, 0]}>
              {data.map((entry) => (
                <Cell key={entry.status} fill={barColor(entry.status)} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}

interface DeviceHealthChartProps {
  snapshot: IrrigationKpiSnapshot | null;
  title: string;
}

export function DeviceHealthChart({ snapshot, title }: DeviceHealthChartProps) {
  if (!snapshot) return null;

  const data = [
    { name: "Healthy", value: snapshot.activeDevicesHealthy ?? 0, color: COLORS.success },
    { name: "Warning", value: snapshot.activeDevicesWarning ?? 0, color: COLORS.warning },
    { name: "Critical", value: snapshot.activeDevicesCritical ?? 0, color: COLORS.danger },
    { name: "Stale", value: snapshot.staleDevices ?? 0, color: COLORS.muted },
  ].filter((d) => d.value > 0);

  if (data.length === 0) return null;

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <ResponsiveContainer width="100%" height={220}>
          <PieChart>
            <Pie
              data={data}
              cx="50%"
              cy="50%"
              innerRadius={50}
              outerRadius={80}
              paddingAngle={3}
              dataKey="value"
              stroke="none"
            >
              {data.map((entry) => (
                <Cell key={entry.name} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={{
                borderRadius: "8px",
                border: "1px solid #e2e8f0",
                fontSize: "13px",
              }}
            />
            <Legend
              wrapperStyle={{ fontSize: "12px" }}
              formatter={(value) => <span className="text-foreground">{value}</span>}
            />
          </PieChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}

interface FulfilmentChartProps {
  orders: SalesOrder[];
  title: string;
}

export function OrderStatusChart({ orders, title }: FulfilmentChartProps) {
  const statusCounts: Record<string, number> = {};
  orders.forEach((order) => {
    statusCounts[order.status] = (statusCounts[order.status] || 0) + 1;
  });

  const data = Object.entries(statusCounts).map(([status, count]) => ({
    status,
    count,
  }));

  if (data.length === 0) return null;

  const barColor = (status: string) => {
    const map: Record<string, string> = {
      CONFIRMED: COLORS.info,
      RESERVED: COLORS.warning,
      PARTIALLY_FULFILLED: COLORS.warning,
      FULFILLED: COLORS.success,
      CANCELLED: COLORS.danger,
    };
    return map[status] ?? COLORS.primary;
  };

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={data} margin={{ top: 5, right: 5, bottom: 5, left: -10 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey="status" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
            <Tooltip
              contentStyle={{
                borderRadius: "8px",
                border: "1px solid #e2e8f0",
                fontSize: "13px",
              }}
            />
            <Bar dataKey="count" radius={[4, 4, 0, 0]}>
              {data.map((entry) => (
                <Cell key={entry.status} fill={barColor(entry.status)} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}
