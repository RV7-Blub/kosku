import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { getPageContext } from "@/lib/page-context";
import { parseId } from "@/lib/params";
import { formatPhone } from "@/lib/whatsapp";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/app/ui-bits";
import { TenantEditForm } from "../../tenant-form";

export const metadata: Metadata = { title: "Ubah Penghuni" };

export default async function EditTenantPage(props: PageProps<"/penghuni/[id]/ubah">) {
  await getPageContext();
  const id = parseId((await props.params).id);
  const t = id ? await prisma.tenant.findUnique({ where: { id } }) : null;
  if (!t) notFound();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={`Ubah Data ${t.fullName}`} back={{ href: `/penghuni/${t.id}`, label: "Kembali ke detail penghuni" }} />
      <Card>
        <CardContent>
          <TenantEditForm
            tenantId={t.id}
            defaults={{
              fullName: t.fullName,
              phone: formatPhone(t.phone),
              dueDay: t.dueDay,
              deposit: t.deposit,
              emergencyContactName: t.emergencyContactName ?? "",
              emergencyContactPhone: t.emergencyContactPhone ? formatPhone(t.emergencyContactPhone) : "",
              notes: t.notes ?? "",
            }}
          />
        </CardContent>
      </Card>
    </div>
  );
}
