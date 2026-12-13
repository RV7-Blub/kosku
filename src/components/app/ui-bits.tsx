import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowLeft, ChevronLeft, ChevronRight, Inbox } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  EXPENSE_CATEGORY_LABEL,
  INVOICE_STATUS_LABEL,
  PAYMENT_METHOD_LABEL,
  ROOM_STATUS_LABEL,
  TENANT_STATUS_LABEL,
  type InvoiceDisplayStatus,
  type RoomStatusValue,
  type TenantStatusValue,
} from "@/lib/labels";
import { formatRupiah as formatMoney } from "@/lib/money";

export function PageHeader({
  title,
  description,
  actions,
  back,
}: {
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  back?: { href: string; label: string };
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {back && (
          <Link
            href={back.href}
            className="no-print mb-2 inline-flex min-h-10 items-center gap-1.5 text-base font-medium text-primary hover:underline"
          >
            <ArrowLeft className="size-5" aria-hidden />
            {back.label}
          </Link>
        )}
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">{title}</h1>
        {description && <p className="mt-1 text-base text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="no-print flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

const TONE = {
  success: "bg-success-soft text-success ring-success/20",
  warning: "bg-warning-soft text-warning ring-warning/25",
  danger: "bg-danger-soft text-destructive ring-destructive/20",
  neutral: "bg-muted text-muted-foreground ring-foreground/10",
  rose: "bg-secondary text-secondary-foreground ring-primary/15",
} as const;
export type Tone = keyof typeof TONE;

export function StatusPill({ tone, children, className }: { tone: Tone; children: React.ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex min-h-7 items-center rounded-full px-3 py-0.5 text-sm font-semibold whitespace-nowrap ring-1",
        TONE[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Penanda transaksi DP / uang muka di tabel pembayaran. */
export function DpPill() {
  return <StatusPill tone="rose">DP</StatusPill>;
}

const INVOICE_TONE: Record<InvoiceDisplayStatus, Tone> = {
  BELUM_DIBAYAR: "warning",
  SEBAGIAN: "rose",
  LUNAS: "success",
  TERLAMBAT: "danger",
  BATAL: "neutral",
};

export function InvoiceStatusBadge({ status }: { status: InvoiceDisplayStatus }) {
  return <StatusPill tone={INVOICE_TONE[status]}>{INVOICE_STATUS_LABEL[status]}</StatusPill>;
}

const ROOM_TONE: Record<RoomStatusValue, Tone> = {
  KOSONG: "success",
  TERISI: "rose",
  PERBAIKAN: "warning",
  TIDAK_TERSEDIA: "neutral",
};

export function RoomStatusBadge({ status }: { status: RoomStatusValue }) {
  return <StatusPill tone={ROOM_TONE[status]}>{ROOM_STATUS_LABEL[status]}</StatusPill>;
}

export function TenantStatusBadge({ status }: { status: TenantStatusValue }) {
  return <StatusPill tone={status === "AKTIF" ? "success" : "neutral"}>{TENANT_STATUS_LABEL[status]}</StatusPill>;
}

export function MethodLabel({ method }: { method: keyof typeof PAYMENT_METHOD_LABEL }) {
  return <>{PAYMENT_METHOD_LABEL[method]}</>;
}

export function CategoryLabel({ category }: { category: keyof typeof EXPENSE_CATEGORY_LABEL }) {
  return <>{EXPENSE_CATEGORY_LABEL[category]}</>;
}

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "neutral",
  href,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon: LucideIcon;
  tone?: Tone;
  href?: string;
}) {
  const body = (
    <Card className={cn("h-full transition-shadow", href && "hover:shadow-md hover:ring-primary/30")}>
      <CardContent className="flex items-start gap-4">
        <span className={cn("flex size-12 shrink-0 items-center justify-center rounded-xl ring-1", TONE[tone])}>
          <Icon className="size-6" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="text-base text-muted-foreground">{label}</p>
          <p className="mt-0.5 text-2xl font-bold tracking-tight break-words text-foreground">{value}</p>
          {hint && <p className="mt-1 text-sm text-muted-foreground">{hint}</p>}
        </div>
      </CardContent>
    </Card>
  );
  return href ? (
    <Link href={href} className="block rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
      {body}
    </Link>
  ) : (
    body
  );
}

export function Section({
  title,
  description,
  action,
  children,
  className,
}: {
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Card className={className}>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle>{title}</CardTitle>
          {description && <CardDescription className="mt-1">{description}</CardDescription>}
        </div>
        {action && <div className="no-print">{action}</div>}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

export function EmptyState({ title, description, action }: { title: string; description?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed bg-muted/40 px-6 py-10 text-center">
      <Inbox className="size-10 text-muted-foreground" aria-hidden />
      <p className="text-lg font-semibold">{title}</p>
      {description && <p className="max-w-md text-base text-muted-foreground">{description}</p>}
      {action}
    </div>
  );
}

/** Daftar keterangan (label : nilai) untuk halaman detail. */
export function InfoList({ items }: { items: { label: string; value: React.ReactNode }[] }) {
  return (
    <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
      {items.map((it) => (
        <div key={it.label} className="min-w-0">
          <dt className="text-sm text-muted-foreground">{it.label}</dt>
          <dd className="mt-0.5 text-base font-medium break-words text-foreground">{it.value ?? "-"}</dd>
        </div>
      ))}
    </dl>
  );
}

export type Column<T> = {
  header: string;
  cell: (row: T) => React.ReactNode;
  className?: string;
  /** Sembunyikan di tampilan kartu (HP). */
  hideOnMobile?: boolean;
  align?: "right";
};

/**
 * Tabel di layar lebar, berubah menjadi kartu di HP agar tetap mudah dibaca.
 * Kolom pertama menjadi judul kartu.
 */
export function ResponsiveTable<T>({
  rows,
  columns,
  rowKey,
  rowHref,
  empty,
}: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string | number;
  rowHref?: (row: T) => string;
  empty?: React.ReactNode;
}) {
  if (rows.length === 0) return <>{empty ?? <EmptyState title="Belum ada data" />}</>;
  const [first, ...rest] = columns;
  return (
    <>
      <div className="hidden overflow-x-auto rounded-xl ring-1 ring-foreground/10 md:block">
        <Table>
          <TableHeader className="bg-muted/60">
            <TableRow>
              {columns.map((c) => (
                <TableHead key={c.header} className={cn(c.align === "right" && "text-right", c.className)}>
                  {c.header}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody className="bg-card">
            {rows.map((row) => (
              <TableRow key={rowKey(row)}>
                {columns.map((c, i) => (
                  <TableCell key={c.header} className={cn(c.align === "right" && "text-right", c.className)}>
                    {i === 0 && rowHref ? (
                      <Link href={rowHref(row)} className="font-semibold text-primary hover:underline">
                        {c.cell(row)}
                      </Link>
                    ) : (
                      c.cell(row)
                    )}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <ul className="flex flex-col gap-3 md:hidden">
        {rows.map((row) => {
          const href = rowHref?.(row);
          return (
            <li key={rowKey(row)} className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
              {href ? (
                <Link
                  href={href}
                  className="mb-2 flex min-h-10 items-center justify-between gap-2 rounded-lg text-lg font-semibold text-primary outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <span className="min-w-0">{first.cell(row)}</span>
                  <ChevronRight className="size-5 shrink-0" aria-hidden />
                </Link>
              ) : (
                <div className="mb-2 text-lg font-semibold text-foreground">{first.cell(row)}</div>
              )}
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
                {rest
                  .filter((c) => !c.hideOnMobile)
                  .map((c) => (
                    <div key={c.header} className="contents">
                      <dt className="text-sm text-muted-foreground">{c.header}</dt>
                      <dd className="text-right text-base break-words">{c.cell(row)}</dd>
                    </div>
                  ))}
              </dl>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** Navigasi halaman (server-side, lewat query ?halaman=). */
export function Pagination({
  page,
  total,
  pageSize,
  basePath,
  params,
}: {
  page: number;
  total: number;
  pageSize: number;
  basePath: string;
  params: Record<string, string | undefined>;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  const href = (p: number) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v) sp.set(k, v);
    sp.set("halaman", String(p));
    return `${basePath}?${sp.toString()}`;
  };
  return (
    <nav aria-label="Halaman" className="no-print mt-4 flex items-center justify-between gap-3">
      <Button asChild variant="outline" aria-disabled={page <= 1} className={cn(page <= 1 && "pointer-events-none opacity-50")}>
        <Link href={href(Math.max(1, page - 1))}>
          <ChevronLeft aria-hidden /> Sebelumnya
        </Link>
      </Button>
      <span className="text-base text-muted-foreground">
        Halaman {page} dari {pages}
      </span>
      <Button asChild variant="outline" aria-disabled={page >= pages} className={cn(page >= pages && "pointer-events-none opacity-50")}>
        <Link href={href(Math.min(pages, page + 1))}>
          Berikutnya <ChevronRight aria-hidden />
        </Link>
      </Button>
    </nav>
  );
}

/** Form filter sederhana (GET) — bekerja tanpa JavaScript. */
export function FilterBar({ children, resetHref }: { children: React.ReactNode; resetHref: string }) {
  return (
    <form method="get" className="no-print mb-5 flex flex-col gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10 sm:flex-row sm:flex-wrap sm:items-end">
      {children}
      <div className="flex gap-2">
        <Button type="submit">Cari</Button>
        <Button asChild variant="outline">
          <Link href={resetHref}>Reset</Link>
        </Button>
      </div>
    </form>
  );
}

export function FilterField({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={cn("flex flex-col gap-1.5 sm:min-w-44", className)}>
      <span className="text-base font-medium">{label}</span>
      {children}
    </label>
  );
}

/** <select> bawaan browser — besar & mudah dipakai di HP. */
export function NativeSelect({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <select
      className={cn(
        "h-11 w-full rounded-lg border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive",
        className,
      )}
      {...props}
    />
  );
}

export function Money({ value, className }: { value: number; className?: string }) {
  return <span className={cn("tabular-nums", value < 0 && "text-destructive", className)}>{formatMoney(value)}</span>;
}
