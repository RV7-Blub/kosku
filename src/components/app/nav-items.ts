import {
  BedDouble,
  ChartColumn,
  FileText,
  History,
  LayoutDashboard,
  Receipt,
  Settings,
  Users,
  Wallet,
} from "lucide-react";

export const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/kamar", label: "Data Kamar", icon: BedDouble },
  { href: "/penghuni", label: "Data Penghuni", icon: Users },
  { href: "/tagihan", label: "Tagihan Sewa", icon: FileText },
  { href: "/pembayaran", label: "Pembayaran", icon: Receipt },
  { href: "/pengeluaran", label: "Pengeluaran", icon: Wallet },
  { href: "/laporan", label: "Laporan", icon: ChartColumn },
  { href: "/aktivitas", label: "Riwayat Aktivitas", icon: History },
  { href: "/pengaturan", label: "Pengaturan", icon: Settings },
] as const;
