-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('PEMILIK', 'STAF');

-- CreateEnum
CREATE TYPE "RoomStatus" AS ENUM ('KOSONG', 'TERISI', 'PERBAIKAN', 'TIDAK_TERSEDIA');

-- CreateEnum
CREATE TYPE "TenantStatus" AS ENUM ('AKTIF', 'KELUAR');

-- CreateEnum
CREATE TYPE "InvoiceStatus" AS ENUM ('BELUM_DIBAYAR', 'SEBAGIAN', 'LUNAS', 'BATAL');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('TUNAI', 'TRANSFER', 'LAINNYA');

-- CreateEnum
CREATE TYPE "PaymentKind" AS ENUM ('PEMBAYARAN', 'PEMBATALAN');

-- CreateEnum
CREATE TYPE "ExpenseCategory" AS ENUM ('LISTRIK', 'AIR', 'INTERNET', 'KEBERSIHAN', 'PERBAIKAN', 'PEMELIHARAAN', 'PERLENGKAPAN', 'LAINNYA');

-- CreateTable
CREATE TABLE "User" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "username" VARCHAR(50) NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'PEMILIK',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "lastLoginAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" SERIAL NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "userId" INTEGER NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userAgent" VARCHAR(300),
    "ipAddress" VARCHAR(64),

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Room" (
    "id" SERIAL NOT NULL,
    "number" VARCHAR(20) NOT NULL,
    "name" VARCHAR(100),
    "monthlyRent" INTEGER NOT NULL,
    "status" "RoomStatus" NOT NULL DEFAULT 'KOSONG',
    "description" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Room_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Tenant" (
    "id" SERIAL NOT NULL,
    "fullName" VARCHAR(120) NOT NULL,
    "phone" VARCHAR(20) NOT NULL,
    "roomId" INTEGER,
    "moveInDate" DATE NOT NULL,
    "moveOutDate" DATE,
    "moveOutNote" TEXT,
    "monthlyRent" INTEGER NOT NULL,
    "dueDay" INTEGER NOT NULL,
    "deposit" INTEGER,
    "emergencyContactName" VARCHAR(120),
    "emergencyContactPhone" VARCHAR(20),
    "notes" TEXT,
    "status" "TenantStatus" NOT NULL DEFAULT 'AKTIF',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Tenant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TenantRentRate" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "amount" INTEGER NOT NULL,
    "effectivePeriod" CHAR(7) NOT NULL,
    "note" TEXT,
    "createdById" INTEGER,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TenantRentRate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Occupancy" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "roomId" INTEGER NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE,
    "note" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Occupancy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Invoice" (
    "id" SERIAL NOT NULL,
    "number" VARCHAR(30) NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "roomId" INTEGER NOT NULL,
    "period" CHAR(7) NOT NULL,
    "invoiceDate" DATE NOT NULL,
    "dueDate" DATE NOT NULL,
    "rentAmount" INTEGER NOT NULL,
    "additionalCharges" INTEGER NOT NULL DEFAULT 0,
    "additionalChargesNote" VARCHAR(200),
    "discount" INTEGER NOT NULL DEFAULT 0,
    "discountNote" VARCHAR(200),
    "totalAmount" INTEGER NOT NULL,
    "amountPaid" INTEGER NOT NULL DEFAULT 0,
    "status" "InvoiceStatus" NOT NULL DEFAULT 'BELUM_DIBAYAR',
    "notes" TEXT,
    "createdById" INTEGER,
    "cancelledAt" TIMESTAMPTZ(3),
    "cancelledById" INTEGER,
    "cancelReason" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Invoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Payment" (
    "id" SERIAL NOT NULL,
    "transactionNumber" VARCHAR(30) NOT NULL,
    "receiptNumber" VARCHAR(30),
    "idempotencyKey" VARCHAR(64) NOT NULL,
    "kind" "PaymentKind" NOT NULL DEFAULT 'PEMBAYARAN',
    "tenantId" INTEGER NOT NULL,
    "invoiceId" INTEGER NOT NULL,
    "paidAt" TIMESTAMPTZ(3) NOT NULL,
    "amount" INTEGER NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "notes" TEXT,
    "invoiceTotal" INTEGER NOT NULL,
    "paidBefore" INTEGER NOT NULL,
    "balanceAfter" INTEGER NOT NULL,
    "statusAfter" "InvoiceStatus" NOT NULL,
    "reversalOfId" INTEGER,
    "recordedById" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Expense" (
    "id" SERIAL NOT NULL,
    "number" VARCHAR(30) NOT NULL,
    "date" DATE NOT NULL,
    "category" "ExpenseCategory" NOT NULL,
    "description" VARCHAR(200) NOT NULL,
    "amount" INTEGER NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "notes" TEXT,
    "attachmentPath" TEXT,
    "attachmentName" VARCHAR(200),
    "attachmentMime" VARCHAR(100),
    "isDeleted" BOOLEAN NOT NULL DEFAULT false,
    "deletedAt" TIMESTAMPTZ(3),
    "deletedById" INTEGER,
    "deleteReason" TEXT,
    "createdById" INTEGER,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Expense_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ActivityLog" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER,
    "userName" VARCHAR(100),
    "action" VARCHAR(50) NOT NULL,
    "entityType" VARCHAR(30) NOT NULL,
    "entityId" VARCHAR(30),
    "description" TEXT NOT NULL,
    "details" JSONB,
    "ipAddress" VARCHAR(64),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ActivityLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AppSettings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "kosName" VARCHAR(100) NOT NULL DEFAULT 'Belanti Putri',
    "address" TEXT NOT NULL DEFAULT '',
    "phone" VARCHAR(30) NOT NULL DEFAULT '',
    "ownerName" VARCHAR(100) NOT NULL DEFAULT '',
    "logoPath" TEXT,
    "receiptFooter" TEXT NOT NULL DEFAULT 'Terima kasih atas pembayarannya.',
    "defaultDueDay" INTEGER NOT NULL DEFAULT 5,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'IDR',
    "timezone" VARCHAR(40) NOT NULL DEFAULT 'Asia/Jakarta',
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "AppSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Counter" (
    "key" VARCHAR(40) NOT NULL,
    "value" INTEGER NOT NULL,

    CONSTRAINT "Counter_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");

-- CreateIndex
CREATE UNIQUE INDEX "Session_tokenHash_key" ON "Session"("tokenHash");

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "Session"("userId");

-- CreateIndex
CREATE INDEX "Session_expiresAt_idx" ON "Session"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "Room_number_key" ON "Room"("number");

-- CreateIndex
CREATE INDEX "Room_status_idx" ON "Room"("status");

-- CreateIndex
CREATE INDEX "Tenant_status_idx" ON "Tenant"("status");

-- CreateIndex
CREATE INDEX "Tenant_fullName_idx" ON "Tenant"("fullName");

-- CreateIndex
CREATE INDEX "Tenant_roomId_idx" ON "Tenant"("roomId");

-- CreateIndex
CREATE UNIQUE INDEX "TenantRentRate_tenantId_effectivePeriod_key" ON "TenantRentRate"("tenantId", "effectivePeriod");

-- CreateIndex
CREATE INDEX "Occupancy_tenantId_idx" ON "Occupancy"("tenantId");

-- CreateIndex
CREATE INDEX "Occupancy_roomId_idx" ON "Occupancy"("roomId");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_number_key" ON "Invoice"("number");

-- CreateIndex
CREATE INDEX "Invoice_tenantId_period_idx" ON "Invoice"("tenantId", "period");

-- CreateIndex
CREATE INDEX "Invoice_period_idx" ON "Invoice"("period");

-- CreateIndex
CREATE INDEX "Invoice_status_dueDate_idx" ON "Invoice"("status", "dueDate");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_transactionNumber_key" ON "Payment"("transactionNumber");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_receiptNumber_key" ON "Payment"("receiptNumber");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_idempotencyKey_key" ON "Payment"("idempotencyKey");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_reversalOfId_key" ON "Payment"("reversalOfId");

-- CreateIndex
CREATE INDEX "Payment_paidAt_idx" ON "Payment"("paidAt");

-- CreateIndex
CREATE INDEX "Payment_invoiceId_idx" ON "Payment"("invoiceId");

-- CreateIndex
CREATE INDEX "Payment_tenantId_idx" ON "Payment"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "Expense_number_key" ON "Expense"("number");

-- CreateIndex
CREATE INDEX "Expense_date_idx" ON "Expense"("date");

-- CreateIndex
CREATE INDEX "Expense_category_idx" ON "Expense"("category");

-- CreateIndex
CREATE INDEX "ActivityLog_createdAt_idx" ON "ActivityLog"("createdAt");

-- CreateIndex
CREATE INDEX "ActivityLog_entityType_entityId_idx" ON "ActivityLog"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "ActivityLog_action_idx" ON "ActivityLog"("action");

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Tenant" ADD CONSTRAINT "Tenant_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TenantRentRate" ADD CONSTRAINT "TenantRentRate_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TenantRentRate" ADD CONSTRAINT "TenantRentRate_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Occupancy" ADD CONSTRAINT "Occupancy_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Occupancy" ADD CONSTRAINT "Occupancy_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_cancelledById_fkey" FOREIGN KEY ("cancelledById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_reversalOfId_fkey" FOREIGN KEY ("reversalOfId") REFERENCES "Payment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_deletedById_fkey" FOREIGN KEY ("deletedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActivityLog" ADD CONSTRAINT "ActivityLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ===================================================================
-- Aturan integritas tambahan (tidak bisa dinyatakan di schema.prisma)
-- ===================================================================

-- Satu tagihan aktif (tidak batal) per penghuni per periode.
CREATE UNIQUE INDEX "Invoice_tenant_period_active_key"
  ON "Invoice"("tenantId", "period") WHERE "status" <> 'BATAL';

-- Satu kamar hanya boleh punya satu penghuni aktif, dan satu penghuni hanya satu kamar aktif.
CREATE UNIQUE INDEX "Occupancy_room_active_key" ON "Occupancy"("roomId") WHERE "endDate" IS NULL;
CREATE UNIQUE INDEX "Occupancy_tenant_active_key" ON "Occupancy"("tenantId") WHERE "endDate" IS NULL;

-- Nilai uang & format periode.
ALTER TABLE "Room" ADD CONSTRAINT "Room_rent_nonneg" CHECK ("monthlyRent" >= 0);
ALTER TABLE "Tenant" ADD CONSTRAINT "Tenant_rent_nonneg" CHECK ("monthlyRent" >= 0);
ALTER TABLE "Tenant" ADD CONSTRAINT "Tenant_deposit_nonneg" CHECK ("deposit" IS NULL OR "deposit" >= 0);
ALTER TABLE "Tenant" ADD CONSTRAINT "Tenant_dueday_range" CHECK ("dueDay" BETWEEN 1 AND 28);
ALTER TABLE "TenantRentRate" ADD CONSTRAINT "TenantRentRate_amount_nonneg" CHECK ("amount" >= 0);
ALTER TABLE "TenantRentRate" ADD CONSTRAINT "TenantRentRate_period_format" CHECK ("effectivePeriod" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$');
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_period_format" CHECK ("period" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$');
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_amounts_valid" CHECK (
  "rentAmount" >= 0 AND "additionalCharges" >= 0 AND "discount" >= 0
  AND "totalAmount" = "rentAmount" + "additionalCharges" - "discount"
  AND "totalAmount" >= 0
  AND "amountPaid" >= 0 AND "amountPaid" <= "totalAmount"
);
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_amount_sign" CHECK (
  ("kind" = 'PEMBAYARAN' AND "amount" > 0 AND "reversalOfId" IS NULL)
  OR ("kind" = 'PEMBATALAN' AND "amount" < 0 AND "reversalOfId" IS NOT NULL)
);
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_amount_nonneg" CHECK ("amount" >= 0);
ALTER TABLE "AppSettings" ADD CONSTRAINT "AppSettings_singleton" CHECK ("id" = 1);
ALTER TABLE "AppSettings" ADD CONSTRAINT "AppSettings_dueday_range" CHECK ("defaultDueDay" BETWEEN 1 AND 28);

-- Transaksi pembayaran tidak boleh diubah atau dihapus (koreksi lewat baris PEMBATALAN).
CREATE OR REPLACE FUNCTION belanti_block_modification() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Tabel % hanya boleh ditambah, tidak boleh diubah atau dihapus', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "Payment_append_only"
  BEFORE UPDATE OR DELETE ON "Payment"
  FOR EACH ROW EXECUTE FUNCTION belanti_block_modification();

CREATE TRIGGER "ActivityLog_append_only"
  BEFORE UPDATE OR DELETE ON "ActivityLog"
  FOR EACH ROW EXECUTE FUNCTION belanti_block_modification();
