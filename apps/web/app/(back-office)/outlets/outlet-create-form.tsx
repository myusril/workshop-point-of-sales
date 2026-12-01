"use client";

import type { CreateOutletRequest } from "@workshop-pos/contracts";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

import { NETWORK_ERROR_MESSAGE, readApiError, type FormErrorState } from "@/components/auth/api-error";
import { Field } from "@/components/back-office/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

interface OutletCreateFormProps {
  outletCount: number;
}

export function OutletCreateForm({ outletCount }: OutletCreateFormProps) {
  const router = useRouter();
  const fieldId = useId();
  const summaryRef = useRef<HTMLDivElement>(null);

  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<FormErrorState | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (error) summaryRef.current?.focus();
  }, [error]);

  async function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    setError(null);
    setSuccess(null);

    const trimmedAddress = address.trim();
    const trimmedPhone = phone.trim();
    const payload: CreateOutletRequest = {
      name: name.trim(),
      isActive,
      ...(trimmedAddress.length > 0 ? { address: trimmedAddress } : {}),
      ...(trimmedPhone.length > 0 ? { phone: trimmedPhone } : {}),
    };

    setPending(true);

    try {
      const response = await fetch("/api/v1/outlets", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        setError(await readApiError(response));
        return;
      }

      setName("");
      setAddress("");
      setPhone("");
      setIsActive(true);
      setSuccess("Outlet dibuat.");
      router.refresh();
    } catch {
      setError({ message: NETWORK_ERROR_MESSAGE, fieldErrors: {} });
    } finally {
      setPending(false);
    }
  }

  const nameError = error?.fieldErrors.name?.[0];
  const addressError = error?.fieldErrors.address?.[0];
  const phoneError = error?.fieldErrors.phone?.[0];
  const summaryMessages = error
    ? Array.from(new Set([error.message, ...Object.values(error.fieldErrors).flat()]))
    : [];

  return (
    <section className="bo-panel" aria-labelledby="create-outlet-title" id="tambah-outlet">
      <div className="bo-panel__header">
        <h2 className="bo-panel__title" id="create-outlet-title">
          Tambah outlet
        </h2>
        <span className="bo-panel__meta">
          {outletCount === 0 ? "Outlet pertama" : `${outletCount} outlet terdaftar`}
        </span>
      </div>
      <div className="bo-panel__body">
        {error ? (
          <div
            className="bo-alert bo-alert--danger"
            role="alert"
            ref={summaryRef}
            tabIndex={-1}
            aria-labelledby="create-outlet-error-title"
          >
            <p id="create-outlet-error-title">
              <strong>Outlet belum tersimpan.</strong> Perbaiki isian berikut.
            </p>
            <ul>
              {summaryMessages.map((message) => (
                <li key={message}>{message}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {success ? (
          <p className="bo-alert bo-alert--success" role="status">
            {success}
          </p>
        ) : null}

        <form onSubmit={submit} aria-busy={pending} noValidate>
          <div className="bo-form-grid">
            <Field
              label="Nama outlet"
              htmlFor={`${fieldId}-name`}
              required
              error={nameError}
            >
              <Input
                id={`${fieldId}-name`}
                name="name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                aria-invalid={nameError ? true : undefined}
                aria-describedby={nameError ? `${fieldId}-name-error` : undefined}
                required
              />
            </Field>

            <Field label="Nomor HP (opsional)" htmlFor={`${fieldId}-phone`} error={phoneError}>
              <Input
                id={`${fieldId}-phone`}
                name="phone"
                type="tel"
                inputMode="tel"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                aria-invalid={phoneError ? true : undefined}
                aria-describedby={phoneError ? `${fieldId}-phone-error` : undefined}
              />
            </Field>

            <Field label="Alamat (opsional)" htmlFor={`${fieldId}-address`} error={addressError}>
              <Textarea
                id={`${fieldId}-address`}
                name="address"
                rows={2}
                value={address}
                onChange={(event) => setAddress(event.target.value)}
                aria-invalid={addressError ? true : undefined}
                aria-describedby={addressError ? `${fieldId}-address-error` : undefined}
              />
            </Field>
          </div>

          <fieldset className="bo-fieldset">
            <legend className="bo-field__label">Status</legend>
            <label className="bo-checkbox">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(event) => setIsActive(event.target.checked)}
              />
              <span>Aktif dan dapat dipilih sebagai outlet kerja</span>
            </label>
          </fieldset>

          <div className="bo-form-actions">
            <Button variant="primary" type="submit" disabled={pending}>
              {pending ? "Menyimpan…" : "Simpan outlet"}
            </Button>
            {pending ? (
              <p className="bo-form-hint bo-form-hint--inline" role="status">
                Menyimpan outlet…
              </p>
            ) : null}
          </div>
        </form>
      </div>
    </section>
  );
}
