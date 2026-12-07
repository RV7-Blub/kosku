"use client";

import { useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, FormActions, MoneyInput, handleResult } from "@/components/app/form-bits";
import { NativeSelect } from "@/components/app/ui-bits";
import { formatPeriod } from "@/lib/dates";
import { formatRupiah } from "@/lib/money";
import { manualInvoiceSchema, type ManualInvoiceInput } from "@/lib/validation";
import { createManualInvoiceAction, suggestInvoiceAction } from "@/app/actions/invoices";

export function ManualInvoiceForm({
  tenants,
  periods,
  defaultPeriod,
  defaultTenantId,
}: {
  tenants: { id: number; label: string }[];
  periods: string[];
  defaultPeriod: string;
  defaultTenantId?: number;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const form = useForm<ManualInvoiceInput>({
    resolver: zodResolver(manualInvoiceSchema),
    defaultValues: {
      tenantId: tenants.some((t) => t.id === defaultTenantId) ? defaultTenantId : (undefined as unknown as number),
      period: defaultPeriod,
      rentAmount: undefined as unknown as number,
      dueDate: "",
      additionalCharges: 0,
      additionalChargesNote: "",
      discount: 0,
      discountNote: "",
      notes: "",
    },
  });
  const { errors } = form.formState;
  const [tenantId, period, rent, add, disc] = useWatch({
    control: form.control,
    name: ["tenantId", "period", "rentAmount", "additionalCharges", "discount"],
  });

  // Isi otomatis harga sewa & jatuh tempo sesuai penghuni dan bulan.
  useEffect(() => {
    if (!tenantId || !period) return;
    let cancelled = false;
    suggestInvoiceAction(tenantId, period).then((res) => {
      if (cancelled || !res.ok || !res.data) return;
      form.setValue("rentAmount", res.data.rentAmount, { shouldValidate: true });
      form.setValue("dueDate", res.data.dueDate, { shouldValidate: true });
    });
    return () => {
      cancelled = true;
    };
  }, [tenantId, period, form]);

  const total = (Number(rent) || 0) + (Number(add) || 0) - (Number(disc) || 0);

  const onSubmit = form.handleSubmit((values) =>
    start(async () => {
      const res = await createManualInvoiceAction(values);
      if (handleResult(res, form)) router.push(`/tagihan/${res.data.id}`);
    }),
  );

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Penghuni" htmlFor="tenantId" error={errors.tenantId?.message} required>
          <Controller
            control={form.control}
            name="tenantId"
            render={({ field }) => (
              <NativeSelect id="tenantId" value={field.value ?? ""} onChange={(e) => field.onChange(Number(e.target.value) || undefined)}>
                <option value="">Pilih penghuni...</option>
                {tenants.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </NativeSelect>
            )}
          />
        </Field>
        <Field label="Bulan tagihan" htmlFor="period" error={errors.period?.message} required>
          <NativeSelect id="period" {...form.register("period")}>
            {periods.map((p) => (
              <option key={p} value={p}>
                {formatPeriod(p)}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Harga sewa" htmlFor="rentAmount" error={errors.rentAmount?.message} required hint="Terisi otomatis dari harga sewa penghuni.">
          <Controller
            control={form.control}
            name="rentAmount"
            render={({ field }) => <MoneyInput id="rentAmount" value={field.value} onChange={(v) => field.onChange(v ?? NaN)} />}
          />
        </Field>
        <Field label="Tanggal jatuh tempo" htmlFor="dueDate" error={errors.dueDate?.message} required>
          <Input id="dueDate" type="date" {...form.register("dueDate")} />
        </Field>
        <Field label="Biaya tambahan" htmlFor="additionalCharges" error={errors.additionalCharges?.message}>
          <Controller
            control={form.control}
            name="additionalCharges"
            render={({ field }) => <MoneyInput id="additionalCharges" value={field.value} onChange={(v) => field.onChange(v ?? 0)} />}
          />
        </Field>
        <Field label="Keterangan biaya tambahan" htmlFor="additionalChargesNote" error={errors.additionalChargesNote?.message}>
          <Input id="additionalChargesNote" {...form.register("additionalChargesNote")} placeholder="Contoh: listrik tambahan AC" />
        </Field>
        <Field label="Potongan / diskon" htmlFor="discount" error={errors.discount?.message}>
          <Controller
            control={form.control}
            name="discount"
            render={({ field }) => <MoneyInput id="discount" value={field.value} onChange={(v) => field.onChange(v ?? 0)} />}
          />
        </Field>
        <Field label="Keterangan potongan" htmlFor="discountNote" error={errors.discountNote?.message}>
          <Input id="discountNote" {...form.register("discountNote")} />
        </Field>
      </div>
      <Field label="Catatan" htmlFor="notes" error={errors.notes?.message}>
        <Textarea id="notes" rows={2} {...form.register("notes")} />
      </Field>
      <div className="flex items-center justify-between rounded-xl bg-secondary p-4">
        <span className="text-lg font-semibold text-secondary-foreground">Total tagihan</span>
        <span className={total < 0 ? "text-xl font-bold text-destructive" : "text-xl font-bold"}>{formatRupiah(total)}</span>
      </div>
      <FormActions>
        <Button type="button" variant="outline" size="lg" onClick={() => router.back()} disabled={pending}>
          Batal
        </Button>
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "Menyimpan..." : "Buat tagihan"}
        </Button>
      </FormActions>
    </form>
  );
}
