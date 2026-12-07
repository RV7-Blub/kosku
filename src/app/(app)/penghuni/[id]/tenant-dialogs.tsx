"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { ArrowRightLeft, BadgeDollarSign, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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
import { NativeSelect } from "@/components/app/ui-bits";
import { formatRupiah } from "@/lib/money";
import { formatPeriod } from "@/lib/dates";
import {
  moveOutSchema,
  rentChangeSchema,
  roomTransferSchema,
  type MoveOutInput,
  type RentChangeInput,
  type RoomTransferInput,
} from "@/lib/validation";
import { changeRentAction, moveOutAction, transferRoomAction } from "@/app/actions/tenants";

function DialogShell({
  trigger,
  title,
  description,
  open,
  setOpen,
  children,
  variant = "outline",
}: {
  trigger: React.ReactNode;
  title: string;
  description: React.ReactNode;
  open: boolean;
  setOpen: (o: boolean) => void;
  children: React.ReactNode;
  variant?: React.ComponentProps<typeof Button>["variant"];
}) {
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={variant} size="lg">
          {trigger}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}

export function RentChangeDialog({ tenantId, currentRent, periods }: { tenantId: number; currentRent: number; periods: string[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const form = useForm<RentChangeInput>({
    resolver: zodResolver(rentChangeSchema),
    defaultValues: { amount: currentRent, effectivePeriod: periods[1] ?? periods[0], note: "" },
  });
  const { errors } = form.formState;
  const onSubmit = form.handleSubmit((values) =>
    start(async () => {
      const res = await changeRentAction(tenantId, values);
      if (handleResult(res, form)) {
        toast.success(
          `Harga sewa baru ${formatRupiah(values.amount)} berlaku mulai ${formatPeriod(values.effectivePeriod)}.` +
            (res.data.existingInvoices > 0 ? ` ${res.data.existingInvoices} tagihan yang sudah dibuat tidak berubah.` : ""),
        );
        setOpen(false);
        router.refresh();
      }
    }),
  );
  return (
    <DialogShell
      open={open}
      setOpen={setOpen}
      trigger={
        <>
          <BadgeDollarSign aria-hidden /> Ubah harga sewa
        </>
      }
      title="Ubah Harga Sewa"
      description={`Harga sekarang ${formatRupiah(currentRent)}. Tagihan yang sudah dibuat tidak akan berubah.`}
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        <Field label="Harga sewa baru per bulan" htmlFor="amount" error={errors.amount?.message} required>
          <Controller
            control={form.control}
            name="amount"
            render={({ field }) => <MoneyInput id="amount" value={field.value} onChange={(v) => field.onChange(v ?? NaN)} />}
          />
        </Field>
        <Field label="Berlaku mulai tagihan bulan" htmlFor="effectivePeriod" error={errors.effectivePeriod?.message} required>
          <NativeSelect id="effectivePeriod" {...form.register("effectivePeriod")}>
            {periods.map((p) => (
              <option key={p} value={p}>
                {formatPeriod(p)}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Keterangan" htmlFor="rentNote" error={errors.note?.message}>
          <Input id="rentNote" {...form.register("note")} placeholder="Contoh: kenaikan tahunan" />
        </Field>
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" size="lg" onClick={() => setOpen(false)} disabled={pending}>
            Batal
          </Button>
          <Button type="submit" size="lg" disabled={pending}>
            {pending ? "Menyimpan..." : "Simpan harga baru"}
          </Button>
        </DialogFooter>
      </form>
    </DialogShell>
  );
}

export function TransferDialog({
  tenantId,
  rooms,
  today,
}: {
  tenantId: number;
  rooms: { id: number; number: string; monthlyRent: number }[];
  today: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const form = useForm<RoomTransferInput>({
    resolver: zodResolver(roomTransferSchema),
    defaultValues: { roomId: undefined as unknown as number, date: today, note: "" },
  });
  const { errors } = form.formState;
  const onSubmit = form.handleSubmit((values) =>
    start(async () => {
      const res = await transferRoomAction(tenantId, values);
      if (handleResult(res, form)) {
        setOpen(false);
        router.refresh();
      }
    }),
  );
  return (
    <DialogShell
      open={open}
      setOpen={setOpen}
      trigger={
        <>
          <ArrowRightLeft aria-hidden /> Pindah kamar
        </>
      }
      title="Pindah Kamar"
      description="Riwayat kamar lama tetap tersimpan. Harga sewa tidak berubah otomatis — ubah lewat tombol Ubah harga sewa bila perlu."
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        <Field label="Kamar baru" htmlFor="newRoom" error={errors.roomId?.message} required>
          <Controller
            control={form.control}
            name="roomId"
            render={({ field }) => (
              <NativeSelect id="newRoom" value={field.value ?? ""} onChange={(e) => field.onChange(Number(e.target.value) || undefined)}>
                <option value="">Pilih kamar kosong...</option>
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    Kamar {r.number} · {formatRupiah(r.monthlyRent)}
                  </option>
                ))}
              </NativeSelect>
            )}
          />
        </Field>
        <Field label="Tanggal pindah" htmlFor="transferDate" error={errors.date?.message} required>
          <Input id="transferDate" type="date" {...form.register("date")} />
        </Field>
        <Field label="Keterangan" htmlFor="transferNote" error={errors.note?.message}>
          <Input id="transferNote" {...form.register("note")} />
        </Field>
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" size="lg" onClick={() => setOpen(false)} disabled={pending}>
            Batal
          </Button>
          <Button type="submit" size="lg" disabled={pending || rooms.length === 0}>
            {pending ? "Memproses..." : "Pindahkan"}
          </Button>
        </DialogFooter>
      </form>
    </DialogShell>
  );
}

export function MoveOutDialog({ tenantId, tenantName, today }: { tenantId: number; tenantName: string; today: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const form = useForm<MoveOutInput>({ resolver: zodResolver(moveOutSchema), defaultValues: { moveOutDate: today, note: "" } });
  const { errors } = form.formState;
  const onSubmit = form.handleSubmit((values) =>
    start(async () => {
      const res = await moveOutAction(tenantId, values);
      if (handleResult(res, form)) {
        toast.success(`${tenantName} sudah dicatat keluar. Riwayat tagihan & pembayaran tetap tersimpan.`);
        if (res.data.note) toast.warning(res.data.note);
        setOpen(false);
        router.refresh();
      }
    }),
  );
  return (
    <DialogShell
      open={open}
      setOpen={setOpen}
      variant="outline"
      trigger={
        <>
          <LogOut aria-hidden /> Catat keluar
        </>
      }
      title={`Catat ${tenantName} keluar?`}
      description="Data penghuni, tagihan, pembayaran, dan kwitansi TIDAK dihapus. Kamar akan menjadi kosong dan penghuni tidak ditagih lagi."
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        <Field label="Tanggal keluar" htmlFor="moveOutDate" error={errors.moveOutDate?.message} required>
          <Input id="moveOutDate" type="date" {...form.register("moveOutDate")} />
        </Field>
        <Field label="Keterangan" htmlFor="moveOutNote" error={errors.note?.message}>
          <Textarea id="moveOutNote" rows={2} {...form.register("note")} placeholder="Contoh: selesai kuliah, deposit dikembalikan" />
        </Field>
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" size="lg" onClick={() => setOpen(false)} disabled={pending}>
            Tidak, kembali
          </Button>
          <Button type="submit" variant="danger" size="lg" disabled={pending}>
            {pending ? "Memproses..." : "Ya, catat keluar"}
          </Button>
        </DialogFooter>
      </form>
    </DialogShell>
  );
}
