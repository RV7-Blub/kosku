import type { Metadata } from "next";
import { DatabaseBackup } from "lucide-react";
import { prisma } from "@/lib/db";
import { getPageContext } from "@/lib/page-context";
import { formatDateTime } from "@/lib/dates";
import { USER_ROLE_LABEL } from "@/lib/labels";
import { Button } from "@/components/ui/button";
import { PageHeader, Section, StatusPill } from "@/components/app/ui-bits";
import { LogoForm, NewUserForm, PasswordForm, SettingsForm, UserActiveToggle } from "./settings-forms";

export const metadata: Metadata = { title: "Pengaturan" };

export default async function SettingsPage() {
  const { settings, user, tz } = await getPageContext();
  const isOwner = user.role === "PEMILIK";
  const users = isOwner
    ? await prisma.user.findMany({ orderBy: { createdAt: "asc" }, select: { id: true, name: true, username: true, role: true, isActive: true, lastLoginAt: true } })
    : [];
  const logoUrl = settings.logoPath ? `/api/berkas/logo?v=${settings.updatedAt.getTime()}` : null;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Pengaturan" description="Informasi kos, kwitansi, akun, dan cadangan data." />

      <Section title="Informasi Kos & Kwitansi">
        <SettingsForm
          canEdit={isOwner}
          defaults={{
            kosName: settings.kosName,
            address: settings.address,
            phone: settings.phone,
            ownerName: settings.ownerName,
            receiptFooter: settings.receiptFooter,
            defaultDueDay: settings.defaultDueDay,
            timezone: settings.timezone as "Asia/Jakarta",
          }}
        />
      </Section>

      {isOwner && (
        <Section title="Logo">
          <LogoForm hasLogo={!!settings.logoPath} logoUrl={logoUrl} />
        </Section>
      )}

      <Section title="Ganti Kata Sandi" description={`Masuk sebagai ${user.name} (${user.username}).`}>
        <PasswordForm />
      </Section>

      {isOwner && (
        <Section title="Pengguna Aplikasi" description="Tambahkan akun untuk keluarga/staf yang membantu mengelola kos." action={<NewUserForm />}>
          <ul className="flex flex-col divide-y">
            {users.map((u) => (
              <li key={u.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-semibold">
                    {u.name} <span className="font-normal text-muted-foreground">({u.username})</span>
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {USER_ROLE_LABEL[u.role]} · Terakhir masuk {u.lastLoginAt ? formatDateTime(u.lastLoginAt, tz) : "belum pernah"}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusPill tone={u.isActive ? "success" : "neutral"}>{u.isActive ? "Aktif" : "Nonaktif"}</StatusPill>
                  {u.id !== user.id && <UserActiveToggle userId={u.id} active={u.isActive} />}
                </div>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {isOwner && (
        <Section title="Cadangan Data (Backup)">
          <div className="flex flex-col gap-4">
            <p className="text-base">
              Server membuat cadangan otomatis setiap hari. Anda juga bisa mengunduh cadangan sekarang dan menyimpannya di flashdisk
              atau Google Drive pribadi. Simpan file ini di tempat aman — isinya seluruh data kos.
            </p>
            <div>
              <Button asChild size="lg">
                <a href="/api/cadangan">
                  <DatabaseBackup aria-hidden /> Unduh cadangan sekarang
                </a>
              </Button>
            </div>
            <p className="text-sm text-muted-foreground">
              Cara memulihkan data dari cadangan dijelaskan di dokumen BACKUP_RESTORE.md (untuk pengelola server).
            </p>
          </div>
        </Section>
      )}
    </div>
  );
}
