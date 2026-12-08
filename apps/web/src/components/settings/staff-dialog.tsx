"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, UserPlus } from "lucide-react";
import type { OutletRole } from "@workshop/contracts";
import { IDLE_ACTION_STATE, fieldError, type ActionState } from "@/lib/action-result";
import { messages } from "@/lib/messages";
import { addStaffAction } from "@/app/(backoffice)/settings/actions";
import { FormFeedback, FieldError } from "@/components/form-feedback";
import { Button } from "@/components/ui/button";
import { DialogShell } from "@/components/dialog-shell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

function StaffForm({ roles, onDone }: { roles: OutletRole[]; onDone: () => void }) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState<ActionState<{ id: string }>, FormData>(
    addStaffAction,
    IDLE_ACTION_STATE,
  );

  useEffect(() => {
    if (state.status !== "success") return;
    const timer = setTimeout(() => {
      onDone();
      router.push("/settings/staff?notice=staff-created");
    }, 550);
    return () => clearTimeout(timer);
  }, [state, onDone, router]);

  const invalid = (name: string) => Boolean(fieldError(state, name));

  return (
    <form action={formAction} className="space-y-4" noValidate>
      <div className="space-y-2">
        <Label htmlFor="staff-name">
          {messages.settings.staff.name}
          <span className="ml-1 text-destructive-text" aria-hidden>
            *
          </span>
        </Label>
        <Input
          id="staff-name"
          name="name"
          autoComplete="name"
          required
          aria-required
          aria-invalid={invalid("name") || undefined}
          autoFocus
        />
        <FieldError state={state} name="name" />
      </div>

      <div className="space-y-2">
        <Label htmlFor="staff-email">
          {messages.settings.staff.email}
          <span className="ml-1 text-destructive-text" aria-hidden>
            *
          </span>
        </Label>
        <Input
          id="staff-email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="off"
          required
          aria-required
          aria-invalid={invalid("email") || undefined}
        />
        <FieldError state={state} name="email" />
      </div>

      <div className="space-y-2">
        <Label htmlFor="staff-role">
          {messages.settings.staff.role}
          <span className="ml-1 text-destructive-text" aria-hidden>
            *
          </span>
        </Label>
        <Select name="role" defaultValue={roles[0]} required>
          <SelectTrigger id="staff-role" aria-required className="h-10 w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {roles.map((role) => (
              <SelectItem key={role} value={role}>
                {messages.roles[role]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {roles.length === 2 ? (
          <p className="text-xs text-muted-foreground">{messages.settings.staff.roleAdminHint}</p>
        ) : null}
        <FieldError state={state} name="role" />
      </div>

      <div className="space-y-2">
        <Label htmlFor="staff-password">
          {messages.settings.staff.password}
          <span className="ml-1 text-destructive-text" aria-hidden>
            *
          </span>
        </Label>
        <Input
          id="staff-password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={12}
          maxLength={128}
          required
          aria-required
          aria-invalid={invalid("password") || undefined}
          aria-describedby="staff-password-hint"
        />
        <p id="staff-password-hint" className="text-xs text-muted-foreground">
          {messages.settings.staff.passwordHint}
        </p>
        <FieldError state={state} name="password" />
      </div>

      <FormFeedback state={state} />

      <div className="flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={onDone} disabled={pending}>
          {messages.common.cancel}
        </Button>
        <Button type="submit" disabled={pending} aria-busy={pending}>
          {pending ? (
            <>
              <LoaderCircle className="size-4 animate-spin" aria-hidden />
              {messages.common.creating}
            </>
          ) : (
            messages.settings.staff.submitAdd
          )}
        </Button>
      </div>
    </form>
  );
}

export function StaffDialog({ roles }: { roles: OutletRole[] }) {
  const [open, setOpen] = useState(false);
  const availableRoles = roles.length > 0 ? roles : (["cashier"] as OutletRole[]);

  return (
    <>
      <Button type="button" onClick={() => setOpen(true)}>
        <UserPlus className="size-4" aria-hidden />
        {messages.settings.staff.newStaff}
      </Button>
      <DialogShell
        open={open}
        onOpenChange={setOpen}
        title={messages.settings.staff.addTitle}
        description={messages.settings.staff.addDescription}
        size="lg"
      >
        {open ? <StaffForm roles={availableRoles} onDone={() => setOpen(false)} /> : null}
      </DialogShell>
    </>
  );
}
