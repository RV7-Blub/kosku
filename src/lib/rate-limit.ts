// Pembatas percobaan login sederhana di memori (cukup untuk satu container aplikasi).
// Setelah MAX_ATTEMPTS gagal dalam WINDOW_MS, kunci dikunci sampai jendela waktu berakhir.

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;

type Entry = { count: number; firstAt: number };
const store = new Map<string, Entry>();

function cleanup(now: number) {
  if (store.size < 1000) return;
  for (const [k, v] of store) if (now - v.firstAt > WINDOW_MS) store.delete(k);
}

export function checkLoginAllowed(key: string, now = Date.now()): { allowed: boolean; retryAfterMin: number } {
  const e = store.get(key);
  if (!e || now - e.firstAt > WINDOW_MS) return { allowed: true, retryAfterMin: 0 };
  if (e.count >= MAX_ATTEMPTS) {
    return { allowed: false, retryAfterMin: Math.ceil((WINDOW_MS - (now - e.firstAt)) / 60000) };
  }
  return { allowed: true, retryAfterMin: 0 };
}

export function recordLoginFailure(key: string, now = Date.now()) {
  cleanup(now);
  const e = store.get(key);
  if (!e || now - e.firstAt > WINDOW_MS) store.set(key, { count: 1, firstAt: now });
  else e.count++;
}

export function resetLoginFailures(key: string) {
  store.delete(key);
}
