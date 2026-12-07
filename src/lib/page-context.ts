import "server-only";
import { cache } from "react";
import { prisma } from "./db";
import { requireUser } from "./auth";
import { getSettings } from "./services/common";
import { DEFAULT_TZ, todayISO } from "./dates";

/** Data umum untuk setiap halaman: pengguna (wajib login), pengaturan, zona waktu, hari ini. */
export const getPageContext = cache(async () => {
  const user = await requireUser();
  const settings = await getSettings(prisma);
  const tz = settings.timezone || DEFAULT_TZ;
  return { user, settings, tz, today: todayISO(tz) };
});
