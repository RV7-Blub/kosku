import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getSettings } from "@/lib/services/common";
import { AppShell } from "@/components/app/app-shell";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const settings = await getSettings(prisma);
  return (
    <AppShell
      kosName={settings.kosName}
      userName={user.name}
      logoUrl={settings.logoPath ? `/api/berkas/logo?v=${settings.updatedAt.getTime()}` : null}
    >
      {children}
    </AppShell>
  );
}
