"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Plus } from "lucide-react";
import type { Vehicle } from "@workshop/contracts";
import { IDLE_ACTION_STATE, fieldError, type ActionState } from "@/lib/action-result";
import { messages } from "@/lib/messages";
import { createVehicleAction, updateVehicleAction } from "@/app/(backoffice)/customers/actions";
import { FormFeedback, FieldError } from "@/components/form-feedback";
import { Button } from "@/components/ui/button";
import { DialogShell } from "@/components/dialog-shell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type VehicleDialogProps = {
  mode: "create" | "edit";
  customerId: string;
  vehicle?: Vehicle;
  triggerLabel?: string;
  triggerVariant?: "default" | "outline" | "ghost" | "secondary";
  showIcon?: boolean;
};

type VehicleFormState = ActionState<{ id: string; customerId: string }>;

function VehicleForm({
  mode,
  customerId,
  vehicle,
  onDone,
}: {
  mode: "create" | "edit";
  customerId: string;
  vehicle?: Vehicle;
  onDone: () => void;
}) {
  const router = useRouter();
  const action = mode === "create" ? createVehicleAction : updateVehicleAction;
  const [state, formAction, pending] = useActionState<VehicleFormState, FormData>(
    action,
    IDLE_ACTION_STATE,
  );

  useEffect(() => {
    if (state.status !== "success") return;
    const timer = setTimeout(() => {
      onDone();
      router.push(
        `/customers/${customerId}?notice=${mode === "create" ? "vehicle-created" : "vehicle-updated"}`,
      );
    }, 550);
    return () => clearTimeout(timer);
  }, [state, customerId, mode, onDone, router]);

  const invalid = (name: string) => Boolean(fieldError(state, name));

  return (
    <form action={formAction} className="space-y-4" noValidate>
      <input type="hidden" name="customerId" value={customerId} />
      {mode === "edit" && vehicle ? (
        <input type="hidden" name="vehicleId" value={vehicle.id} />
      ) : null}

      <div className="space-y-2">
        <Label htmlFor="vehicle-plate">
          {messages.customers.vehicleForm.plate}
          <span className="ml-1 text-destructive-text" aria-hidden>
            *
          </span>
        </Label>
        <Input
          id="vehicle-plate"
          name="plateNumber"
          defaultValue={vehicle?.plateNumber ?? ""}
          placeholder={messages.customers.vehicleForm.platePlaceholder}
          autoCapitalize="characters"
          required
          aria-required
          aria-invalid={invalid("plateNumber") || undefined}
          aria-describedby={invalid("plateNumber") ? "plateNumber-error" : undefined}
          autoFocus
        />
        <FieldError state={state} name="plateNumber" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="vehicle-make">{messages.customers.vehicleForm.make}</Label>
          <Input
            id="vehicle-make"
            name="make"
            defaultValue={vehicle?.make ?? ""}
            placeholder={messages.customers.vehicleForm.makePlaceholder}
            aria-invalid={invalid("make") || undefined}
          />
          <FieldError state={state} name="make" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="vehicle-model">{messages.customers.vehicleForm.model}</Label>
          <Input
            id="vehicle-model"
            name="model"
            defaultValue={vehicle?.model ?? ""}
            placeholder={messages.customers.vehicleForm.modelPlaceholder}
            aria-invalid={invalid("model") || undefined}
          />
          <FieldError state={state} name="model" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="vehicle-year">{messages.customers.vehicleForm.year}</Label>
          <Input
            id="vehicle-year"
            name="modelYear"
            type="number"
            inputMode="numeric"
            min={1900}
            max={2100}
            step={1}
            defaultValue={vehicle?.modelYear ?? ""}
            placeholder={messages.customers.vehicleForm.yearPlaceholder}
            aria-invalid={invalid("modelYear") || undefined}
          />
          <FieldError state={state} name="modelYear" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="vehicle-color">{messages.customers.vehicleForm.color}</Label>
          <Input
            id="vehicle-color"
            name="color"
            defaultValue={vehicle?.color ?? ""}
            placeholder={messages.customers.vehicleForm.colorPlaceholder}
            aria-invalid={invalid("color") || undefined}
          />
          <FieldError state={state} name="color" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="vehicle-vin">{messages.customers.vehicleForm.vin}</Label>
          <Input
            id="vehicle-vin"
            name="vin"
            defaultValue={vehicle?.vin ?? ""}
            placeholder={messages.customers.vehicleForm.vinPlaceholder}
            aria-invalid={invalid("vin") || undefined}
          />
          <FieldError state={state} name="vin" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="vehicle-odometer">{messages.customers.vehicleForm.odometer}</Label>
          <Input
            id="vehicle-odometer"
            name="lastOdometer"
            type="number"
            inputMode="numeric"
            min={0}
            max={10_000_000}
            step={1}
            defaultValue={vehicle?.lastOdometer ?? ""}
            placeholder={messages.customers.vehicleForm.odometerPlaceholder}
            aria-invalid={invalid("lastOdometer") || undefined}
          />
          <FieldError state={state} name="lastOdometer" />
        </div>
      </div>

      {state.status === "error" && state.existingVehicleId ? (
        <div className="space-y-2">
          <FormFeedback state={state} />
          <p className="text-xs text-muted-foreground">
            {messages.customers.vehicleForm.duplicateDescription}
          </p>
        </div>
      ) : (
        <FormFeedback state={state} />
      )}

      <div className="flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={onDone} disabled={pending}>
          {messages.common.cancel}
        </Button>
        <Button type="submit" disabled={pending} aria-busy={pending}>
          {pending ? (
            <>
              <LoaderCircle className="size-4 animate-spin" aria-hidden />
              {messages.common.saving}
            </>
          ) : mode === "create" ? (
            messages.customers.vehicleForm.submitCreate
          ) : (
            messages.customers.vehicleForm.submitEdit
          )}
        </Button>
      </div>
    </form>
  );
}

export function VehicleDialog({
  mode,
  customerId,
  vehicle,
  triggerLabel,
  triggerVariant = "default",
  showIcon = false,
}: VehicleDialogProps) {
  const [open, setOpen] = useState(false);
  const label = triggerLabel ?? messages.customers.detail.addVehicle;

  return (
    <>
      <Button type="button" variant={triggerVariant} onClick={() => setOpen(true)}>
        {showIcon ? <Plus className="size-4" aria-hidden /> : null}
        {label}
      </Button>
      <DialogShell
        open={open}
        onOpenChange={setOpen}
        title={
          mode === "create"
            ? messages.customers.vehicleForm.createTitle
            : messages.customers.vehicleForm.editTitle
        }
        description={
          mode === "create"
            ? messages.customers.vehicleForm.createDescription
            : messages.customers.vehicleForm.editDescription
        }
      >
        {open ? (
          <VehicleForm
            mode={mode}
            customerId={customerId}
            vehicle={vehicle}
            onDone={() => setOpen(false)}
          />
        ) : null}
      </DialogShell>
    </>
  );
}
