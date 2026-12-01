"use client";

import type { AssignableStaffRole, CreateUserRequest, Outlet } from "@workshop-pos/contracts";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

import { NETWORK_ERROR_MESSAGE, readApiError, type FormErrorState } from "@/components/auth/api-error";
import { ASSIGNABLE_ROLES, OUTLET_SCOPED_ROLES, ROLE_LABELS } from "@/components/auth/labels";
import { Field } from "@/components/back-office/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface UserCreateFormProps {
  outlets: Outlet[];
}

interface CreateFields {
  name: string;
  email: string;
  username: string;
  phone: string;
  password: string;
}

const EMPTY_FIELDS: CreateFields = {
  name: "",
  email: "",
  username: "",
  phone: "",
  password: "",
};

export function UserCreateForm({ outlets }: UserCreateFormProps) {
  const router = useRouter();
  const fieldId = useId();
  const summaryRef = useRef<HTMLDivElement>(null);

  const [fields, setFields] = useState<CreateFields>(EMPTY_FIELDS);
  const [role, setRole] = useState<AssignableStaffRole | "">("");
  const [outletIds, setOutletIds] = useState<string[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<FormErrorState | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const needsOutlet = role !== "" && OUTLET_SCOPED_ROLES[role];

  useEffect(() => {
    if (error) summaryRef.current?.focus();
  }, [error]);

  function updateField(key: keyof CreateFields, value: string) {
    setFields((current) => ({ ...current, [key]: value }));
  }

  function toggleOutlets(outletId: string) {
    setOutletIds((current) =>
      current.includes(outletId) ? current.filter((value) => value !== outletId) : [...current, outletId],
    );
  }

  async function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    setError(null);
    setSuccess(null);

    if (role === "") {
      setError({
        message: "Periksa kembali isian Anda.",
        fieldErrors: { role: ["Peran wajib dipilih."] },
      });
      return;
    }

    if (OUTLET_SCOPED_ROLES[role] && outletIds.length === 0) {
      setError({
        message: "Periksa kembali isian Anda.",
        fieldErrors: { outletIds: ["Kasir dan mekanik harus ditugaskan ke minimal satu outlet."] },
      });
      return;
    }

    const username = fields.username.trim();
    const payload: CreateUserRequest = {
      name: fields.name.trim(),
      email: fields.email.trim(),
      phone: fields.phone.trim(),
      password: fields.password,
      role,
      outletIds,
      ...(username.length > 0 ? { username } : {}),
    };

    setPending(true);

    try {
      const response = await fetch("/api/v1/users", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        setError(await readApiError(response));
        return;
      }

      setFields(EMPTY_FIELDS);
      setRole("");
      setOutletIds([]);
      setSuccess("Pengguna dibuat.");
      router.refresh();
    } catch {
      setError({ message: NETWORK_ERROR_MESSAGE, fieldErrors: {} });
    } finally {
      setPending(false);
    }
  }

  const fieldError = (key: string): string | undefined => error?.fieldErrors[key]?.[0];
  const nameError = fieldError("name");
  const emailError = fieldError("email");
  const usernameError = fieldError("username");
  const phoneError = fieldError("phone");
  const passwordError = fieldError("password");
  const roleError = fieldError("role");
  const outletError = fieldError("outletIds");

  const summaryMessages = error
    ? Array.from(new Set([error.message, ...Object.values(error.fieldErrors).flat()]))
    : [];

  return (
    <section className="bo-panel" aria-labelledby="create-user-title" id="tambah-pengguna">
      <div className="bo-panel__header">
        <h2 className="bo-panel__title" id="create-user-title">
          Tambah pengguna
        </h2>
        <span className="bo-panel__meta">Peran Pemilik hanya dibuat lewat penyediaan akun.</span>
      </div>
      <div className="bo-panel__body">
        {error ? (
          <div
            className="bo-alert bo-alert--danger"
            role="alert"
            ref={summaryRef}
            tabIndex={-1}
            aria-labelledby="create-user-error-title"
          >
            <p id="create-user-error-title">
              <strong>Pengguna belum tersimpan.</strong> Perbaiki isian berikut.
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
            <Field label="Nama" htmlFor={`${fieldId}-name`} required error={nameError}>
              <Input
                id={`${fieldId}-name`}
                name="name"
                value={fields.name}
                onChange={(event) => updateField("name", event.target.value)}
                autoComplete="name"
                aria-invalid={nameError ? true : undefined}
                aria-describedby={nameError ? `${fieldId}-name-error` : undefined}
                required
              />
            </Field>

            <Field label="Email" htmlFor={`${fieldId}-email`} required error={emailError}>
              <Input
                id={`${fieldId}-email`}
                name="email"
                type="email"
                value={fields.email}
                onChange={(event) => updateField("email", event.target.value)}
                autoComplete="off"
                aria-invalid={emailError ? true : undefined}
                aria-describedby={emailError ? `${fieldId}-email-error` : undefined}
                required
              />
            </Field>

            <Field
              label="Nama pengguna (opsional)"
              htmlFor={`${fieldId}-username`}
              hint="Huruf kecil, angka, titik, garis bawah, atau tanda hubung. Bisa dipakai untuk masuk."
              error={usernameError}
            >
              <Input
                id={`${fieldId}-username`}
                name="username"
                value={fields.username}
                onChange={(event) => updateField("username", event.target.value)}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                aria-invalid={usernameError ? true : undefined}
                aria-describedby={
                  usernameError
                    ? `${fieldId}-username-error`
                    : `${fieldId}-username-hint`
                }
              />
            </Field>

            <Field
              label="Nomor HP"
              htmlFor={`${fieldId}-phone`}
              required
              hint="Contoh: 0812 3456 7890."
              error={phoneError}
            >
              <Input
                id={`${fieldId}-phone`}
                name="phone"
                type="tel"
                inputMode="tel"
                value={fields.phone}
                onChange={(event) => updateField("phone", event.target.value)}
                autoComplete="tel"
                aria-invalid={phoneError ? true : undefined}
                aria-describedby={
                  phoneError ? `${fieldId}-phone-error` : `${fieldId}-phone-hint`
                }
                required
              />
            </Field>

            <Field
              label="Kata sandi sementara"
              htmlFor={`${fieldId}-password`}
              required
              hint="Minimal 8 karakter, memuat huruf dan angka. Sampaikan kepada pengguna setelah akun dibuat."
              error={passwordError}
            >
              <Input
                id={`${fieldId}-password`}
                name="password"
                type="password"
                value={fields.password}
                onChange={(event) => updateField("password", event.target.value)}
                autoComplete="new-password"
                aria-invalid={passwordError ? true : undefined}
                aria-describedby={
                  passwordError
                    ? `${fieldId}-password-error`
                    : `${fieldId}-password-hint`
                }
                required
              />
            </Field>

            <Field label="Peran" htmlFor={`${fieldId}-role`} required error={roleError}>
              <select
                className="bo-select"
                id={`${fieldId}-role`}
                name="role"
                value={role}
                onChange={(event) => setRole(event.target.value as AssignableStaffRole | "")}
                aria-invalid={roleError ? true : undefined}
                aria-describedby={roleError ? `${fieldId}-role-error` : undefined}
                required
              >
                <option value="">Pilih peran</option>
                {ASSIGNABLE_ROLES.map((value) => (
                  <option key={value} value={value}>
                    {ROLE_LABELS[value]}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <fieldset
            className="bo-fieldset"
            aria-describedby={`${fieldId}-outlets-help${outletError ? ` ${fieldId}-outlets-error` : ""}`}
          >
            <legend className="bo-field__label">Outlet</legend>
            <p className="bo-form-hint bo-form-hint--inline" id={`${fieldId}-outlets-help`}>
              {needsOutlet
                ? "Kasir dan mekanik harus ditugaskan ke minimal satu outlet."
                : "Pilih outlet yang dapat diakses pengguna. Admin dan Pemilik melihat semua outlet."}{" "}
              Outlet nonaktif tidak dapat ditugaskan.
            </p>
            <div className="bo-checkbox-list">
              {outlets.map((outlet) => (
                <label className="bo-checkbox" key={outlet.id}>
                  <input
                    type="checkbox"
                    name="outletIds"
                    value={outlet.id}
                    checked={outletIds.includes(outlet.id)}
                    disabled={!outlet.isActive}
                    onChange={() => toggleOutlets(outlet.id)}
                  />
                  <span>
                    {outlet.name}
                    {outlet.isActive ? "" : " (nonaktif)"}
                  </span>
                </label>
              ))}
            </div>
            {outletError ? (
              <p className="bo-field__error" id={`${fieldId}-outlets-error`}>
                {outletError}
              </p>
            ) : null}
          </fieldset>

          <div className="bo-form-actions">
            <Button variant="primary" type="submit" disabled={pending}>
              {pending ? "Menyimpan…" : "Simpan pengguna"}
            </Button>
            {pending ? (
              <p className="bo-form-hint bo-form-hint--inline" role="status">
                Menyimpan perubahan akses…
              </p>
            ) : null}
          </div>
        </form>
      </div>
    </section>
  );
}
