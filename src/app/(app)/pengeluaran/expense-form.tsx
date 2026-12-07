"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Paperclip } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FormActions, MoneyInput, handleResult } from "@/components/app/form-bits";
import { NativeSelect } from "@/components/app/ui-bits";
import { EXPENSE_CATEGORY_LABEL, PAYMENT_METHOD_LABEL } from "@/lib/labels";
import {
  expenseSchema,
  expenseUpdateSchema,
  type ExpenseInput,
  type ExpenseUpdateInput,
} from "@/lib/validation";
import { createExpenseAction, updateExpenseAction } from "@/app/actions/expenses";

const MAX_BYTES = 3 * 1024 * 1024;

export function ExpenseForm({
  expenseId,
  defaults,
  currentAttachment,
}: {
  expenseId?: number;
  defaults: ExpenseInput;
  currentAttachment?: string | null;
}) {
  const router = useRouter();
  const editing = !!expenseId;
  const [pending, start] = useTransition();
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [removeAttachment, setRemoveAttachment] = useState(false);
  const form = useForm<ExpenseUpdateInput>({
    resolver: zodResolver(editing ? expenseUpdateSchema : (expenseSchema as unknown as typeof expenseUpdateSchema)),
    defaultValues: { ...defaults, correctionReason: "" },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    if (file && file.size > MAX_BYTES) {
      setFileError("Ukuran berkas maksimal 3 MB.");
      return;
    }
    setFileError(null);
    const fd = new FormData();
    const payload = editing ? values : { ...values, correctionReason: undefined };
    fd.set("data", JSON.stringify(payload));
    if (file) fd.set("attachment", file);
    if (removeAttachment) fd.set("removeAttachment", "1");
    start(async () => {
      const res = editing ? await updateExpenseAction(expenseId!, fd) : await createExpenseAction(fd);
      if (handleResult(res, form)) router.push(`/pengeluaran/${res.data.id}`);
    });
  });

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Tanggal" htmlFor="date" error={errors.date?.message} required>
          <Input id="date" type="date" {...form.register("date")} />
        </Field>
        <Field label="Kategori" htmlFor="category" error={errors.category?.message} required>
          <NativeSelect id="category" {...form.register("category")}>
            {Object.entries(EXPENSE_CATEGORY_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Keterangan" htmlFor="description" error={errors.description?.message} required className="sm:col-span-2">
          <Input id="description" {...form.register("description")} placeholder="Contoh: Token listrik bulan Desember" />
        </Field>
        <Field label="Jumlah" htmlFor="amount" error={errors.amount?.message} required>
          <Controller
            control={form.control}
            name="amount"
            render={({ field }) => (
              <MoneyInput id="amount" value={field.value} onChange={(v) => field.onChange(v ?? NaN)} invalid={!!errors.amount} />
            )}
          />
        </Field>
        <Field label="Cara bayar" htmlFor="method" error={errors.method?.message} required>
          <NativeSelect id="method" {...form.register("method")}>
            {Object.entries(PAYMENT_METHOD_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </NativeSelect>
        </Field>
      </div>
      <Field label="Catatan" htmlFor="notes" error={errors.notes?.message}>
        <Textarea id="notes" rows={2} {...form.register("notes")} />
      </Field>
      <Field label="Foto / berkas struk" htmlFor="attachment" error={fileError ?? undefined} hint="JPG, PNG, WEBP, atau PDF. Maksimal 3 MB.">
        {currentAttachment && !removeAttachment && (
          <p className="flex items-center gap-2 text-base">
            <Paperclip className="size-4" aria-hidden /> Lampiran sekarang: {currentAttachment}
          </p>
        )}
        <Input
          id="attachment"
          type="file"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          accept="image/jpeg,image/png,image/webp,application/pdf"
          className="h-auto py-2 file:mr-3 file:h-9 file:rounded-md file:bg-secondary file:px-3 file:text-secondary-foreground"
        />
        {currentAttachment && (
          <label className="flex items-center gap-2 text-base">
            <Checkbox checked={removeAttachment} onCheckedChange={(c) => setRemoveAttachment(c === true)} /> Hapus lampiran sekarang
          </label>
        )}
      </Field>
      {editing && (
        <Field
          label="Alasan koreksi"
          htmlFor="correctionReason"
          error={errors.correctionReason?.message}
          required
          hint="Nilai sebelum dan sesudah koreksi disimpan di riwayat aktivitas."
        >
          <Textarea id="correctionReason" rows={2} {...form.register("correctionReason")} placeholder="Contoh: salah ketik nominal" />
        </Field>
      )}
      <FormActions>
        <Button type="button" variant="outline" size="lg" onClick={() => router.back()} disabled={pending}>
          Batal
        </Button>
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "Menyimpan..." : editing ? "Simpan koreksi" : "Simpan pengeluaran"}
        </Button>
      </FormActions>
    </form>
  );
}
