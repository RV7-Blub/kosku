-- Tandai pembayaran yang merupakan DP / uang muka (dibayar sebelum penghuni masuk).
-- ADD COLUMN dengan DEFAULT tidak memicu trigger append-only per baris.
ALTER TABLE "Payment" ADD COLUMN "isDownPayment" BOOLEAN NOT NULL DEFAULT false;
