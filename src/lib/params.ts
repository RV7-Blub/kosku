// Membaca query string dengan aman.
type SP = Record<string, string | string[] | undefined>;

export function str(sp: SP, key: string): string | undefined {
  const v = sp[key];
  const s = Array.isArray(v) ? v[0] : v;
  return s && s.trim() !== "" ? s.trim().slice(0, 100) : undefined;
}

export function int(sp: SP, key: string): number | undefined {
  const s = str(sp, key);
  if (!s || !/^\d+$/.test(s)) return undefined;
  const n = Number(s);
  return Number.isSafeInteger(n) ? n : undefined;
}

export function oneOf<T extends string>(sp: SP, key: string, values: readonly T[]): T | undefined {
  const s = str(sp, key);
  return values.includes(s as T) ? (s as T) : undefined;
}

/** Parameter rute numerik ([id]) → angka atau null. */
export function parseId(value: string): number | null {
  if (!/^\d{1,9}$/.test(value)) return null;
  return Number(value);
}
