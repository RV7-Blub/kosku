"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center gap-4 py-16 text-center">
      <h1 className="text-2xl font-bold">Maaf, terjadi kesalahan</h1>
      <p className="text-base text-muted-foreground">
        Halaman ini gagal dimuat. Data Anda aman. Silakan coba lagi; bila masih gagal, hubungi pengelola sistem
        {error.digest ? ` dan sebutkan kode: ${error.digest}` : ""}.
      </p>
      <Button size="lg" onClick={reset}>
        Coba lagi
      </Button>
    </div>
  );
}
