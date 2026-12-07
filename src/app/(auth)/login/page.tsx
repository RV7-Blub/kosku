import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { getSettings } from "@/lib/services/common";
import { hasAnyUser } from "@/lib/services/users";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Masuk" };

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/dashboard");
  const [settings, hasUser] = await Promise.all([getSettings(prisma), hasAnyUser(prisma)]);
  return (
    <Card className="shadow-lg">
      <CardHeader className="items-center text-center">
        {settings.logoPath ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src="/api/berkas/logo" alt="" className="mx-auto mb-2 size-20 rounded-2xl object-cover ring-1 ring-border" />
        ) : (
          <span className="mx-auto mb-2 flex size-20 items-center justify-center rounded-2xl bg-primary text-3xl font-bold text-primary-foreground">
            {settings.kosName.charAt(0).toUpperCase()}
          </span>
        )}
        <CardTitle className="text-2xl">{settings.kosName}</CardTitle>
        <CardDescription>Silakan masuk untuk mengelola kos.</CardDescription>
      </CardHeader>
      <CardContent>
        {hasUser ? (
          <LoginForm />
        ) : (
          <div className="space-y-4 text-center">
            <p className="text-base">Aplikasi belum disiapkan. Buat akun pemilik terlebih dahulu.</p>
            <Link
              href="/setup"
              className="inline-flex h-12 w-full items-center justify-center rounded-lg bg-primary px-5 text-base font-semibold text-primary-foreground hover:bg-primary/90"
            >
              Siapkan akun pemilik
            </Link>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
