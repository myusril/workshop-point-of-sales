"use client";

import {
  unlockUserResponseSchema,
  type AssignableStaffRole,
  type Outlet,
  type UpdateUserRequest,
  type UserSummary,
} from "@workshop-pos/contracts";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";

import { NETWORK_ERROR_MESSAGE, readApiError, type FormErrorState } from "@/components/auth/api-error";
import {
  ASSIGNABLE_ROLES,
  formatDate,
  OUTLET_SCOPED_ROLES,
  ROLE_LABELS,
} from "@/components/auth/labels";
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

interface UsersTableProps {
  users: UserSummary[];
  outlets: Outlet[];
}

interface EditState {
  name: string;
  email: string;
  username: string;
  phone: string;
  role: AssignableStaffRole | "";
  outletIds: string[];
}

const DEACTIVATE_REASON_MIN = 10;

function editStateFor(user: UserSummary, activeOutletIds: string[]): EditState {
  return {
    name: user.name,
    email: user.email,
    username: user.username ?? "",
    phone: user.phone,
    role: user.role === "OWNER" ? "" : user.role,
    outletIds: user.outletIds.filter((id) => activeOutletIds.includes(id)),
  };
}

/**
 * One row-level unlock control. It keeps its own pending/error state so a
 * failed unlock reports on the row that asked, while edit and deactivation
 * share a single controlled dialog at the table root.
 */
function UnlockAction({
  user,
  onFeedback,
}: {
  user: UserSummary;
  onFeedback: (message: string) => void;
}) {
  const router = useRouter();
  const fieldId = useId();
  const [unlockPending, setUnlockPending] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);

  async function unlockAccount() {
    if (unlockPending) return;

    setUnlockPending(true);
    setUnlockError(null);

    try {
      const response = await fetch(`/api/v1/users/${user.id}/unlock`, { method: "POST" });

      if (!response.ok) {
        setUnlockError((await readApiError(response)).message);
        return;
      }

      const parsed = unlockUserResponseSchema.safeParse(await response.json());
      if (!parsed.success) {
        setUnlockError("Respons server tidak dikenali. Muat ulang halaman lalu coba lagi.");
        return;
      }

      // Both values are success: the account has no active lock either way.
      onFeedback("Akun berhasil dibuka.");
      router.refresh();
    } catch {
      setUnlockError(NETWORK_ERROR_MESSAGE);
    } finally {
      setUnlockPending(false);
    }
  }

  return (
    <div className="bo-row-action-group">
      <Button
        type="button"
        variant="secondary"
        size="sm"
        onClick={() => {
          void unlockAccount();
        }}
        disabled={unlockPending}
        aria-label={`Buka kunci ${user.name}`}
        aria-describedby={unlockPending ? `${fieldId}-unlock-pending` : undefined}
      >
        {unlockPending ? "Membuka…" : "Buka kunci"}
      </Button>
      {unlockPending ? (
        <p className="bo-form-hint bo-form-hint--inline" id={`${fieldId}-unlock-pending`} role="status">
          Membuka kunci akun…
        </p>
      ) : null}
      {unlockError ? (
        <p className="bo-alert bo-alert--danger" role="alert">
          {unlockError}
        </p>
      ) : null}
    </div>
  );
}

export function UsersTable({ users, outlets }: UsersTableProps) {
  const router = useRouter();
  const fieldId = useId();
  const editSummaryRef = useRef<HTMLDivElement>(null);
  const deactivateSummaryRef = useRef<HTMLDivElement>(null);
  const deactivateCancelRef = useRef<HTMLButtonElement>(null);
  const editTriggerRef = useRef<HTMLButtonElement | null>(null);
  const deactivateTriggerRef = useRef<HTMLButtonElement | null>(null);

  const outletNames = useMemo(
    () => new Map(outlets.map((outlet) => [outlet.id, outlet.name])),
    [outlets],
  );
  const activeOutletIds = useMemo(
    () => outlets.filter((outlet) => outlet.isActive).map((outlet) => outlet.id),
    [outlets],
  );

  const [editing, setEditing] = useState<UserSummary | null>(null);
  const [edit, setEdit] = useState<EditState>({
    name: "",
    email: "",
    username: "",
    phone: "",
    role: "",
    outletIds: [],
  });
  const [editPending, setEditPending] = useState(false);
  const [editError, setEditError] = useState<FormErrorState | null>(null);

  const [deactivating, setDeactivating] = useState<UserSummary | null>(null);
  const [reason, setReason] = useState("");
  const [deactivatePending, setDeactivatePending] = useState(false);
  const [deactivateError, setDeactivateError] = useState<FormErrorState | null>(null);

  const [feedback, setFeedback] = useState<string | null>(null);

  const isOwner = editing?.role === "OWNER";
  const editNeedsOutlet = edit.role !== "" && OUTLET_SCOPED_ROLES[edit.role];
  const reasonTooShort = reason.trim().length < DEACTIVATE_REASON_MIN;

  useEffect(() => {
    if (editError) editSummaryRef.current?.focus();
  }, [editError]);

  useEffect(() => {
    if (deactivateError) deactivateSummaryRef.current?.focus();
  }, [deactivateError]);

  const openEdit = useCallback(
    (user: UserSummary) => {
      setEdit(editStateFor(user, activeOutletIds));
      setEditError(null);
      setEditing(user);
    },
    [activeOutletIds],
  );

  function closeEdit() {
    if (editPending) return;
    setEditing(null);
    setEditError(null);
  }

  const openDeactivate = useCallback((user: UserSummary) => {
    setReason("");
    setDeactivateError(null);
    setDeactivating(user);
  }, []);

  function closeDeactivate() {
    if (deactivatePending) return;
    setDeactivating(null);
    setDeactivateError(null);
  }

  function toggleEditOutlet(outletId: string) {
    setEdit((current) => ({
      ...current,
      outletIds: current.outletIds.includes(outletId)
        ? current.outletIds.filter((value) => value !== outletId)
        : [...current.outletIds, outletId],
    }));
  }

  async function saveEdit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (editPending || !editing) return;

    setEditError(null);

    if (!isOwner && edit.role === "") {
      setEditError({ message: "Periksa kembali isian Anda.", fieldErrors: { role: ["Peran wajib dipilih."] } });
      return;
    }

    if (editNeedsOutlet && edit.outletIds.length === 0) {
      setEditError({
        message: "Periksa kembali isian Anda.",
        fieldErrors: { outletIds: ["Kasir dan mekanik harus ditugaskan ke minimal satu outlet."] },
      });
      return;
    }

    const body: UpdateUserRequest = {
      name: edit.name.trim(),
      email: edit.email.trim(),
      username: edit.username.trim().length > 0 ? edit.username.trim() : null,
      phone: edit.phone.trim(),
    };

    if (!isOwner && edit.role !== "") {
      body.role = edit.role;
      body.outletIds = edit.outletIds;
    }

    setEditPending(true);

    try {
      const response = await fetch(`/api/v1/users/${editing.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        setEditError(await readApiError(response));
        return;
      }

      setEditing(null);
      setFeedback("Pengguna diperbarui.");
      router.refresh();
    } catch {
      setEditError({ message: NETWORK_ERROR_MESSAGE, fieldErrors: {} });
    } finally {
      setEditPending(false);
    }
  }

  async function confirmDeactivate(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (deactivatePending || reasonTooShort || !deactivating) return;

    setDeactivatePending(true);
    setDeactivateError(null);

    try {
      const response = await fetch(`/api/v1/users/${deactivating.id}/deactivate`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ reason: reason.trim() }),
      });

      if (!response.ok) {
        setDeactivateError(await readApiError(response));
        return;
      }

      setDeactivating(null);
      setFeedback("Akses dicabut. Sesi aktif telah diakhiri.");
      router.refresh();
    } catch {
      setDeactivateError({ message: NETWORK_ERROR_MESSAGE, fieldErrors: {} });
    } finally {
      setDeactivatePending(false);
    }
  }

  const editFieldError = (key: string): string | undefined => editError?.fieldErrors[key]?.[0];
  const editSummary = editError
    ? Array.from(new Set([editError.message, ...Object.values(editError.fieldErrors).flat()]))
    : [];

  const columns = useMemo<DataTableColumn<UserSummary>[]>(
    () => [
    {
      id: "user",
      header: "Pengguna",
      cell: (user) => (
        <div className="bo-cell-name">
          <span className="bo-cell-name__primary">{user.name}</span>
          <span className="bo-cell-sub bo-cell-wrap">{user.email}</span>
          {user.username ? <span className="bo-cell-sub">@{user.username}</span> : null}
        </div>
      ),
    },
    {
      id: "role",
      header: "Peran",
      cell: (user) => <StatusChip tone={user.role === "OWNER" ? "info" : "neutral"}>{ROLE_LABELS[user.role]}</StatusChip>,
    },
    {
      id: "outlets",
      header: "Outlet",
      cell: (user) => (
        <span className="bo-cell-wrap">
          {user.role === "OWNER" || user.role === "ADMIN"
            ? "Semua outlet"
            : user.outletIds.map((id) => outletNames.get(id) ?? "Outlet tidak dikenal").join(", ") ||
              "Belum ditugaskan"}
        </span>
      ),
    },
    {
      id: "status",
      header: "Status",
      cell: (user) => (
        <StatusChip tone={user.isActive ? "success" : "neutral"}>
          {user.isActive ? "Aktif" : "Nonaktif"}
        </StatusChip>
      ),
    },
    {
      id: "createdAt",
      header: "Dibuat",
      cell: (user) => <span className="bo-nowrap">{formatDate(user.createdAt)}</span>,
    },
    {
      id: "actions",
      header: "Aksi",
      sticky: true,
      className: "bo-cell-actions",
      cell: (user) => (
        <div className="bo-row-actions">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={(event) => {
              editTriggerRef.current = event.currentTarget;
              openEdit(user);
            }}
            aria-label={`Ubah ${user.name}`}
          >
            Ubah
          </Button>
          {user.role !== "OWNER" ? <UnlockAction user={user} onFeedback={setFeedback} /> : null}
          {user.isActive && user.role !== "OWNER" ? (
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={(event) => {
                deactivateTriggerRef.current = event.currentTarget;
                openDeactivate(user);
              }}
              aria-label={`Nonaktifkan ${user.name}`}
            >
              Nonaktifkan
            </Button>
          ) : null}
        </div>
      ),
    },
    ],
    [outletNames, openEdit, openDeactivate],
  );

  return (
    <>
      <DataTable
        caption="Daftar pengguna bengkel"
        columns={columns}
        data={users}
        getRowKey={(user) => user.id}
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
            <DialogTitle>Ubah {editing?.name ?? "pengguna"}</DialogTitle>
            <DialogDescription id={`${fieldId}-edit-lead`}>
              Perubahan peran dan outlet berlaku pada permintaan pengguna berikutnya.
              {isOwner ? " Peran Pemilik tidak dapat diubah." : ""}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={saveEdit} noValidate>
            <div className="bo-dialog__body">
              {editError ? (
                <div
                  className="bo-alert bo-alert--danger"
                  role="alert"
                  ref={editSummaryRef}
                  tabIndex={-1}
                  aria-labelledby={`${fieldId}-edit-error-title`}
                >
                  <p id={`${fieldId}-edit-error-title`}>
                    <strong>Pengguna belum tersimpan.</strong> Perbaiki isian berikut.
                  </p>
                  <ul>
                    {editSummary.map((message) => (
                      <li key={message}>{message}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <Field label="Nama" htmlFor={`${fieldId}-edit-name`} required error={editFieldError("name")}>
                <Input
                  id={`${fieldId}-edit-name`}
                  value={edit.name}
                  onChange={(event) => setEdit((current) => ({ ...current, name: event.target.value }))}
                  aria-invalid={editFieldError("name") ? true : undefined}
                  aria-describedby={editFieldError("name") ? `${fieldId}-edit-name-error` : undefined}
                  required
                />
              </Field>

              <Field label="Email" htmlFor={`${fieldId}-edit-email`} required error={editFieldError("email")}>
                <Input
                  id={`${fieldId}-edit-email`}
                  type="email"
                  value={edit.email}
                  onChange={(event) => setEdit((current) => ({ ...current, email: event.target.value }))}
                  aria-invalid={editFieldError("email") ? true : undefined}
                  aria-describedby={editFieldError("email") ? `${fieldId}-edit-email-error` : undefined}
                  required
                />
              </Field>

              <Field
                label="Nama pengguna (opsional)"
                htmlFor={`${fieldId}-edit-username`}
                error={editFieldError("username")}
              >
                <Input
                  id={`${fieldId}-edit-username`}
                  value={edit.username}
                  onChange={(event) =>
                    setEdit((current) => ({ ...current, username: event.target.value }))
                  }
                  autoCapitalize="none"
                  spellCheck={false}
                  aria-invalid={editFieldError("username") ? true : undefined}
                  aria-describedby={
                    editFieldError("username") ? `${fieldId}-edit-username-error` : undefined
                  }
                />
              </Field>

              <Field label="Nomor HP" htmlFor={`${fieldId}-edit-phone`} required error={editFieldError("phone")}>
                <Input
                  id={`${fieldId}-edit-phone`}
                  type="tel"
                  value={edit.phone}
                  onChange={(event) => setEdit((current) => ({ ...current, phone: event.target.value }))}
                  aria-invalid={editFieldError("phone") ? true : undefined}
                  aria-describedby={editFieldError("phone") ? `${fieldId}-edit-phone-error` : undefined}
                  required
                />
              </Field>

              {isOwner ? (
                <p className="bo-form-hint bo-form-hint--inline">
                  Akun Pemilik tidak dapat diubah perannya dan tidak dapat dinonaktifkan dari layar ini.
                </p>
              ) : (
                <>
                  <Field label="Peran" htmlFor={`${fieldId}-edit-role`} required error={editFieldError("role")}>
                    <select
                      className="bo-select"
                      id={`${fieldId}-edit-role`}
                      value={edit.role}
                      onChange={(event) =>
                        setEdit((current) => ({
                          ...current,
                          role: event.target.value as AssignableStaffRole | "",
                        }))
                      }
                      aria-invalid={editFieldError("role") ? true : undefined}
                      aria-describedby={editFieldError("role") ? `${fieldId}-edit-role-error` : undefined}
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
                  {edit.role === "ADMIN" ? (
                    <p className="bo-form-hint bo-form-hint--inline">
                      Admin melihat semua outlet dan dapat mengubah data operasional.
                    </p>
                  ) : null}

                  <fieldset
                    className="bo-fieldset"
                    aria-describedby={`${fieldId}-edit-outlet-help${
                      editFieldError("outletIds") ? ` ${fieldId}-edit-outlet-error` : ""
                    }`}
                  >
                    <legend className="bo-field__label">Outlet</legend>
                    <p className="bo-form-hint bo-form-hint--inline" id={`${fieldId}-edit-outlet-help`}>
                      {editNeedsOutlet
                        ? "Kasir dan mekanik harus ditugaskan ke minimal satu outlet aktif."
                        : "Pilih outlet yang dapat diakses pengguna."}{" "}
                      Outlet nonaktif tidak dapat ditugaskan.
                    </p>
                    <div className="bo-checkbox-list">
                      {outlets.map((outlet) => (
                        <label className="bo-checkbox" key={outlet.id}>
                          <input
                            type="checkbox"
                            checked={edit.outletIds.includes(outlet.id)}
                            disabled={!outlet.isActive}
                            onChange={() => toggleEditOutlet(outlet.id)}
                          />
                          <span>
                            {outlet.name}
                            {outlet.isActive ? "" : " (nonaktif)"}
                          </span>
                        </label>
                      ))}
                    </div>
                    {editFieldError("outletIds") ? (
                      <p className="bo-field__error" id={`${fieldId}-edit-outlet-error`}>
                        {editFieldError("outletIds")}
                      </p>
                    ) : null}
                  </fieldset>
                </>
              )}
            </div>
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={closeEdit} disabled={editPending}>
                Batal
              </Button>
              <Button variant="primary" type="submit" disabled={editPending}>
                {editPending ? "Menyimpan…" : "Simpan perubahan"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={deactivating !== null}
        onOpenChange={(open) => {
          if (!open) closeDeactivate();
        }}
      >
        <DialogContent
          destructive
          aria-describedby={`${fieldId}-deactivate-consequence`}
          onInteractOutside={(event) => {
            event.preventDefault();
          }}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            deactivateCancelRef.current?.focus();
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            deactivateTriggerRef.current?.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>Nonaktifkan {deactivating?.name ?? "pengguna"}?</DialogTitle>
            <DialogDescription id={`${fieldId}-deactivate-consequence`}>
              Sesi aktif akan diakhiri dan pengguna tidak dapat masuk lagi. Riwayat transaksi dan catatan
              audit tetap tersimpan. Tindakan ini tidak dapat dibatalkan dari layar ini.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={confirmDeactivate} noValidate>
            <div className="bo-dialog__body">
              {deactivateError ? (
                <div
                  className="bo-alert bo-alert--danger"
                  role="alert"
                  ref={deactivateSummaryRef}
                  tabIndex={-1}
                >
                  {deactivateError.message}
                </div>
              ) : null}

              <Field
                label="Alasan penonaktifan"
                htmlFor={`${fieldId}-deactivate-reason`}
                required
                hint={`Alasan minimal ${DEACTIVATE_REASON_MIN} karakter dan tercatat di log audit.`}
              >
                <Textarea
                  id={`${fieldId}-deactivate-reason`}
                  rows={3}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  aria-describedby={`${fieldId}-deactivate-reason-hint`}
                  required
                />
              </Field>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="secondary"
                ref={deactivateCancelRef}
                onClick={closeDeactivate}
                disabled={deactivatePending}
              >
                Batal
              </Button>
              <Button
                variant="danger"
                type="submit"
                disabled={deactivatePending || reasonTooShort}
                aria-describedby={`${fieldId}-deactivate-reason-hint`}
              >
                {deactivatePending ? "Menonaktifkan…" : "Nonaktifkan pengguna"}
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
