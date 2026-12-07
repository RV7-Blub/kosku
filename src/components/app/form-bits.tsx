"use client";

import type { FieldValues, Path, UseFormReturn } from "react-hook-form";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatNumber, parseRupiahInput } from "@/lib/money";
import type { ActionResult } from "@/lib/errors";

export function Field({
  label,
  htmlFor,
  error,
  hint,
  required,
  children,
  className,
}: {
  label: string;
  htmlFor?: string;
  error?: string;
  hint?: React.ReactNode;
  required?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <Label htmlFor={htmlFor}>
        {label}
        {required ? <span className="text-destructive" aria-hidden>*</span> : <span className="text-sm font-normal text-muted-foreground">(opsional)</span>}
      </Label>
      {children}
      {hint && !error && <p className="text-sm text-muted-foreground">{hint}</p>}
      {error && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

/** Input uang: menampilkan "1.500.000" dengan awalan Rp, menyimpan angka bulat. */
export function MoneyInput({
  id,
  value,
  onChange,
  invalid,
  placeholder = "0",
  disabled,
}: {
  id?: string;
  value: number | null | undefined;
  onChange: (v: number | null) => void;
  invalid?: boolean;
  placeholder?: string;
  disabled?: boolean;
}) {
  // Sepenuhnya terkontrol: tampilan selalu diturunkan dari nilai angka.
  const text = value == null || Number.isNaN(value) ? "" : formatNumber(value);
  return (
    <div className="relative">
      <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-base font-medium text-muted-foreground">
        Rp
      </span>
      <Input
        id={id}
        inputMode="numeric"
        autoComplete="off"
        className="pl-11 text-lg font-semibold tabular-nums"
        placeholder={placeholder}
        aria-invalid={invalid || undefined}
        disabled={disabled}
        value={text}
        onChange={(e) => onChange(parseRupiahInput(e.target.value))}
      />
    </div>
  );
}

/** Tampilkan hasil server action: toast + pasang pesan error per kolom ke form. */
export function handleResult<T, F extends FieldValues>(res: ActionResult<T>, form?: UseFormReturn<F>, successMessage?: string): res is { ok: true; data: T } {
  if (res.ok) {
    const msg = res.message ?? successMessage;
    if (msg) toast.success(msg);
    return true;
  }
  toast.error(res.error);
  if (res.fieldErrors && form) {
    for (const [k, v] of Object.entries(res.fieldErrors)) form.setError(k as Path<F>, { message: v });
  }
  return false;
}

export function FormActions({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-col-reverse gap-3 border-t pt-5 sm:flex-row sm:justify-end">{children}</div>;
}

export function newIdempotencyKey() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}
