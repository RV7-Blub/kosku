// DATA CONTOH — HANYA UNTUK DEVELOPMENT. Jangan dijalankan di server produksi.
// Jalankan: npm run db:seed   (database harus kosong)
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { createPrismaClient } from "../src/lib/db";
import { hashPassword } from "../src/lib/services/users";
import { createRoom } from "../src/lib/services/rooms";
import { createTenant, moveOutTenant } from "../src/lib/services/tenants";
import { generateMonthlyInvoices } from "../src/lib/services/invoices";
import { recordPayment } from "../src/lib/services/payments";
import { createExpense } from "../src/lib/services/expenses";
import { addMonths, currentPeriod, todayISO } from "../src/lib/dates";

const TZ = "Asia/Jakarta";

async function main() {
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_SEED !== "yes") {
    throw new Error("Seed ditolak di produksi. Data contoh hanya untuk development.");
  }
  const db = createPrismaClient();
  if ((await db.user.count()) > 0 || (await db.room.count()) > 0) {
    console.log("Database sudah berisi data. Seed dilewati.");
    await db.$disconnect();
    return;
  }

  const devPassword = process.env.SEED_OWNER_PASSWORD || "belanti12345";
  const owner = await db.user.create({
    data: { name: "Ibu Pemilik (contoh)", username: "pemilik", passwordHash: await hashPassword(devPassword), role: "PEMILIK" },
  });
  const actor = { id: owner.id, name: owner.name, ip: null };
  await db.appSettings.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      kosName: "Belanti Putri",
      address: "Jl. Contoh No. 1, Kota Contoh",
      phone: "0812-0000-0000",
      ownerName: "Ibu Pemilik",
      receiptFooter: "Terima kasih. Simpan kwitansi ini sebagai bukti pembayaran yang sah.",
      defaultDueDay: 5,
    },
  });

  const now = currentPeriod(TZ);
  const today = todayISO(TZ);
  const prev2 = addMonths(now, -2);
  const prev1 = addMonths(now, -1);

  const rooms = [];
  for (let i = 1; i <= 12; i++) {
    const number = String(100 + i);
    rooms.push(
      await createRoom(
        db,
        {
          number,
          name: i <= 4 ? "Kamar mandi dalam" : "",
          monthlyRent: i <= 4 ? 1_500_000 : 1_200_000,
          status: i === 12 ? "PERBAIKAN" : "KOSONG",
          description: i <= 4 ? "AC, kamar mandi dalam, lemari, kasur" : "Kipas angin, lemari, kasur",
          notes: "",
        },
        actor,
      ),
    );
  }

  const names = [
    ["Siti Aminah", "081234567801"],
    ["Dewi Lestari", "081234567802"],
    ["Rina Kartika", "081234567803"],
    ["Ayu Pratiwi", "081234567804"],
    ["Nurul Hidayah", "081234567805"],
    ["Putri Maharani", "081234567806"],
    ["Fitri Handayani", "081234567807"],
    ["Lina Marlina", "081234567808"],
  ];
  const tenants = [];
  for (let i = 0; i < names.length; i++) {
    const room = rooms[i];
    tenants.push(
      await createTenant(
        db,
        {
          fullName: names[i][0],
          phone: names[i][1],
          roomId: room.id,
          moveInDate: `${prev2}-0${(i % 5) + 1}`,
          monthlyRent: room.monthlyRent,
          dueDay: 5 + (i % 3) * 5,
          deposit: 500_000,
          emergencyContactName: "Orang tua",
          emergencyContactPhone: "081300000000",
          notes: "",
        },
        actor,
      ),
    );
  }

  for (const period of [prev2, prev1, now]) {
    const res = await generateMonthlyInvoices(db, period, actor, `${period}-01`);
    for (const [idx, c] of res.created.entries()) {
      const payDay = `${period}-0${(idx % 7) + 2}`;
      if (payDay > today) continue;
      if (period !== now || idx < 4) {
        // Lunas
        await recordPayment(
          db,
          { invoiceId: c.id, amount: c.total, method: idx % 2 ? "TRANSFER" : "TUNAI", paidDate: payDay, paidTime: "09:30", notes: "", idempotencyKey: randomUUID() },
          actor,
          TZ,
        );
      } else if (idx === 4) {
        // Sebagian
        await recordPayment(
          db,
          { invoiceId: c.id, amount: 500_000, method: "TUNAI", paidDate: payDay, paidTime: "16:00", notes: "Sisanya minggu depan", idempotencyKey: randomUUID() },
          actor,
          TZ,
        );
      }
    }
  }

  // Satu penghuni sudah keluar bulan lalu
  await moveOutTenant(db, tenants[7].id, { moveOutDate: `${prev1}-28`, note: "Selesai kuliah" }, actor);

  const exp = [
    ["LISTRIK", "Token listrik bulanan", 750_000],
    ["AIR", "Tagihan PDAM", 220_000],
    ["INTERNET", "Wifi IndiHome", 385_000],
    ["KEBERSIHAN", "Gaji petugas kebersihan", 600_000],
  ] as const;
  for (const period of [prev2, prev1, now]) {
    for (const [i, [category, description, amount]] of exp.entries()) {
      const date = `${period}-0${i + 2}`;
      if (date > today) continue;
      await createExpense(db, { date, category, description, amount, method: "TRANSFER", notes: "" }, null, actor);
    }
  }
  await createExpense(
    db,
    { date: `${prev1}-15`, category: "PERBAIKAN", description: "Ganti kran kamar mandi 105", amount: 175_000, method: "TUNAI", notes: "" },
    null,
    actor,
  );

  console.log("Seed selesai. Masuk dengan nama pengguna 'pemilik' dan kata sandi dari SEED_OWNER_PASSWORD (default dev: belanti12345).");
  await db.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
