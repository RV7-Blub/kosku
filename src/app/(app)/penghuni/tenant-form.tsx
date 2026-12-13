"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FormActions, MoneyInput, handleResult, newIdempotencyKey } from "@/components/app/form-bits";
import { NativeSelect } from "@/components/app/ui-bits";
import { formatRupiah } from "@/lib/money";
import { formatPeriod, periodOf } from "@/lib/dates";
import { PAYMENT_METHOD_LABEL } from "@/lib/labels";
import {
  tenantCreateSchema,
  tenantUpdateSchema,
  type TenantCreateInput,
  type TenantUpdateInput,
} from "@/lib/validation";
import { createTenantAction, updateTenantAction } from "@/app/actions/tenants";

type RoomOption = { id: number; number: string; name: string | null; monthlyRent: number };

const DUE_DAYS = Array.from({ length: 28 }, (_, i) => i + 1);

function CommonFields({
  form,
}: {
  form: ReturnType<typeof useForm<TenantCreateInput>> | ReturnType<typeof useForm<TenantUpdateInput>>;
}) {
  // Kedua skema berbagi kolom-kolom ini.
  const f = form as unknown as ReturnType<typeof useForm<TenantUpdateInput>>;
  const { errors } = f.formState;
  return (
    <>
      <Field label="Nama lengkap" htmlFor="fullName" error={errors.fullName?.message} required>
        <Input id="fullName" autoComplete="off" {...f.register("fullName")} aria-invalid={!!errors.fullName} />
      </Field>
      <Field label="Nomor HP / WhatsApp" htmlFor="phone" error={errors.phone?.message} required hint="Contoh: 0812 3456 7890">
        <Input id="phone" type="tel" inputMode="tel" autoComplete="off" {...f.register("phone")} aria-invalid={!!errors.phone} />
      </Field>
      <Field label="Tanggal jatuh tempo setiap bulan" htmlFor="dueDay" error={errors.dueDay?.message} required hint="Tanggal 1–28.">
        <Controller
          control={f.control}
          name="dueDay"
          render={({ field }) => (
            <NativeSelect id="dueDay" value={field.value} onChange={(e) => field.onChange(Number(e.target.value))}>
              {DUE_DAYS.map((d) => (
                <option key={d} value={d}>
                  Tanggal {d}
                </option>
              ))}
            </NativeSelect>
          )}
        />
      </Field>
      <Field label="Deposit / uang jaminan" htmlFor="deposit" error={errors.deposit?.message}>
        <Controller
          control={f.control}
          name="deposit"
          render={({ field }) => <MoneyInput id="deposit" value={field.value} onChange={field.onChange} invalid={!!errors.deposit} />}
        />
      </Field>
      <Field label="Nama kontak darurat" htmlFor="emergencyContactName" error={errors.emergencyContactName?.message}>
        <Input id="emergencyContactName" {...f.register("emergencyContactName")} placeholder="Contoh: Ibu Siti (orang tua)" />
      </Field>
      <Field label="Nomor HP kontak darurat" htmlFor="emergencyContactPhone" error={errors.emergencyContactPhone?.message}>
        <Input id="emergencyContactPhone" type="tel" inputMode="tel" {...f.register("emergencyContactPhone")} />
      </Field>
    </>
  );
}

export function TenantCreateForm({
  rooms,
  defaultRoomId,
  defaultDueDay,
  today,
  nowTime,
}: {
  rooms: RoomOption[];
  defaultRoomId?: number;
  defaultDueDay: number;
  today: string;
  nowTime: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  // Kunci unik DP per pengisian form: klik ganda tidak mencatat DP dua kali.
  const [dpKey] = useState(() => newIdempotencyKey());
  const initialRoom = rooms.find((r) => r.id === defaultRoomId);
  const form = useForm<TenantCreateInput>({
    resolver: zodResolver(tenantCreateSchema),
    defaultValues: {
      fullName: "",
      phone: "",
      roomId: initialRoom?.id ?? (undefined as unknown as number),
      moveInDate: today,
      monthlyRent: initialRoom?.monthlyRent ?? (undefined as unknown as number),
      dueDay: defaultDueDay,
      deposit: null,
      emergencyContactName: "",
      emergencyContactPhone: "",
      notes: "",
      downPayment: null,
    },
  });
  const { errors } = form.formState;
  const withDp = !!useWatch({ control: form.control, name: "downPayment" });
  const moveInDate = useWatch({ control: form.control, name: "moveInDate" });
  const monthlyRent = useWatch({ control: form.control, name: "monthlyRent" });
  const dpErrors = errors.downPayment;

  const toggleDp = (on: boolean) =>
    form.setValue(
      "downPayment",
      on
        ? {
            amount: undefined as unknown as number,
            method: "TRANSFER",
            paidDate: today,
            paidTime: nowTime,
            notes: "",
            idempotencyKey: dpKey,
          }
        : null,
      { shouldValidate: false },
    );

  const onSubmit = form.handleSubmit((values) =>
    start(async () => {
      const res = await createTenantAction(values);
      if (handleResult(res, form)) router.push(`/penghuni/${res.data.id}`);
    }),
  );

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Kamar" htmlFor="roomId" error={errors.roomId?.message} required hint={rooms.length === 0 ? "Tidak ada kamar kosong." : "Hanya kamar kosong yang ditampilkan."}>
          <Controller
            control={form.control}
            name="roomId"
            render={({ field }) => (
              <NativeSelect
                id="roomId"
                value={field.value ?? ""}
                aria-invalid={!!errors.roomId}
                onChange={(e) => {
                  const id = Number(e.target.value);
                  field.onChange(id || undefined);
                  const room = rooms.find((r) => r.id === id);
                  if (room) form.setValue("monthlyRent", room.monthlyRent, { shouldValidate: true });
                }}
              >
                <option value="">Pilih kamar...</option>
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    Kamar {r.number}
                    {r.name ? ` · ${r.name}` : ""} · {formatRupiah(r.monthlyRent)}
                  </option>
                ))}
              </NativeSelect>
            )}
          />
        </Field>
        <Field label="Tanggal masuk" htmlFor="moveInDate" error={errors.moveInDate?.message} required>
          <Input id="moveInDate" type="date" {...form.register("moveInDate")} />
        </Field>
        <Field label="Harga sewa per bulan" htmlFor="monthlyRent" error={errors.monthlyRent?.message} required hint="Otomatis diisi dari harga kamar, boleh diubah.">
          <Controller
            control={form.control}
            name="monthlyRent"
            render={({ field }) => (
              <MoneyInput id="monthlyRent" value={field.value} onChange={(v) => field.onChange(v ?? NaN)} invalid={!!errors.monthlyRent} />
            )}
          />
        </Field>
        <CommonFields form={form} />
      </div>
      <Field label="Catatan" htmlFor="notes" error={errors.notes?.message}>
        <Textarea id="notes" rows={3} {...form.register("notes")} />
      </Field>

      <section className="flex flex-col gap-4 rounded-xl border p-4">
        <label className="flex cursor-pointer items-start gap-3 text-base">
          <Checkbox className="mt-1" checked={withDp} onCheckedChange={(c) => toggleDp(c === true)} />
          <span>
            <span className="font-semibold">Penghuni sudah membayar DP / uang muka</span>
            <span className="block text-sm text-muted-foreground">
              DP dicatat sebagai pembayaran tagihan bulan pertama
              {moveInDate && /^\d{4}-\d{2}/.test(moveInDate) ? ` (${formatPeriod(periodOf(moveInDate))})` : ""}, dengan
              tanggal bayar sesuai tanggal DP diterima, jadi masuk laporan bulan DP diterima. Bukan uang jaminan: untuk uang
              jaminan pakai kolom Deposit di atas.
            </span>
          </span>
        </label>
        {withDp && (
          <div className="grid gap-5 sm:grid-cols-2">
            <Field
              label="Jumlah DP"
              htmlFor="dpAmount"
              error={dpErrors?.amount?.message}
              required
              hint={Number(monthlyRent) > 0 ? `Maksimal sewa bulan pertama (${formatRupiah(Number(monthlyRent))}).` : undefined}
            >
              <Controller
                control={form.control}
                name="downPayment.amount"
                render={({ field }) => (
                  <MoneyInput id="dpAmount" value={field.value} onChange={(v) => field.onChange(v ?? NaN)} invalid={!!dpErrors?.amount} />
                )}
              />
            </Field>
            <Field label="Cara pembayaran DP" htmlFor="dpMethod" error={dpErrors?.method?.message} required>
              <NativeSelect id="dpMethod" {...form.register("downPayment.method")}>
                {Object.entries(PAYMENT_METHOD_LABEL).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Tanggal DP diterima" htmlFor="dpDate" error={dpErrors?.paidDate?.message} required hint="Tidak boleh setelah tanggal masuk.">
              <Input id="dpDate" type="date" max={today} {...form.register("downPayment.paidDate")} />
            </Field>
            <Field label="Jam DP diterima" htmlFor="dpTime" error={dpErrors?.paidTime?.message} required>
              <Input id="dpTime" type="time" {...form.register("downPayment.paidTime")} />
            </Field>
            <Field label="Catatan DP" htmlFor="dpNotes" error={dpErrors?.notes?.message} className="sm:col-span-2">
              <Input id="dpNotes" {...form.register("downPayment.notes")} placeholder="Contoh: transfer BCA a.n. orang tua" />
            </Field>
          </div>
        )}
      </section>

      <FormActions>
        <Button type="button" variant="outline" size="lg" onClick={() => router.back()} disabled={pending}>
          Batal
        </Button>
        <Button type="submit" size="lg" disabled={pending || rooms.length === 0}>
          {pending ? "Menyimpan..." : "Simpan penghuni"}
        </Button>
      </FormActions>
    </form>
  );
}

export function TenantEditForm({ tenantId, defaults }: { tenantId: number; defaults: TenantUpdateInput }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const form = useForm<TenantUpdateInput>({ resolver: zodResolver(tenantUpdateSchema), defaultValues: defaults });
  const { errors } = form.formState;
  const onSubmit = form.handleSubmit((values) =>
    start(async () => {
      const res = await updateTenantAction(tenantId, values);
      if (handleResult(res, form)) router.push(`/penghuni/${tenantId}`);
    }),
  );
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
      <div className="grid gap-5 sm:grid-cols-2">
        <CommonFields form={form} />
      </div>
      <Field label="Catatan" htmlFor="notes" error={errors.notes?.message}>
        <Textarea id="notes" rows={3} {...form.register("notes")} />
      </Field>
      <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">
        Untuk mengubah harga sewa, pindah kamar, atau mencatat penghuni keluar, gunakan tombol di halaman detail penghuni.
      </p>
      <FormActions>
        <Button type="button" variant="outline" size="lg" onClick={() => router.back()} disabled={pending}>
          Batal
        </Button>
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "Menyimpan..." : "Simpan perubahan"}
        </Button>
      </FormActions>
    </form>
  );
}
