import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { prisma } from "@/lib/db";
import { hasAnyUser } from "@/lib/services/users";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { SetupForm } from "./setup-form";

export const metadata: Metadata = { title: "Penyiapan awal" };

export default async function SetupPage() {
  await connection(); // selalu dicek saat diminta, tidak pernah di-prerender saat build
  if (await hasAnyUser(prisma)) redirect("/login");
  return (
    <Card className="shadow-lg">
      <CardHeader>
        <CardTitle className="text-2xl">Penyiapan Awal</CardTitle>
        <CardDescription>
          Buat akun pemilik kos. Langkah ini hanya bisa dilakukan sekali. Kode penyiapan ada di file <code>.env</code>{" "}
          server (SETUP_TOKEN).
        </CardDescription>
      </CardHeader>
      <CardContent>
        <SetupForm />
      </CardContent>
    </Card>
  );
}
