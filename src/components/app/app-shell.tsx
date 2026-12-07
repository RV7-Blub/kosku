"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useTransition } from "react";
import { LogOut, Menu } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { logoutAction } from "@/app/actions/auth";
import { NAV_ITEMS } from "./nav-items";

type ShellProps = {
  kosName: string;
  userName: string;
  logoUrl: string | null;
  children: React.ReactNode;
};

function Brand({ kosName, logoUrl }: { kosName: string; logoUrl: string | null }) {
  return (
    <Link href="/dashboard" className="flex items-center gap-3 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
      {logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logoUrl} alt="" className="size-11 rounded-xl object-cover ring-1 ring-border" />
      ) : (
        <span className="flex size-11 items-center justify-center rounded-xl bg-primary text-lg font-bold text-primary-foreground">
          {kosName.trim().charAt(0).toUpperCase() || "B"}
        </span>
      )}
      <span className="leading-tight">
        <span className="block text-lg font-bold text-foreground">{kosName}</span>
        <span className="block text-sm text-muted-foreground">Manajemen Kos</span>
      </span>
    </Link>
  );
}

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Menu utama" className="flex flex-col gap-1">
      {NAV_ITEMS.map((item) => {
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex min-h-12 items-center gap-3 rounded-xl px-4 text-base font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              active
                ? "bg-primary text-primary-foreground"
                : "text-foreground hover:bg-secondary hover:text-secondary-foreground",
            )}
          >
            <Icon className="size-5 shrink-0" aria-hidden />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

function LogoutButton({ userName }: { userName: string }) {
  const [pending, start] = useTransition();
  return (
    <div className="border-t pt-4">
      <p className="mb-2 px-1 text-sm text-muted-foreground">
        Masuk sebagai <span className="font-semibold text-foreground">{userName}</span>
      </p>
      <Button
        variant="outline"
        className="w-full justify-start"
        disabled={pending}
        onClick={() => start(() => logoutAction())}
      >
        <LogOut aria-hidden />
        {pending ? "Sedang keluar..." : "Keluar dari aplikasi"}
      </Button>
    </div>
  );
}

export function AppShell({ kosName, userName, logoUrl, children }: ShellProps) {
  const [open, setOpen] = useState(false);
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[17rem_1fr]">
      {/* Sidebar desktop */}
      <aside className="no-print sticky top-0 hidden h-dvh flex-col gap-6 overflow-y-auto border-r bg-sidebar p-4 lg:flex">
        <div className="px-1 pt-2">
          <Brand kosName={kosName} logoUrl={logoUrl} />
        </div>
        <div className="flex-1">
          <NavList />
        </div>
        <LogoutButton userName={userName} />
      </aside>

      <div className="flex min-w-0 flex-col">
        {/* Header mobile/tablet */}
        <header className="no-print sticky top-0 z-30 flex items-center justify-between gap-3 border-b bg-sidebar/95 px-4 py-3 backdrop-blur lg:hidden">
          <Brand kosName={kosName} logoUrl={logoUrl} />
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" size="lg" aria-label="Buka menu">
                <Menu aria-hidden />
                Menu
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-[85%] max-w-xs gap-0 overflow-y-auto p-4">
              <SheetHeader className="px-1 pb-4">
                <SheetTitle>Menu</SheetTitle>
                <SheetDescription className="sr-only">Navigasi aplikasi</SheetDescription>
              </SheetHeader>
              <div className="flex flex-1 flex-col gap-6">
                <NavList onNavigate={() => setOpen(false)} />
                <LogoutButton userName={userName} />
              </div>
            </SheetContent>
          </Sheet>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
