"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatRupiah } from "@/lib/money";

const COLORS = {
  income: "oklch(0.55 0.12 150)",
  expenses: "oklch(0.6 0.13 8)",
};

function shortRupiah(v: number) {
  const abs = Math.abs(v);
  if (abs >= 1_000_000) return `${(v / 1_000_000).toLocaleString("id-ID", { maximumFractionDigits: 1 })} jt`;
  if (abs >= 1_000) return `${Math.round(v / 1_000).toLocaleString("id-ID")} rb`;
  return String(v);
}

export function IncomeExpenseChart({
  data,
}: {
  data: { label: string; income: number; expenses: number }[];
}) {
  const rows = data;
  return (
    <div className="h-72 w-full" role="img" aria-label="Grafik pemasukan dan pengeluaran per bulan">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="oklch(0.9 0.01 35)" />
          <XAxis dataKey="label" tick={{ fontSize: 13 }} tickLine={false} axisLine={false} />
          <YAxis tickFormatter={shortRupiah} tick={{ fontSize: 13 }} width={56} tickLine={false} axisLine={false} />
          <Tooltip
            formatter={(value, name) => [formatRupiah(Number(value)), name === "income" ? "Pemasukan" : "Pengeluaran"]}
            labelStyle={{ fontWeight: 600 }}
            contentStyle={{ borderRadius: 12, fontSize: 15 }}
          />
          <Legend
            formatter={(v) => (v === "income" ? "Pemasukan" : "Pengeluaran")}
            wrapperStyle={{ fontSize: 15 }}
          />
          <Bar dataKey="income" fill={COLORS.income} radius={[6, 6, 0, 0]} isAnimationActive={false} />
          <Bar dataKey="expenses" fill={COLORS.expenses} radius={[6, 6, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

const OCC_COLORS: Record<string, string> = {
  Terisi: "oklch(0.6 0.13 8)",
  Kosong: "oklch(0.55 0.12 150)",
  "Dalam perbaikan": "oklch(0.72 0.13 75)",
  "Tidak tersedia": "oklch(0.75 0.01 40)",
};

export function OccupancyChart({ data }: { data: { name: string; value: number }[] }) {
  const rows = data.filter((d) => d.value > 0);
  if (rows.length === 0) return <p className="text-base text-muted-foreground">Belum ada kamar.</p>;
  return (
    <div className="h-64 w-full" role="img" aria-label="Grafik status kamar">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={rows}
            dataKey="value"
            nameKey="name"
            innerRadius="55%"
            outerRadius="85%"
            paddingAngle={2}
            isAnimationActive={false}
          >
            {rows.map((d) => (
              <Cell key={d.name} fill={OCC_COLORS[d.name] ?? "#999"} />
            ))}
          </Pie>
          <Tooltip formatter={(v, n) => [`${v} kamar`, n]} contentStyle={{ borderRadius: 12, fontSize: 15 }} />
          <Legend wrapperStyle={{ fontSize: 15 }} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
