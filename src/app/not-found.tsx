import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="text-6xl font-bold text-primary">404</p>
      <h1 className="text-2xl font-bold">Halaman tidak ditemukan</h1>
      <p className="max-w-md text-base text-muted-foreground">Data yang Anda cari mungkin sudah tidak ada atau alamatnya salah.</p>
      <Link
        href="/dashboard"
        className="inline-flex h-12 items-center rounded-lg bg-primary px-5 text-base font-semibold text-primary-foreground hover:bg-primary/90"
      >
        Kembali ke Dashboard
      </Link>
    </div>
  );
}
