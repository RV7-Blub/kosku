"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, FormActions, handleResult } from "@/components/app/form-bits";
import { NativeSelect } from "@/components/app/ui-bits";
import { TIMEZONES } from "@/lib/dates";
import {
  passwordChangeSchema,
  settingsSchema,
  userCreateSchema,
  type PasswordChangeInput,
  type SettingsInput,
  type UserCreateInput,
} from "@/lib/validation";
import {
  changePasswordAction,
  createUserAction,
  setUserActiveAction,
  updateLogoAction,
  updateSettingsAction,
} from "@/app/actions/settings";

export function SettingsForm({ defaults, canEdit }: { defaults: SettingsInput; canEdit: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const form = useForm<SettingsInput>({ resolver: zodResolver(settingsSchema), defaultValues: defaults });
  const { errors } = form.formState;
  const onSubmit = form.handleSubmit((values) =>
    start(async () => {
      if (handleResult(await updateSettingsAction(values), form)) router.refresh();
    }),
  );
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
      <fieldset disabled={!canEdit || pending} className="grid gap-5 sm:grid-cols-2">
        <Field label="Nama kos" htmlFor="kosName" error={errors.kosName?.message} required>
          <Input id="kosName" {...form.register("kosName")} />
        </Field>
        <Field label="Nama pemilik" htmlFor="ownerName" error={errors.ownerName?.message} hint="Tampil di tanda tangan kwitansi.">
          <Input id="ownerName" {...form.register("ownerName")} />
        </Field>
        <Field label="Nomor telepon / WA kos" htmlFor="phone" error={errors.phone?.message}>
          <Input id="phone" type="tel" {...form.register("phone")} />
        </Field>
        <Field label="Tanggal jatuh tempo bawaan" htmlFor="defaultDueDay" error={errors.defaultDueDay?.message} required hint="Dipakai saat menambah penghuni baru.">
          <Controller
            control={form.control}
            name="defaultDueDay"
            render={({ field }) => (
              <NativeSelect id="defaultDueDay" value={field.value} onChange={(e) => field.onChange(Number(e.target.value))}>
                {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
                  <option key={d} value={d}>
                    Tanggal {d}
                  </option>
                ))}
              </NativeSelect>
            )}
          />
        </Field>
        <Field label="Alamat" htmlFor="address" error={errors.address?.message} className="sm:col-span-2">
          <Textarea id="address" rows={2} {...form.register("address")} />
        </Field>
        <Field label="Catatan kaki kwitansi" htmlFor="receiptFooter" error={errors.receiptFooter?.message} className="sm:col-span-2">
          <Textarea id="receiptFooter" rows={2} {...form.register("receiptFooter")} />
        </Field>
        <Field label="Zona waktu" htmlFor="timezone" error={errors.timezone?.message} required>
          <NativeSelect id="timezone" {...form.register("timezone")}>
            {TIMEZONES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Mata uang" htmlFor="currency" required hint="Aplikasi memakai Rupiah (IDR).">
          <Input id="currency" value="IDR — Rupiah" readOnly disabled />
        </Field>
      </fieldset>
      {canEdit ? (
        <FormActions>
          <Button type="submit" size="lg" disabled={pending}>
            {pending ? "Menyimpan..." : "Simpan pengaturan"}
          </Button>
        </FormActions>
      ) : (
        <p className="text-sm text-muted-foreground">Hanya pemilik yang bisa mengubah pengaturan.</p>
      )}
    </form>
  );
}

export function LogoForm({ hasLogo, logoUrl }: { hasLogo: boolean; logoUrl: string | null }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);
  const submit = (remove: boolean) => {
    const fd = new FormData();
    if (remove) fd.set("remove", "1");
    else {
      const f = fileRef.current?.files?.[0];
      if (!f) {
        toast.error("Pilih berkas gambar logo terlebih dahulu.");
        return;
      }
      if (f.size > 3 * 1024 * 1024) {
        toast.error("Ukuran logo maksimal 3 MB.");
        return;
      }
      fd.set("logo", f);
    }
    start(async () => {
      if (handleResult(await updateLogoAction(fd))) {
        if (fileRef.current) fileRef.current.value = "";
        router.refresh();
      }
    });
  };
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
      {logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logoUrl} alt="Logo kos" className="size-24 rounded-xl object-cover ring-1 ring-border" />
      ) : (
        <div className="flex size-24 items-center justify-center rounded-xl bg-muted text-sm text-muted-foreground">Belum ada</div>
      )}
      <div className="flex flex-1 flex-col gap-3">
        <Input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="h-auto py-2 file:mr-3 file:h-9 file:rounded-md file:bg-secondary file:px-3 file:text-secondary-foreground"
        />
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => submit(false)} disabled={pending}>
            {pending ? "Mengunggah..." : "Unggah logo"}
          </Button>
          {hasLogo && (
            <Button variant="outline" onClick={() => submit(true)} disabled={pending}>
              Hapus logo
            </Button>
          )}
        </div>
        <p className="text-sm text-muted-foreground">JPG atau PNG persegi, maksimal 3 MB. Tampil di menu & kwitansi.</p>
      </div>
    </div>
  );
}

export function PasswordForm() {
  const [pending, start] = useTransition();
  const form = useForm<PasswordChangeInput>({
    resolver: zodResolver(passwordChangeSchema),
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
  });
  const { errors } = form.formState;
  const onSubmit = form.handleSubmit((values) =>
    start(async () => {
      if (handleResult(await changePasswordAction(values), form)) form.reset();
    }),
  );
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
      <div className="grid gap-5 sm:grid-cols-3">
        <Field label="Kata sandi lama" htmlFor="currentPassword" error={errors.currentPassword?.message} required>
          <Input id="currentPassword" type="password" autoComplete="current-password" {...form.register("currentPassword")} />
        </Field>
        <Field label="Kata sandi baru" htmlFor="newPassword" error={errors.newPassword?.message} required hint="Min. 10 karakter, huruf & angka.">
          <Input id="newPassword" type="password" autoComplete="new-password" {...form.register("newPassword")} />
        </Field>
        <Field label="Ulangi kata sandi baru" htmlFor="confirmPassword" error={errors.confirmPassword?.message} required>
          <Input id="confirmPassword" type="password" autoComplete="new-password" {...form.register("confirmPassword")} />
        </Field>
      </div>
      <FormActions>
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "Menyimpan..." : "Ganti kata sandi"}
        </Button>
      </FormActions>
    </form>
  );
}

export function NewUserForm() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const form = useForm<UserCreateInput>({
    resolver: zodResolver(userCreateSchema),
    defaultValues: { name: "", username: "", role: "STAF", password: "", confirmPassword: "" },
  });
  const { errors } = form.formState;
  const onSubmit = form.handleSubmit((values) =>
    start(async () => {
      if (handleResult(await createUserAction(values), form)) {
        form.reset();
        setOpen(false);
        router.refresh();
      }
    }),
  );
  if (!open) {
    return (
      <Button variant="outline" onClick={() => setOpen(true)}>
        Tambah pengguna
      </Button>
    );
  }
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5 rounded-xl bg-muted/50 p-4" noValidate>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Nama" htmlFor="u-name" error={errors.name?.message} required>
          <Input id="u-name" {...form.register("name")} />
        </Field>
        <Field label="Nama pengguna" htmlFor="u-username" error={errors.username?.message} required>
          <Input id="u-username" autoCapitalize="none" {...form.register("username")} />
        </Field>
        <Field label="Peran" htmlFor="u-role" required hint="Staf tidak bisa mengubah pengaturan & pengguna.">
          <NativeSelect id="u-role" {...form.register("role")}>
            <option value="STAF">Staf</option>
            <option value="PEMILIK">Pemilik</option>
          </NativeSelect>
        </Field>
        <div />
        <Field label="Kata sandi" htmlFor="u-pass" error={errors.password?.message} required>
          <Input id="u-pass" type="password" autoComplete="new-password" {...form.register("password")} />
        </Field>
        <Field label="Ulangi kata sandi" htmlFor="u-pass2" error={errors.confirmPassword?.message} required>
          <Input id="u-pass2" type="password" autoComplete="new-password" {...form.register("confirmPassword")} />
        </Field>
      </div>
      <FormActions>
        <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>
          Batal
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? "Menyimpan..." : "Simpan pengguna"}
        </Button>
      </FormActions>
    </form>
  );
}

export function UserActiveToggle({ userId, active }: { userId: number; active: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      size="sm"
      variant="outline"
      disabled={pending}
      onClick={() =>
        start(async () => {
          if (handleResult(await setUserActiveAction(userId, !active))) router.refresh();
        })
      }
    >
      {active ? "Nonaktifkan" : "Aktifkan"}
    </Button>
  );
}
