import "server-only";
import { Document, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { formatDate, formatDateTime, formatPeriod } from "../dates";
import { formatRupiah } from "../money";
import { EXPENSE_CATEGORY_LABEL, INVOICE_STATUS_LABEL, PAYMENT_METHOD_LABEL, paymentKindLabel, ROOM_STATUS_LABEL, type ExpenseCategoryValue } from "../labels";
import type { Report } from "../services/reports";

const s = StyleSheet.create({
  page: { padding: 32, paddingBottom: 48, fontSize: 9.5, fontFamily: "Helvetica", color: "#222" },
  h1: { fontSize: 16, fontFamily: "Helvetica-Bold" },
  h2: { fontSize: 12, fontFamily: "Helvetica-Bold", marginTop: 14, marginBottom: 6 },
  muted: { color: "#666" },
  cards: { flexDirection: "row", gap: 8, marginTop: 12 },
  card: { flex: 1, borderWidth: 1, borderColor: "#ccc", borderRadius: 4, padding: 8 },
  cardValue: { fontSize: 12.5, fontFamily: "Helvetica-Bold", marginTop: 2 },
  th: { flexDirection: "row", backgroundColor: "#f3eef0", borderBottomWidth: 1, borderBottomColor: "#999", paddingVertical: 4, fontFamily: "Helvetica-Bold" },
  tr: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: "#ddd", paddingVertical: 3 },
  cell: { paddingHorizontal: 3 },
  right: { textAlign: "right" },
  note: { marginTop: 8, padding: 6, backgroundColor: "#f6f6f6", fontSize: 8.5 },
  footer: { position: "absolute", bottom: 20, left: 32, right: 32, flexDirection: "row", justifyContent: "space-between", fontSize: 8, color: "#888" },
});

type Col<T> = { h: string; w: number; v: (r: T) => string; right?: boolean };

function Table<T>({ rows, cols, empty }: { rows: T[]; cols: Col<T>[]; empty: string }) {
  if (rows.length === 0) return <Text style={s.muted}>{empty}</Text>;
  return (
    <View>
      <View style={s.th} fixed>
        {cols.map((c) => (
          <Text key={c.h} style={[s.cell, { width: `${c.w}%` }, c.right ? s.right : {}]}>
            {c.h}
          </Text>
        ))}
      </View>
      {rows.map((r, i) => (
        <View key={i} style={s.tr} wrap={false}>
          {cols.map((c) => (
            <Text key={c.h} style={[s.cell, { width: `${c.w}%` }, c.right ? s.right : {}]}>
              {c.v(r)}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}

export async function renderReportPdf(r: Report, kosName: string, tz: string) {
  const doc = (
    <Document title={`Laporan ${kosName} ${r.range.label}`} author={kosName} language="id">
      <Page size="A4" style={s.page}>
        <Text style={s.h1}>Laporan Keuangan {kosName}</Text>
        <Text style={s.muted}>
          Periode: {r.range.label} ({formatDate(r.range.from)} – {formatDate(r.range.to)}) · Dibuat {formatDateTime(r.generatedAt, tz)}
        </Text>

        <View style={s.cards}>
          <View style={s.card}>
            <Text>Pemasukan (diterima)</Text>
            <Text style={s.cardValue}>{formatRupiah(r.summary.income)}</Text>
          </View>
          <View style={s.card}>
            <Text>Pengeluaran</Text>
            <Text style={s.cardValue}>{formatRupiah(r.summary.expenses)}</Text>
          </View>
          <View style={s.card}>
            <Text>Arus kas bersih</Text>
            <Text style={s.cardValue}>{formatRupiah(r.summary.net)}</Text>
          </View>
          <View style={s.card}>
            <Text>Piutang (belum dibayar)</Text>
            <Text style={s.cardValue}>{formatRupiah(r.summary.outstanding)}</Text>
          </View>
        </View>
        <Text style={s.note}>
          Pemasukan = uang yang benar-benar diterima pada periode ini (pembatalan mengurangi pemasukan pada tanggal pembatalan). Tagihan
          yang belum dibayar adalah piutang, bukan pemasukan. Pemasukan kotor {formatRupiah(r.summary.grossReceived)}, pembatalan{" "}
          {formatRupiah(r.summary.reversals)}. Total ditagihkan untuk bulan di periode ini {formatRupiah(r.summary.billedInPeriods)}.
        </Text>

        {r.monthly.length > 1 && (
          <>
            <Text style={s.h2}>Ringkasan per Bulan</Text>
            <Table
              rows={r.monthly}
              empty="-"
              cols={[
                { h: "Bulan", w: 34, v: (m) => formatPeriod(m.period) },
                { h: "Pemasukan", w: 22, v: (m) => formatRupiah(m.income), right: true },
                { h: "Pengeluaran", w: 22, v: (m) => formatRupiah(m.expenses), right: true },
                { h: "Bersih", w: 22, v: (m) => formatRupiah(m.net), right: true },
              ]}
            />
          </>
        )}

        <Text style={s.h2}>Pengeluaran per Kategori</Text>
        <Table
          rows={r.expensesByCategory}
          empty="Tidak ada pengeluaran."
          cols={[
            { h: "Kategori", w: 60, v: (c) => EXPENSE_CATEGORY_LABEL[c.category as ExpenseCategoryValue] },
            { h: "Jumlah", w: 40, v: (c) => formatRupiah(c.amount), right: true },
          ]}
        />

        <Text style={s.h2}>Riwayat Pembayaran ({r.payments.length})</Text>
        <Table
          rows={r.payments}
          empty="Tidak ada pembayaran."
          cols={[
            { h: "Tanggal", w: 20, v: (p) => formatDateTime(p.paidAt, tz) },
            { h: "Penghuni", w: 22, v: (p) => p.tenant.fullName },
            { h: "Kamar", w: 8, v: (p) => p.invoice.room.number },
            { h: "Periode", w: 14, v: (p) => formatPeriod(p.invoice.period) },
            { h: "Cara", w: 10, v: (p) => PAYMENT_METHOD_LABEL[p.method] },
            { h: "No. Kwitansi", w: 12, v: (p) => (p.kind === "PEMBATALAN" ? paymentKindLabel(p) : `${p.receiptNumber ?? ""}${p.isDownPayment ? " (DP)" : ""}`) },
            { h: "Jumlah", w: 14, v: (p) => formatRupiah(p.amount), right: true },
          ]}
        />

        <Text style={s.h2}>Riwayat Pengeluaran ({r.expenses.length})</Text>
        <Table
          rows={r.expenses}
          empty="Tidak ada pengeluaran."
          cols={[
            { h: "Tanggal", w: 16, v: (e) => formatDate(e.date) },
            { h: "Kategori", w: 16, v: (e) => EXPENSE_CATEGORY_LABEL[e.category] },
            { h: "Keterangan", w: 44, v: (e) => e.description },
            { h: "Jumlah", w: 24, v: (e) => formatRupiah(e.amount), right: true },
          ]}
        />

        <Text style={s.h2}>Tagihan Belum Lunas / Piutang ({r.outstanding.length})</Text>
        <Table
          rows={r.outstanding}
          empty="Tidak ada piutang."
          cols={[
            { h: "Penghuni", w: 26, v: (i) => i.tenant.fullName },
            { h: "Kamar", w: 8, v: (i) => i.room.number },
            { h: "Periode", w: 16, v: (i) => formatPeriod(i.period) },
            { h: "Jatuh tempo", w: 16, v: (i) => formatDate(i.dueDate) },
            { h: "Status", w: 16, v: (i) => INVOICE_STATUS_LABEL[i.displayStatus] },
            { h: "Sisa", w: 18, v: (i) => formatRupiah(i.outstanding), right: true },
          ]}
        />

        <Text style={s.h2}>Hunian Kamar (saat ini) — tingkat hunian {r.occupancy.rate}%</Text>
        <Table
          rows={r.occupancy.rooms}
          empty="Belum ada kamar."
          cols={[
            { h: "Kamar", w: 15, v: (room) => room.number },
            { h: "Status", w: 25, v: (room) => ROOM_STATUS_LABEL[room.status] },
            { h: "Penghuni", w: 40, v: (room) => room.currentTenants[0]?.fullName ?? "-" },
            { h: "Harga", w: 20, v: (room) => formatRupiah(room.monthlyRent), right: true },
          ]}
        />

        <Text style={s.h2}>Riwayat Penghuni</Text>
        <Table
          rows={[
            ...r.tenantsMovedIn.map((t) => ({ name: t.fullName, room: t.occupancies[0]?.room.number ?? "-", what: "Masuk", date: formatDate(t.moveInDate) })),
            ...r.tenantsMovedOut.map((t) => ({ name: t.fullName, room: t.occupancies[0]?.room.number ?? "-", what: "Keluar", date: formatDate(t.moveOutDate) })),
          ]}
          empty="Tidak ada penghuni masuk/keluar pada periode ini."
          cols={[
            { h: "Penghuni", w: 40, v: (x) => x.name },
            { h: "Kamar", w: 15, v: (x) => x.room },
            { h: "Kejadian", w: 20, v: (x) => x.what },
            { h: "Tanggal", w: 25, v: (x) => x.date },
          ]}
        />

        <View style={s.footer} fixed>
          <Text>{kosName} — Laporan {r.range.label}</Text>
          <Text render={({ pageNumber, totalPages }) => `Halaman ${pageNumber} dari ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
  return renderToBuffer(doc);
}
