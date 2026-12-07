"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, MoneyInput, handleResult } from "@/components/app/form-bits";
import { formatRupiah } from "@/lib/money";
import { invoiceAdjustSchema, type InvoiceAdjustInput } from "@/lib/validation";
import { adjustInvoiceAction } from "@/app/actions/invoices";

export function AdjustInvoiceDialog({
  invoiceId,
  rentAmount,
  amountPaid,
  defaults,
}: {
  invoiceId: number;
  rentAmount: number;
  amountPaid: number;
  defaults: InvoiceAdjustInput;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const form = useForm<InvoiceAdjustInput>({ resolver: zodResolver(invoiceAdjustSchema), defaultValues: defaults });
  const { errors } = form.formState;
  const [add, disc] = useWatch({ control: form.control, name: ["additionalCharges", "discount"] });
  const total = rentAmount + (Number(add) || 0) - (Number(disc) || 0);

  const onSubmit = form.handleSubmit((values) =>
    start(async () => {
      const res = await adjustInvoiceAction(invoiceId, values);
      if (handleResult(res, form)) {
        setOpen(false);
        router.refresh();
      }
    }),
  );

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="lg">
          <Pencil aria-hidden /> Ubah biaya
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Ubah Biaya Tambahan / Potongan</DialogTitle>
          <DialogDescription>
            Harga sewa {formatRupiah(rentAmount)} tetap. Perubahan dicatat di riwayat aktivitas.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
          <Field label="Biaya tambahan" htmlFor="adj-add" error={errors.additionalCharges?.message}>
            <Controller
              control={form.control}
              name="additionalCharges"
              render={({ field }) => <MoneyInput id="adj-add" value={field.value} onChange={(v) => field.onChange(v ?? 0)} />}
            />
          </Field>
          <Field label="Keterangan biaya tambahan" htmlFor="adj-add-note" error={errors.additionalChargesNote?.message}>
            <Input id="adj-add-note" {...form.register("additionalChargesNote")} />
          </Field>
          <Field label="Potongan" htmlFor="adj-disc" error={errors.discount?.message}>
            <Controller
              control={form.control}
              name="discount"
              render={({ field }) => <MoneyInput id="adj-disc" value={field.value} onChange={(v) => field.onChange(v ?? 0)} />}
            />
          </Field>
          <Field label="Keterangan potongan" htmlFor="adj-disc-note" error={errors.discountNote?.message}>
            <Input id="adj-disc-note" {...form.register("discountNote")} />
          </Field>
          <Field label="Catatan" htmlFor="adj-notes" error={errors.notes?.message}>
            <Input id="adj-notes" {...form.register("notes")} />
          </Field>
          <div className="rounded-xl bg-secondary p-3">
            <p className="flex justify-between text-lg font-semibold">
              <span>Total baru</span> <span>{formatRupiah(total)}</span>
            </p>
            {total < amountPaid && (
              <p className="mt-1 text-sm font-medium text-destructive">
                Total baru lebih kecil dari yang sudah dibayar ({formatRupiah(amountPaid)}).
              </p>
            )}
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" size="lg" onClick={() => setOpen(false)} disabled={pending}>
              Batal
            </Button>
            <Button type="submit" size="lg" disabled={pending}>
              {pending ? "Menyimpan..." : "Simpan"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
