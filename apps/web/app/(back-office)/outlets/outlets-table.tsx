"use client";

import type { Outlet, UpdateOutletRequest } from "@workshop-pos/contracts";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";

import { NETWORK_ERROR_MESSAGE, readApiError, type FormErrorState } from "@/components/auth/api-error";
import { formatDate } from "@/components/auth/labels";
import { DataTable, type DataTableColumn } from "@/components/back-office/data-table";
import { Field } from "@/components/back-office/field";
import { StatusChip } from "@/components/back-office/status-chip";
import { StatusToast } from "@/components/back-office/status-toast";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

interface OutletsTableProps {
  outlets: Outlet[];
}

interface OutletEditState {
  name: string;
  address: string;
  phone: string;
  isActive: boolean;
}

function editStateFor(outlet: Outlet): OutletEditState {
  return {
    name: outlet.name,
    address: outlet.address ?? "",
    phone: outlet.phone ?? "",
    isActive: outlet.isActive,
  };
}

/**
 * Ruled outlet list. One controlled edit dialog serves both the table and the
 * stacked record list, so no per-row dialog is mounted twice. Outlet status is
 * text plus tone, never colour alone.
 */
export function OutletsTable({ outlets }: OutletsTableProps) {
  const router = useRouter();
  const fieldId = useId();
  const summaryRef = useRef<HTMLDivElement>(null);
  const editTriggerRef = useRef<HTMLButtonElement | null>(null);

  const [editing, setEditing] = useState<Outlet | null>(null);
  const [edit, setEdit] = useState<OutletEditState>({ name: "", address: "", phone: "", isActive: true });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<FormErrorState | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (error) summaryRef.current?.focus();
  }, [error]);

  function openEdit(outlet: Outlet) {
    setEdit(editStateFor(outlet));
    setError(null);
    setEditing(outlet);
  }

  function closeEdit() {
    if (pending) return;
    setEditing(null);
    setError(null);
  }

  async function save(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !editing) return;

    setError(null);

    const trimmedAddress = edit.address.trim();
    const trimmedPhone = edit.phone.trim();
    const body: UpdateOutletRequest = {
      name: edit.name.trim(),
      address: trimmedAddress.length > 0 ? trimmedAddress : null,
      phone: trimmedPhone.length > 0 ? trimmedPhone : null,
      isActive: edit.isActive,
    };

    setPending(true);

    try {
      const response = await fetch(`/api/v1/outlets/${editing.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        setError(await readApiError(response));
        return;
      }

      setEditing(null);
      setFeedback("Outlet diperbarui.");
      router.refresh();
    } catch {
      setError({ message: NETWORK_ERROR_MESSAGE, fieldErrors: {} });
    } finally {
      setPending(false);
    }
  }

  const fieldError = (key: string): string | undefined => error?.fieldErrors[key]?.[0];

  const columns = useMemo<DataTableColumn<Outlet>[]>(
    () => [
      {
        id: "name",
        header: "Nama outlet",
        cell: (outlet) => <span className="bo-cell-name__primary">{outlet.name}</span>,
      },
      {
        id: "address",
        header: "Alamat",
        cell: (outlet) => <span className="bo-cell-wrap">{outlet.address ?? "—"}</span>,
      },
      {
        id: "phone",
        header: "Telepon",
        cell: (outlet) => <span className="bo-cell-mono">{outlet.phone ?? "—"}</span>,
      },
      {
        id: "status",
        header: "Status",
        cell: (outlet) => (
          <StatusChip tone={outlet.isActive ? "success" : "neutral"}>
            {outlet.isActive ? "Aktif" : "Nonaktif"}
          </StatusChip>
        ),
      },
      {
        id: "createdAt",
        header: "Dibuat",
        cell: (outlet) => <span className="bo-nowrap">{formatDate(outlet.createdAt)}</span>,
      },
      {
        id: "actions",
        header: "Aksi",
        sticky: true,
        className: "bo-cell-actions",
        cell: (outlet) => (
          <div className="bo-row-actions">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              aria-label={`Ubah ${outlet.name}`}
              onClick={(event) => {
                editTriggerRef.current = event.currentTarget;
                openEdit(outlet);
              }}
            >
              Ubah
            </Button>
          </div>
        ),
      },
    ],
    [],
  );

  const summaryMessages = error
    ? Array.from(new Set([error.message, ...Object.values(error.fieldErrors).flat()]))
    : [];

  return (
    <>
      <DataTable
        caption="Daftar outlet bengkel"
        columns={columns}
        data={outlets}
        getRowKey={(outlet) => outlet.id}
      />

      <Dialog
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) closeEdit();
        }}
      >
        <DialogContent
          aria-describedby={`${fieldId}-edit-lead`}
          onInteractOutside={(event) => {
            event.preventDefault();
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            editTriggerRef.current?.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>Ubah {editing?.name ?? "outlet"}</DialogTitle>
            <DialogDescription id={`${fieldId}-edit-lead`}>
              Outlet nonaktif tidak ditawarkan sebagai outlet kerja, tetapi riwayat transaksinya tetap
              tersimpan.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={save} noValidate>
            <div className="bo-dialog__body">
              {error ? (
                <div
                  className="bo-alert bo-alert--danger"
                  role="alert"
                  ref={summaryRef}
                  tabIndex={-1}
                  aria-labelledby={`${fieldId}-error-title`}
                >
                  <p id={`${fieldId}-error-title`}>
                    <strong>Outlet belum tersimpan.</strong> Perbaiki isian berikut.
                  </p>
                  <ul>
                    {summaryMessages.map((message) => (
                      <li key={message}>{message}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <Field label="Nama outlet" htmlFor={`${fieldId}-edit-name`} required error={fieldError("name")}>
                <Input
                  id={`${fieldId}-edit-name`}
                  value={edit.name}
                  onChange={(event) => setEdit((current) => ({ ...current, name: event.target.value }))}
                  aria-invalid={fieldError("name") ? true : undefined}
                  aria-describedby={fieldError("name") ? `${fieldId}-edit-name-error` : undefined}
                  required
                />
              </Field>

              <Field
                label="Alamat (opsional)"
                htmlFor={`${fieldId}-edit-address`}
                error={fieldError("address")}
              >
                <Textarea
                  id={`${fieldId}-edit-address`}
                  rows={2}
                  value={edit.address}
                  onChange={(event) => setEdit((current) => ({ ...current, address: event.target.value }))}
                  aria-invalid={fieldError("address") ? true : undefined}
                  aria-describedby={fieldError("address") ? `${fieldId}-edit-address-error` : undefined}
                />
              </Field>

              <Field label="Nomor HP (opsional)" htmlFor={`${fieldId}-edit-phone`} error={fieldError("phone")}>
                <Input
                  id={`${fieldId}-edit-phone`}
                  type="tel"
                  inputMode="tel"
                  value={edit.phone}
                  onChange={(event) => setEdit((current) => ({ ...current, phone: event.target.value }))}
                  aria-invalid={fieldError("phone") ? true : undefined}
                  aria-describedby={fieldError("phone") ? `${fieldId}-edit-phone-error` : undefined}
                />
              </Field>

              <fieldset className="bo-fieldset">
                <legend className="bo-field__label">Status</legend>
                <label className="bo-checkbox">
                  <input
                    type="checkbox"
                    checked={edit.isActive}
                    onChange={(event) =>
                      setEdit((current) => ({ ...current, isActive: event.target.checked }))
                    }
                  />
                  <span>Aktif dan dapat dipilih sebagai outlet kerja</span>
                </label>
              </fieldset>
            </div>
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={closeEdit} disabled={pending}>
                Batal
              </Button>
              <Button variant="primary" type="submit" disabled={pending}>
                {pending ? "Menyimpan…" : "Simpan perubahan"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {feedback ? (
        <StatusToast
          message={feedback}
          onDismiss={() => {
            setFeedback(null);
          }}
        />
      ) : null}
    </>
  );
}
