"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, FormActions, MoneyInput, handleResult } from "@/components/app/form-bits";
import { NativeSelect } from "@/components/app/ui-bits";
import { roomSchema, type RoomInput } from "@/lib/validation";
import { ROOM_STATUS_LABEL } from "@/lib/labels";
import { createRoomAction, updateRoomAction } from "@/app/actions/rooms";

export function RoomForm({ roomId, defaults, occupied }: { roomId?: number; defaults?: RoomInput; occupied?: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const form = useForm<RoomInput>({
    resolver: zodResolver(roomSchema),
    defaultValues: defaults ?? { number: "", name: "", monthlyRent: undefined as unknown as number, status: "KOSONG", description: "", notes: "" },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) =>
    start(async () => {
      const res = roomId ? await updateRoomAction(roomId, values) : await createRoomAction(values);
      if (handleResult(res, form)) router.push(`/kamar/${res.data.id}`);
    }),
  );

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Nomor kamar" htmlFor="number" error={errors.number?.message} required hint="Contoh: 101, A1">
          <Input id="number" {...form.register("number")} aria-invalid={!!errors.number} />
        </Field>
        <Field label="Nama kamar" htmlFor="name" error={errors.name?.message} hint="Contoh: Kamar depan, AC">
          <Input id="name" {...form.register("name")} />
        </Field>
        <Field label="Harga sewa per bulan" htmlFor="monthlyRent" error={errors.monthlyRent?.message} required hint="Harga standar kamar ini.">
          <Controller
            control={form.control}
            name="monthlyRent"
            render={({ field }) => (
              <MoneyInput id="monthlyRent" value={field.value} onChange={(v) => field.onChange(v ?? NaN)} invalid={!!errors.monthlyRent} />
            )}
          />
        </Field>
        <Field
          label="Status kamar"
          htmlFor="status"
          error={errors.status?.message}
          required
          hint={occupied ? "Kamar sedang ditempati, jadi statusnya otomatis 'Terisi'." : "'Terisi' diatur otomatis saat penghuni masuk."}
        >
          <NativeSelect id="status" {...form.register("status")} disabled={occupied}>
            {occupied && <option value="TERISI">{ROOM_STATUS_LABEL.TERISI}</option>}
            <option value="KOSONG">{ROOM_STATUS_LABEL.KOSONG}</option>
            <option value="PERBAIKAN">{ROOM_STATUS_LABEL.PERBAIKAN}</option>
            <option value="TIDAK_TERSEDIA">{ROOM_STATUS_LABEL.TIDAK_TERSEDIA}</option>
          </NativeSelect>
        </Field>
      </div>
      <Field label="Deskripsi / fasilitas" htmlFor="description" error={errors.description?.message}>
        <Textarea id="description" rows={3} {...form.register("description")} placeholder="Contoh: AC, kamar mandi dalam, lemari" />
      </Field>
      <Field label="Catatan" htmlFor="notes" error={errors.notes?.message}>
        <Textarea id="notes" rows={2} {...form.register("notes")} />
      </Field>
      <FormActions>
        <Button type="button" variant="outline" size="lg" onClick={() => router.back()} disabled={pending}>
          Batal
        </Button>
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "Menyimpan..." : "Simpan kamar"}
        </Button>
      </FormActions>
    </form>
  );
}
