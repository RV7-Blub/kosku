"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/errors";
import { newIdempotencyKey } from "./form-bits";

type Props = {
  trigger: React.ReactNode;
  triggerVariant?: React.ComponentProps<typeof Button>["variant"];
  title: string;
  description: React.ReactNode;
  confirmLabel: string;
  danger?: boolean;
  /** Bila diisi, pengguna wajib menulis alasan. */
  reasonLabel?: string;
  action: (args: { reason: string; idempotencyKey: string }) => Promise<ActionResult<unknown>>;
  successMessage: string;
  redirectTo?: string;
};

/** Tombol dengan dialog konfirmasi yang jelas, untuk aksi penting (hapus, batalkan, keluar). */
export function ConfirmAction({
  trigger,
  triggerVariant = "outline",
  title,
  description,
  confirmLabel,
  danger,
  reasonLabel,
  action,
  successMessage,
  redirectTo,
}: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const keyRef = useRef(newIdempotencyKey());

  const submit = () => {
    if (reasonLabel && reason.trim().length < 5) {
      setError("Tuliskan alasan minimal 5 karakter.");
      return;
    }
    setError(null);
    start(async () => {
      const res = await action({ reason: reason.trim(), idempotencyKey: keyRef.current });
      if (res.ok) {
        toast.success(successMessage);
        setOpen(false);
        setReason("");
        keyRef.current = newIdempotencyKey();
        if (redirectTo) router.push(redirectTo);
        else router.refresh();
      } else {
        setError(res.error);
        toast.error(res.error);
      }
    });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!pending) setOpen(o);
        if (!o) setError(null);
      }}
    >
      <DialogTrigger asChild>
        <Button variant={triggerVariant}>{trigger}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription asChild>
            <div className="text-base text-muted-foreground">{description}</div>
          </DialogDescription>
        </DialogHeader>
        {reasonLabel && (
          <div className="flex flex-col gap-2">
            <Label htmlFor="confirm-reason">{reasonLabel}</Label>
            <Textarea
              id="confirm-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              className="text-base"
              placeholder="Contoh: salah memasukkan nominal"
            />
          </div>
        )}
        {error && (
          <p role="alert" className="rounded-lg bg-danger-soft p-3 text-base font-medium text-destructive">
            {error}
          </p>
        )}
        <DialogFooter className="gap-2">
          <Button variant="outline" size="lg" onClick={() => setOpen(false)} disabled={pending}>
            Tidak, kembali
          </Button>
          <Button variant={danger ? "danger" : "default"} size="lg" onClick={submit} disabled={pending}>
            {pending ? "Memproses..." : confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
