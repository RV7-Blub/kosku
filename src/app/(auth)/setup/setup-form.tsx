"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, handleResult } from "@/components/app/form-bits";
import { setupSchema, type SetupInput } from "@/lib/validation";
import { setupAction } from "@/app/actions/auth";

export function SetupForm() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<SetupInput>({
    resolver: zodResolver(setupSchema),
    defaultValues: { setupToken: "", name: "", username: "", password: "", confirmPassword: "" },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) =>
    start(async () => {
      setError(null);
      const res = await setupAction(values);
      if (handleResult(res, form, "Akun pemilik berhasil dibuat.")) {
        router.replace("/dashboard");
        router.refresh();
      } else if (!res.ok) setError(res.error);
    }),
  );

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
      <Field label="Kode penyiapan" htmlFor="setupToken" error={errors.setupToken?.message} required hint="Isi dengan SETUP_TOKEN dari file .env server.">
        <Input id="setupToken" type="password" autoComplete="off" {...form.register("setupToken")} />
      </Field>
      <Field label="Nama pemilik" htmlFor="name" error={errors.name?.message} required>
        <Input id="name" autoComplete="name" {...form.register("name")} />
      </Field>
      <Field label="Nama pengguna untuk masuk" htmlFor="username" error={errors.username?.message} required hint="Huruf kecil tanpa spasi, contoh: ibukos">
        <Input id="username" autoCapitalize="none" autoComplete="username" {...form.register("username")} />
      </Field>
      <Field label="Kata sandi" htmlFor="password" error={errors.password?.message} required hint="Minimal 10 karakter, berisi huruf dan angka.">
        <Input id="password" type="password" autoComplete="new-password" {...form.register("password")} />
      </Field>
      <Field label="Ulangi kata sandi" htmlFor="confirmPassword" error={errors.confirmPassword?.message} required>
        <Input id="confirmPassword" type="password" autoComplete="new-password" {...form.register("confirmPassword")} />
      </Field>
      {error && (
        <p role="alert" className="rounded-lg bg-danger-soft p-3 text-base font-medium text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Menyimpan..." : "Buat akun & masuk"}
      </Button>
    </form>
  );
}
