"use client";

import { createContext, startTransition, useActionState, useContext, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import type { ActionResult } from "@/lib/crm";
import { cn } from "@/lib/utils";

type FormAction = (prev: ActionResult | null, formData: FormData) => Promise<ActionResult>;

const PendingContext = createContext(false);

/**
 * A form wired to a Server Action: shows a toast with the result and
 * keeps what was typed (unless `resetOnSuccess`).
 */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess = false,
  ...props
}: {
  action: FormAction;
  children: React.ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
} & Omit<React.ComponentProps<"form">, "action" | "onSubmit">) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction, pending] = useActionState<ActionResult | null, FormData>(async (prev, fd) => {
    const result = await action(prev, fd);
    if (result.ok) {
      if (result.message) toast.success(result.message);
      if (resetOnSuccess) formRef.current?.reset();
    } else {
      toast.error(result.error);
    }
    return result;
  }, null);

  return (
    <PendingContext.Provider value={pending}>
      <form
        ref={formRef}
        {...props}
        action={formAction}
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          startTransition(() => formAction(fd));
        }}
        className={className}
      >
        {state && !state.ok && (
          <p role="alert" className="sr-only">
            {state.error}
          </p>
        )}
        {children}
      </form>
    </PendingContext.Provider>
  );
}

export function SubmitButton({ children, className, ...props }: React.ComponentProps<typeof Button>) {
  const pending = useContext(PendingContext);
  return (
    <Button type="submit" disabled={pending} className={className} {...props}>
      {pending && <LoaderCircle className="animate-spin" />}
      {children}
    </Button>
  );
}

export function Field({
  label,
  htmlFor,
  hint,
  className,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("grid gap-1.5", className)}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** A button that asks for confirmation, then runs a Server Action. */
export function ConfirmAction({
  run,
  title,
  description,
  confirmLabel = "Delete",
  redirectTo,
  children,
  variant = "outline",
  size = "sm",
  className,
}: {
  run: () => Promise<ActionResult>;
  title: string;
  description: string;
  confirmLabel?: string;
  redirectTo?: string;
  children: React.ReactNode;
  variant?: React.ComponentProps<typeof Button>["variant"];
  size?: React.ComponentProps<typeof Button>["size"];
  className?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button type="button" variant={variant} size={size} className={className}>
          {children}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            disabled={pending}
            className="bg-destructive text-white hover:bg-destructive/90"
            onClick={(e) => {
              e.preventDefault();
              start(async () => {
                const result = await run();
                if (!result.ok) {
                  toast.error(result.error);
                  return;
                }
                toast.success(result.message ?? "Done.");
                setOpen(false);
                if (redirectTo) router.push(redirectTo);
              });
            }}
          >
            {pending && <LoaderCircle className="animate-spin" />}
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** A small button that runs a Server Action straight away (no confirmation). */
export function ActionButton({
  run,
  children,
  ...props
}: { run: () => Promise<ActionResult> } & Omit<React.ComponentProps<typeof Button>, "onClick">) {
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const result = await run();
          if (result.ok) toast.success(result.message ?? "Done.");
          else toast.error(result.error);
        })
      }
      {...props}
    >
      {pending && <LoaderCircle className="animate-spin" />}
      {children}
    </Button>
  );
}
