"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Banknote, CreditCard, HandCoins, MoreHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FormActions, MoneyInput, handleResult, newIdempotencyKey } from "@/components/app/form-bits";
import { formatRupiah } from "@/lib/money";
import { paymentSchema, type PaymentInput } from "@/lib/validation";
import { recordPaymentAction } from "@/app/actions/payments";

const METHODS = [
  { value: "TUNAI", label: "Tunai", icon: Banknote },
  { value: "TRANSFER", label: "Transfer bank", icon: CreditCard },
  { value: "LAINNYA", label: "Lainnya", icon: MoreHorizontal },
] as const;

export function PaymentForm({
  invoiceId,
  balance,
  today,
  nowTime,
}: {
  invoiceId: number;
  balance: number;
  today: string;
  nowTime: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  // Kunci unik per pengisian form: klik ganda / jaringan mengulang tidak membuat transaksi kedua.
  const [idempotencyKey] = useState(() => newIdempotencyKey());
  const [submitted, setSubmitted] = useState(false);
  const form = useForm<PaymentInput>({
    resolver: zodResolver(paymentSchema),
    defaultValues: {
      invoiceId,
      amount: undefined as unknown as number,
      method: "TUNAI",
      paidDate: today,
      paidTime: nowTime,
      notes: "",
      isDownPayment: false,
      idempotencyKey,
    },
  });
  const { errors } = form.formState;
  const amount = useWatch({ control: form.control, name: "amount" });
  const remaining = balance - (Number(amount) || 0);

  const onSubmit = form.handleSubmit((values) => {
    if (values.amount > balance) {
      form.setError("amount", { message: `Melebihi sisa tagihan (${formatRupiah(balance)}).` });
      return;
    }
    start(async () => {
      const res = await recordPaymentAction({ ...values, idempotencyKey });
      if (handleResult(res, form)) {
        setSubmitted(true);
        toast.success(
          res.data.duplicate
            ? "Pembayaran ini sudah tercatat sebelumnya (tidak dicatat dua kali)."
            : remaining <= 0
              ? "Pembayaran dicatat. Tagihan LUNAS."
              : `Pembayaran sebagian dicatat. Sisa ${formatRupiah(remaining)}.`,
        );
        router.push(`/pembayaran/${res.data.paymentId}?baru=1`);
      }
    });
  });

  const busy = pending || submitted;

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
      <Field label="Jumlah uang yang diterima" htmlFor="amount" error={errors.amount?.message} required>
        <Controller
          control={form.control}
          name="amount"
          render={({ field }) => (
            <MoneyInput id="amount" value={field.value} onChange={(v) => field.onChange(v ?? NaN)} invalid={!!errors.amount} disabled={busy} />
          )}
        />
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" onClick={() => form.setValue("amount", balance, { shouldValidate: true })} disabled={busy}>
            Bayar lunas ({formatRupiah(balance)})
          </Button>
        </div>
      </Field>

      {Number(amount) > 0 && (
        <div
          className={cn(
            "rounded-xl p-4 text-base ring-1",
            remaining < 0
              ? "bg-danger-soft text-destructive ring-destructive/20"
              : remaining === 0
                ? "bg-success-soft text-success ring-success/20"
                : "bg-warning-soft text-warning ring-warning/25",
          )}
        >
          {remaining < 0 ? (
            <p className="font-semibold">Jumlah melebihi sisa tagihan sebesar {formatRupiah(-remaining)}.</p>
          ) : remaining === 0 ? (
            <p className="font-semibold">Tagihan akan menjadi LUNAS.</p>
          ) : (
            <p className="font-semibold">
              Ini pembayaran SEBAGIAN. Sisa setelah pembayaran: {formatRupiah(remaining)}.
            </p>
          )}
        </div>
      )}

      <Field label="Cara pembayaran" error={errors.method?.message} required>
        <Controller
          control={form.control}
          name="method"
          render={({ field }) => (
            <div role="radiogroup" aria-label="Cara pembayaran" className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {METHODS.map((m) => {
                const Icon = m.icon;
                const active = field.value === m.value;
                return (
                  <button
                    key={m.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    disabled={busy}
                    onClick={() => field.onChange(m.value)}
                    className={cn(
                      "flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 px-4 text-base font-semibold transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                      active ? "border-primary bg-secondary text-secondary-foreground" : "border-border bg-card hover:bg-muted",
                    )}
                  >
                    <Icon className="size-5" aria-hidden /> {m.label}
                  </button>
                );
              })}
            </div>
          )}
        />
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Tanggal diterima" htmlFor="paidDate" error={errors.paidDate?.message} required>
          <Input id="paidDate" type="date" max={today} disabled={busy} {...form.register("paidDate")} />
        </Field>
        <Field label="Jam diterima" htmlFor="paidTime" error={errors.paidTime?.message} required>
          <Input id="paidTime" type="time" disabled={busy} {...form.register("paidTime")} />
        </Field>
      </div>
      <Field label="Catatan" htmlFor="notes" error={errors.notes?.message}>
        <Textarea id="notes" rows={2} disabled={busy} {...form.register("notes")} placeholder="Contoh: transfer BCA a.n. orang tua" />
      </Field>
      <Controller
        control={form.control}
        name="isDownPayment"
        render={({ field }) => (
          <label className="flex cursor-pointer items-start gap-3 text-base">
            <Checkbox className="mt-1" checked={!!field.value} disabled={busy} onCheckedChange={(c) => field.onChange(c === true)} />
            <span>
              <span className="font-semibold">Ini DP / uang muka</span>
              <span className="block text-sm text-muted-foreground">
                Centang bila uang ini diterima sebelum penghuni masuk. Kwitansi dan laporan akan menandainya sebagai DP.
              </span>
            </span>
          </label>
        )}
      />

      <FormActions>
        <Button type="button" variant="outline" size="lg" onClick={() => router.back()} disabled={busy}>
          Batal
        </Button>
        <Button type="submit" size="lg" disabled={busy || remaining < 0}>
          <HandCoins aria-hidden />
          {busy ? "Menyimpan pembayaran..." : "Simpan pembayaran"}
        </Button>
      </FormActions>
    </form>
  );
}
