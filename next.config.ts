import type { NextConfig } from "next";

// Host tambahan yang boleh memanggil Server Actions (mis. domain Cloudflare Tunnel bila
// proxy tidak meneruskan host asli). Pisahkan dengan koma: "kos.contoh.com,192.168.1.10:3000"
const extraOrigins = (process.env.ALLOWED_ORIGINS ?? "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'" },
];

const nextConfig: NextConfig = {
  // Aplikasi ini sepenuhnya di balik login & data keuangan harus selalu terbaru,
  // jadi semua halaman dirender dinamis (tanpa prerender/cache halaman).
  cacheComponents: false,
  output: "standalone",
  poweredByHeader: false,
  serverExternalPackages: ["@react-pdf/renderer", "exceljs", "bcryptjs"],
  experimental: {
    serverActions: {
      bodySizeLimit: "4mb",
      allowedOrigins: extraOrigins,
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
