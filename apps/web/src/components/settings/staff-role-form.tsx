"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import type { MembershipSummary, OutletRole } from "@workshop/contracts";
import { IDLE_ACTION_STATE, type ActionState } from "@/lib/action-result";
import { messages } from "@/lib/messages";
import { updateStaffRoleAction } from "@/app/(backoffice)/settings/actions";
import { FormFeedback } from "@/components/form-feedback";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";

export function StaffRoleForm({
  membership,
  roles,
}: {
  membership: MembershipSummary;
  roles: OutletRole[];
}) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState<ActionState<{ id: string }>, FormData>(
    updateStaffRoleAction,
    IDLE_ACTION_STATE,
  );

  useEffect(() => {
    if (state.status === "success") router.refresh();
  }, [state, router]);

  return (
    <form action={formAction} className="flex flex-col gap-2">
      <input type="hidden" name="membershipId" value={membership.id} />
      <div className="flex items-center gap-2">
        <label htmlFor={`role-${membership.id}`} className="sr-only">
          {messages.settings.staff.role}
        </label>
        <Select
          id={`role-${membership.id}`}
          name="role"
          defaultValue={membership.role}
          className="h-9 min-w-28"
        >
          {roles.map((role) => (
            <option key={role} value={role}>
              {messages.roles[role]}
            </option>
          ))}
        </Select>
        <Button type="submit" variant="outline" size="sm" disabled={pending} aria-busy={pending}>
          {pending ? messages.common.saving : messages.settings.staff.saveRole}
        </Button>
      </div>
      <FormFeedback state={state} />
    </form>
  );
}
