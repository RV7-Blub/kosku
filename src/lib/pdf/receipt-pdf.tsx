import "server-only";
import { Document, Image, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { formatDateTime, formatPeriod } from "../dates";
import { formatRupiah, terbilang } from "../money";
import { PAYMENT_METHOD_LABEL, receiptPurpose } from "../labels";
import { formatPhone } from "../whatsapp";
import type { ReceiptData } from "../services/payments";

type Settings = { kosName: string; address: string; phone: string; ownerName: string; receiptFooter: string };

const s = StyleSheet.create({
  page: { padding: 40, fontSize: 11, fontFamily: "Helvetica", color: "#222" },
  header: { flexDirection: "row", justifyContent: "space-between", borderBottomWidth: 2, borderBottomColor: "#333", paddingBottom: 10 },
  brand: { flexDirection: "row", gap: 10, maxWidth: 330 },
  logo: { width: 48, height: 48, borderRadius: 6, objectFit: "cover" },
  kos: { fontSize: 18, fontFamily: "Helvetica-Bold" },
  small: { fontSize: 9.5, color: "#444" },
  title: { fontSize: 18, fontFamily: "Helvetica-Bold", textAlign: "right" },
  row: { flexDirection: "row", marginBottom: 4 },
  label: { width: 120, color: "#555" },
  value: { flex: 1, fontFamily: "Helvetica-Bold" },
  amountBox: { marginTop: 14, borderWidth: 2, borderColor: "#333", borderRadius: 6, padding: 10 },
  amount: { fontSize: 22, fontFamily: "Helvetica-Bold" },
  italic: { fontFamily: "Helvetica-Oblique", fontSize: 10, marginTop: 2 },
  table: { marginTop: 14 },
  trow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 4, borderBottomWidth: 0.5, borderBottomColor: "#bbb" },
  bold: { fontFamily: "Helvetica-Bold" },
  statusFull: { marginTop: 12, padding: 8, borderWidth: 2, borderColor: "#15803d", backgroundColor: "#f0fdf4", color: "#166534", textAlign: "center", fontFamily: "Helvetica-Bold", fontSize: 13, borderRadius: 6 },
  statusPartial: { marginTop: 12, padding: 8, borderWidth: 2, borderColor: "#d97706", backgroundColor: "#fffbeb", color: "#92400e", textAlign: "center", fontFamily: "Helvetica-Bold", fontSize: 13, borderRadius: 6 },
  sign: { marginTop: 36, flexDirection: "row", justifyContent: "space-around", textAlign: "center" },
  signBox: { width: 200, alignItems: "center" },
  footer: { position: "absolute", bottom: 30, left: 40, right: 40, textAlign: "center", fontSize: 8.5, color: "#777", borderTopWidth: 0.5, borderTopColor: "#ccc", paddingTop: 6 },
  void: { position: "absolute", top: 300, left: 90, fontSize: 64, color: "#dc2626", opacity: 0.3, transform: "rotate(-15deg)", fontFamily: "Helvetica-Bold" },
});

export async function renderReceiptPdf(data: ReceiptData, settings: Settings, tz: string, logo?: Buffer | null) {
  const full = data.statusAfter === "LUNAS";
  const rows: [string, string][] = [
    ["No. Kwitansi", data.receiptNumber ?? "-"],
    ["No. Transaksi", data.transactionNumber],
    ["Tanggal bayar", formatDateTime(data.paidAt, tz)],
    ["Diterima dari", data.tenant.fullName],
    ["Kamar", data.invoice.room.number],
    [
      "Untuk pembayaran",
      receiptPurpose({ isDownPayment: data.isDownPayment, periodLabel: formatPeriod(data.invoice.period), invoiceNumber: data.invoice.number }),
    ],
    ["Cara pembayaran", PAYMENT_METHOD_LABEL[data.method]],
  ];
  const doc = (
    <Document title={`Kwitansi ${data.receiptNumber}`} author={settings.kosName} language="id">
      <Page size="A4" style={s.page}>
        {data.reversedBy && <Text style={s.void}>DIBATALKAN</Text>}
        <View style={s.header}>
          <View style={s.brand}>
            {/* eslint-disable-next-line jsx-a11y/alt-text */}
            {logo && <Image src={logo} style={s.logo} />}
            <View>
              <Text style={s.kos}>{settings.kosName}</Text>
              {settings.address ? <Text style={s.small}>{settings.address}</Text> : null}
              {settings.phone ? <Text style={s.small}>Telp/WA: {settings.phone}</Text> : null}
            </View>
          </View>
          <View>
            <Text style={s.title}>KWITANSI</Text>
            <Text style={[s.small, { textAlign: "right" }]}>
              {data.isDownPayment ? "Bukti Pembayaran DP / Uang Muka" : "Bukti Pembayaran Sewa Kos"}
            </Text>
          </View>
        </View>

        <View style={{ marginTop: 14 }}>
          {rows.map(([k, v]) => (
            <View key={k} style={s.row}>
              <Text style={s.label}>{k}</Text>
              <Text style={s.value}>: {v}</Text>
            </View>
          ))}
        </View>

        <View style={s.amountBox}>
          <Text style={s.small}>Jumlah uang diterima pada transaksi ini</Text>
          <Text style={s.amount}>{formatRupiah(data.amount)}</Text>
          <Text style={s.italic}>Terbilang: {terbilang(data.amount)}</Text>
        </View>

        <View style={s.table}>
          <View style={s.trow}>
            <Text>Total tagihan</Text>
            <Text>{formatRupiah(data.invoiceTotal)}</Text>
          </View>
          <View style={s.trow}>
            <Text>Sudah dibayar sebelumnya</Text>
            <Text>{formatRupiah(data.paidBefore)}</Text>
          </View>
          <View style={s.trow}>
            <Text>Dibayar pada transaksi ini</Text>
            <Text>{formatRupiah(data.amount)}</Text>
          </View>
          <View style={[s.trow, { borderBottomWidth: 0 }]}>
            <Text style={s.bold}>Sisa tagihan</Text>
            <Text style={s.bold}>{formatRupiah(data.balanceAfter)}</Text>
          </View>
        </View>
        <Text style={full ? s.statusFull : s.statusPartial}>
          {full ? "STATUS: LUNAS" : `STATUS: PEMBAYARAN SEBAGIAN - sisa ${formatRupiah(data.balanceAfter)} belum dibayar`}
        </Text>

        {data.notes ? <Text style={{ marginTop: 10 }}>Catatan: {data.notes}</Text> : null}
        {data.reversedBy ? (
          <Text style={{ marginTop: 6, color: "#b91c1c", fontFamily: "Helvetica-Bold" }}>
            Transaksi ini telah DIBATALKAN pada {formatDateTime(data.reversedBy.paidAt, tz)} ({data.reversedBy.transactionNumber}). Alasan:{" "}
            {data.reversedBy.notes}
          </Text>
        ) : null}

        <View style={s.sign}>
          <View style={s.signBox}>
            <Text>Penyetor,</Text>
            <View style={{ height: 56 }} />
            <Text style={s.bold}>( {data.tenant.fullName} )</Text>
            <Text style={s.small}>{formatPhone(data.tenant.phone)}</Text>
          </View>
          <View style={s.signBox}>
            <Text>Penerima,</Text>
            <View style={{ height: 56 }} />
            <Text style={s.bold}>( {settings.ownerName || data.recordedBy.name} )</Text>
            <Text style={s.small}>{settings.kosName}</Text>
          </View>
        </View>

        <View style={s.footer} fixed>
          {settings.receiptFooter ? <Text>{settings.receiptFooter}</Text> : null}
          <Text>Dicatat oleh {data.recordedBy.name}. Kwitansi ini dibuat oleh sistem dan dapat dicetak ulang tanpa mengubah transaksi.</Text>
        </View>
      </Page>
    </Document>
  );
  return renderToBuffer(doc);
}
