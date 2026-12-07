import type { Metadata } from "next";
import { getPageContext } from "@/lib/page-context";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/app/ui-bits";
import { RoomForm } from "../room-form";

export const metadata: Metadata = { title: "Tambah Kamar" };

export default async function NewRoomPage() {
  await getPageContext();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Tambah Kamar" back={{ href: "/kamar", label: "Kembali ke daftar kamar" }} />
      <Card>
        <CardContent>
          <RoomForm />
        </CardContent>
      </Card>
    </div>
  );
}
