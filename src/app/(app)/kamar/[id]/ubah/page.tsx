import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { getPageContext } from "@/lib/page-context";
import { parseId } from "@/lib/params";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/app/ui-bits";
import { RoomForm } from "../../room-form";

export const metadata: Metadata = { title: "Ubah Kamar" };

export default async function EditRoomPage(props: PageProps<"/kamar/[id]/ubah">) {
  await getPageContext();
  const id = parseId((await props.params).id);
  const room = id ? await prisma.room.findUnique({ where: { id } }) : null;
  if (!room) notFound();
  const occupied = (await prisma.occupancy.count({ where: { roomId: room.id, endDate: null } })) > 0;
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={`Ubah Kamar ${room.number}`} back={{ href: `/kamar/${room.id}`, label: "Kembali ke detail kamar" }} />
      <Card>
        <CardContent>
          <RoomForm
            roomId={room.id}
            occupied={occupied}
            defaults={{
              number: room.number,
              name: room.name ?? "",
              monthlyRent: room.monthlyRent,
              status: room.status,
              description: room.description ?? "",
              notes: room.notes ?? "",
            }}
          />
        </CardContent>
      </Card>
    </div>
  );
}
