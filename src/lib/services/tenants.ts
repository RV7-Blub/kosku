import type { Db, DbOrTx } from "../db";
import { AppError, isUniqueViolation } from "../errors";
import {
  DEFAULT_TZ,
  dueDateForPeriod,
  formatPeriod,
  fromDbDate,
  instantToDateISO,
  periodOf,
  toDbDate,
  zonedToUtc,
} from "../dates";
import { formatRupiah } from "../money";
import { normalizePhone } from "../whatsapp";
import {
  emptyToNull,
  moveOutSchema,
  rentChangeSchema,
  roomTransferSchema,
  tenantCreateSchema,
  tenantUpdateSchema,
  type MoveOutInput,
  type RentChangeInput,
  type RoomTransferInput,
  type TenantCreateInput,
  type TenantUpdateInput,
} from "../validation";
import { logActivity, type Actor } from "./common";
import { checkRoomAvailable, syncRoomStatus } from "./rooms";
import { computeInvoiceStatus, invoiceNumber } from "./invoices";
import { assertNotFuture, insertPayment } from "./payments";

/** Harga sewa yang berlaku untuk periode tertentu (berdasarkan riwayat harga). */
export async function rentForPeriod(db: DbOrTx, tenantId: number, period: string): Promise<number> {
  const rate = await db.tenantRentRate.findFirst({
    where: { tenantId, effectivePeriod: { lte: period } },
    orderBy: { effectivePeriod: "desc" },
  });
  if (rate) return rate.amount;
  const tenant = await db.tenant.findUnique({ where: { id: tenantId }, select: { monthlyRent: true } });
  if (!tenant) throw new AppError("Penghuni tidak ditemukan.");
  return tenant.monthlyRent;
}

const maxISO = (a: string, b: string) => (a > b ? a : b);

/**
 * Tambah penghuni baru. Bila DP / uang muka sudah diterima, sekaligus dibuat tagihan
 * bulan pertama (periode bulan masuk) dan DP dicatat sebagai pembayaran pada tagihan itu
 * dengan tanggal bayar = tanggal DP diterima, sehingga masuk laporan bulan DP diterima.
 */
export async function createTenant(db: Db, raw: TenantCreateInput, actor: Actor, tz: string = DEFAULT_TZ) {
  const input = tenantCreateSchema.parse(raw);
  const dp = input.downPayment ?? null;
  const dpPaidAt = dp ? zonedToUtc(dp.paidDate, dp.paidTime, tz) : null;
  if (dp && dpPaidAt) {
    if (dp.paidDate > input.moveInDate) {
      throw new AppError(
        "Tanggal DP tidak boleh setelah tanggal masuk. Uang yang diterima setelah penghuni masuk dicatat sebagai pembayaran biasa.",
      );
    }
    assertNotFuture(dpPaidAt);
    if (dp.amount > input.monthlyRent) {
      throw new AppError(
        `DP (${formatRupiah(dp.amount)}) melebihi sewa bulan pertama (${formatRupiah(input.monthlyRent)}). Catat DP maksimal sebesar sewa bulan pertama, lalu sisanya sebagai pembayaran tagihan bulan berikutnya.`,
      );
    }
  }
  try {
    return await db.$transaction(async (tx) => {
      const avail = await checkRoomAvailable(tx, input.roomId);
      if (!avail.ok) throw new AppError(avail.reason);

      const tenant = await tx.tenant.create({
        data: {
          fullName: input.fullName,
          phone: normalizePhone(input.phone)!,
          roomId: input.roomId,
          moveInDate: toDbDate(input.moveInDate),
          monthlyRent: input.monthlyRent,
          dueDay: input.dueDay,
          deposit: input.deposit,
          emergencyContactName: emptyToNull(input.emergencyContactName),
          emergencyContactPhone: input.emergencyContactPhone ? normalizePhone(input.emergencyContactPhone) : null,
          notes: emptyToNull(input.notes),
          status: "AKTIF",
        },
      });
      await tx.occupancy.create({
        data: { tenantId: tenant.id, roomId: input.roomId, startDate: toDbDate(input.moveInDate), note: "Masuk" },
      });
      await tx.tenantRentRate.create({
        data: {
          tenantId: tenant.id,
          amount: input.monthlyRent,
          effectivePeriod: periodOf(input.moveInDate),
          note: "Harga awal",
          createdById: actor.id,
        },
      });
      await syncRoomStatus(tx, input.roomId);
      const room = await tx.room.findUniqueOrThrow({ where: { id: input.roomId } });
      await logActivity(tx, actor, {
        action: "TENANT_CREATE",
        entityType: "TENANT",
        entityId: tenant.id,
        description: `Menambah penghuni ${tenant.fullName} di kamar ${room.number}`,
        details: { roomNumber: room.number, moveInDate: input.moveInDate, monthlyRent: input.monthlyRent },
      });

      let downPaymentId: number | null = null;
      if (dp && dpPaidAt) {
        const period = periodOf(input.moveInDate);
        const total = input.monthlyRent;
        const inv = await tx.invoice.create({
          data: {
            number: await invoiceNumber(tx, period),
            tenantId: tenant.id,
            roomId: input.roomId,
            period,
            invoiceDate: toDbDate(instantToDateISO(new Date(), tz)),
            // Jatuh tempo bulan pertama tidak boleh sebelum penghuni masuk (mis. masuk tgl 15, jatuh tempo tgl 5).
            dueDate: toDbDate(maxISO(dueDateForPeriod(period, input.dueDay), input.moveInDate)),
            rentAmount: total,
            totalAmount: total,
            status: computeInvoiceStatus(total, 0),
            notes: "Tagihan bulan pertama, dibuat otomatis saat mencatat DP.",
            createdById: actor.id,
          },
        });
        await logActivity(tx, actor, {
          action: "INVOICE_CREATE",
          entityType: "INVOICE",
          entityId: inv.id,
          description: `Membuat tagihan ${inv.number} untuk ${tenant.fullName} (${formatPeriod(period)}) sebesar ${formatRupiah(total)} untuk mencatat DP`,
          details: { period, total, rent: total, dp: true },
        });
        const payment = await insertPayment(
          tx,
          inv.id,
          {
            amount: dp.amount,
            method: dp.method,
            paidAt: dpPaidAt,
            notes: emptyToNull(dp.notes),
            isDownPayment: true,
            idempotencyKey: dp.idempotencyKey,
          },
          actor,
          tz,
        );
        downPaymentId = payment.id;
      }
      return { ...tenant, downPaymentId };
    });
  } catch (err) {
    if (isUniqueViolation(err)) throw new AppError("Kamar ini baru saja ditempati penghuni lain. Silakan pilih kamar lain.");
    throw err;
  }
}

export async function updateTenant(db: Db, id: number, raw: TenantUpdateInput, actor: Actor) {
  const input = tenantUpdateSchema.parse(raw);
  return db.$transaction(async (tx) => {
    const before = await tx.tenant.findUnique({ where: { id } });
    if (!before) throw new AppError("Penghuni tidak ditemukan.");
    const tenant = await tx.tenant.update({
      where: { id },
      data: {
        fullName: input.fullName,
        phone: normalizePhone(input.phone)!,
        dueDay: input.dueDay,
        deposit: input.deposit,
        emergencyContactName: emptyToNull(input.emergencyContactName),
        emergencyContactPhone: input.emergencyContactPhone ? normalizePhone(input.emergencyContactPhone) : null,
        notes: emptyToNull(input.notes),
      },
    });
    const changes: Record<string, { dari: unknown; menjadi: unknown }> = {};
    for (const key of [
      "fullName",
      "phone",
      "dueDay",
      "deposit",
      "emergencyContactName",
      "emergencyContactPhone",
      "notes",
    ] as const) {
      if (before[key] !== tenant[key]) changes[key] = { dari: before[key], menjadi: tenant[key] };
    }
    await logActivity(tx, actor, {
      action: "TENANT_UPDATE",
      entityType: "TENANT",
      entityId: id,
      description: `Mengubah data penghuni ${tenant.fullName}`,
      details: changes as never,
    });
    return tenant;
  });
}

/**
 * Ubah harga sewa mulai periode tertentu. Tagihan yang sudah dibuat TIDAK diubah;
 * harga baru dipakai untuk tagihan periode tersebut dan sesudahnya yang belum dibuat.
 */
export async function changeRent(db: Db, tenantId: number, raw: RentChangeInput, actor: Actor, today: string) {
  const input = rentChangeSchema.parse(raw);
  return db.$transaction(async (tx) => {
    const tenant = await tx.tenant.findUnique({ where: { id: tenantId } });
    if (!tenant) throw new AppError("Penghuni tidak ditemukan.");
    if (tenant.status !== "AKTIF") throw new AppError("Harga sewa hanya bisa diubah untuk penghuni aktif.");
    if (input.effectivePeriod < periodOf(fromDbDate(tenant.moveInDate))) {
      throw new AppError("Periode berlaku tidak boleh sebelum bulan penghuni masuk.");
    }
    await tx.tenantRentRate.upsert({
      where: { tenantId_effectivePeriod: { tenantId, effectivePeriod: input.effectivePeriod } },
      create: {
        tenantId,
        amount: input.amount,
        effectivePeriod: input.effectivePeriod,
        note: emptyToNull(input.note),
        createdById: actor.id,
      },
      update: { amount: input.amount, note: emptyToNull(input.note), createdById: actor.id },
    });
    const currentRent = await rentForPeriod(tx, tenantId, periodOf(today));
    await tx.tenant.update({ where: { id: tenantId }, data: { monthlyRent: currentRent } });
    const existingInvoices = await tx.invoice.count({
      where: { tenantId, period: { gte: input.effectivePeriod }, status: { not: "BATAL" } },
    });
    await logActivity(tx, actor, {
      action: "TENANT_RENT_CHANGE",
      entityType: "TENANT",
      entityId: tenantId,
      description: `Mengubah harga sewa ${tenant.fullName} menjadi ${input.amount} mulai ${formatPeriod(input.effectivePeriod)}`,
      details: { dari: tenant.monthlyRent, menjadi: input.amount, mulai: input.effectivePeriod, existingInvoices },
    });
    return { existingInvoices };
  });
}

export async function transferRoom(db: Db, tenantId: number, raw: RoomTransferInput, actor: Actor) {
  const input = roomTransferSchema.parse(raw);
  try {
    return await db.$transaction(async (tx) => {
      const tenant = await tx.tenant.findUnique({ where: { id: tenantId }, include: { room: true } });
      if (!tenant) throw new AppError("Penghuni tidak ditemukan.");
      if (tenant.status !== "AKTIF" || !tenant.roomId) throw new AppError("Hanya penghuni aktif yang bisa pindah kamar.");
      if (tenant.roomId === input.roomId) throw new AppError("Kamar baru sama dengan kamar sekarang.");
      const current = await tx.occupancy.findFirst({ where: { tenantId, endDate: null } });
      if (!current) throw new AppError("Data hunian penghuni tidak ditemukan.");
      if (input.date < fromDbDate(current.startDate)) {
        throw new AppError("Tanggal pindah tidak boleh sebelum tanggal mulai menempati kamar sekarang.");
      }
      const avail = await checkRoomAvailable(tx, input.roomId);
      if (!avail.ok) throw new AppError(avail.reason);

      await tx.occupancy.update({ where: { id: current.id }, data: { endDate: toDbDate(input.date) } });
      await tx.occupancy.create({
        data: { tenantId, roomId: input.roomId, startDate: toDbDate(input.date), note: emptyToNull(input.note) ?? "Pindah kamar" },
      });
      await tx.tenant.update({ where: { id: tenantId }, data: { roomId: input.roomId } });
      await syncRoomStatus(tx, current.roomId);
      await syncRoomStatus(tx, input.roomId);
      const newRoom = await tx.room.findUniqueOrThrow({ where: { id: input.roomId } });
      await logActivity(tx, actor, {
        action: "TENANT_TRANSFER",
        entityType: "TENANT",
        entityId: tenantId,
        description: `${tenant.fullName} pindah dari kamar ${tenant.room?.number} ke kamar ${newRoom.number}`,
        details: { dari: tenant.room?.number ?? null, ke: newRoom.number, tanggal: input.date },
      });
    });
  } catch (err) {
    if (isUniqueViolation(err)) throw new AppError("Kamar tujuan baru saja ditempati penghuni lain.");
    throw err;
  }
}

/** Catat penghuni keluar. Data penghuni, tagihan, dan pembayaran tetap disimpan. */
export async function moveOutTenant(db: Db, tenantId: number, raw: MoveOutInput, actor: Actor) {
  const input = moveOutSchema.parse(raw);
  return db.$transaction(async (tx) => {
    const tenant = await tx.tenant.findUnique({ where: { id: tenantId }, include: { room: true } });
    if (!tenant) throw new AppError("Penghuni tidak ditemukan.");
    if (tenant.status !== "AKTIF") throw new AppError("Penghuni ini sudah tercatat keluar.");
    if (input.moveOutDate < fromDbDate(tenant.moveInDate)) {
      throw new AppError("Tanggal keluar tidak boleh sebelum tanggal masuk.");
    }
    const occ = await tx.occupancy.findFirst({ where: { tenantId, endDate: null } });
    if (occ) await tx.occupancy.update({ where: { id: occ.id }, data: { endDate: toDbDate(input.moveOutDate) } });
    await tx.tenant.update({
      where: { id: tenantId },
      data: {
        status: "KELUAR",
        roomId: null,
        moveOutDate: toDbDate(input.moveOutDate),
        moveOutNote: emptyToNull(input.note),
      },
    });
    if (tenant.roomId) await syncRoomStatus(tx, tenant.roomId);

    const outstanding = await tx.invoice.findMany({
      where: { tenantId, status: { in: ["BELUM_DIBAYAR", "SEBAGIAN"] } },
      select: { totalAmount: true, amountPaid: true },
    });
    const outstandingAmount = outstanding.reduce((s, i) => s + (i.totalAmount - i.amountPaid), 0);
    await logActivity(tx, actor, {
      action: "TENANT_MOVE_OUT",
      entityType: "TENANT",
      entityId: tenantId,
      description: `${tenant.fullName} keluar dari kamar ${tenant.room?.number ?? "-"}`,
      details: {
        tanggalKeluar: input.moveOutDate,
        kamar: tenant.room?.number ?? null,
        tagihanBelumLunas: outstanding.length,
        sisaTagihan: outstandingAmount,
      },
    });
    return { outstandingCount: outstanding.length, outstandingAmount };
  });
}

/** Hapus penghuni hanya bila tidak punya tagihan/pembayaran (mis. salah input). */
export async function deleteTenant(db: Db, tenantId: number, actor: Actor) {
  return db.$transaction(async (tx) => {
    const tenant = await tx.tenant.findUnique({
      where: { id: tenantId },
      include: { _count: { select: { invoices: true, payments: true } }, room: true },
    });
    if (!tenant) throw new AppError("Penghuni tidak ditemukan.");
    if (tenant._count.invoices > 0 || tenant._count.payments > 0) {
      throw new AppError(
        "Penghuni ini sudah punya tagihan atau pembayaran, jadi tidak bisa dihapus. Gunakan tombol \"Catat Keluar\" bila penghuni sudah pindah.",
      );
    }
    await tx.occupancy.deleteMany({ where: { tenantId } });
    await tx.tenantRentRate.deleteMany({ where: { tenantId } });
    await tx.tenant.delete({ where: { id: tenantId } });
    if (tenant.roomId) await syncRoomStatus(tx, tenant.roomId);
    await logActivity(tx, actor, {
      action: "TENANT_DELETE",
      entityType: "TENANT",
      entityId: tenantId,
      description: `Menghapus data penghuni ${tenant.fullName} (salah input)`,
      details: { fullName: tenant.fullName, kamar: tenant.room?.number ?? null },
    });
  });
}
