"use client";

import {
  stockTransferCreateSchema,
  stockTransferSchema,
  type StockTransfer,
  type StockTransferOptions,
} from "@workshop-pos/contracts";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type SubmitEvent,
} from "react";

import {
  NETWORK_ERROR_MESSAGE,
  readApiError,
  type FormErrorState,
} from "@/components/auth/api-error";
import { Field } from "@/components/back-office/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formatStockQuantity } from "@/lib/format";

import { TransferResultCard } from "./transfer-result";

interface TransferFormProps {
  options: StockTransferOptions;
}

const FIELD_LABELS: Record<string, { id: string; label: string }> = {
  sourceOutletId: { id: "transfer-source-outlet", label: "Outlet sumber" },
  sourceProductId: { id: "transfer-source-product", label: "Produk sumber" },
  destinationOutletId: {
    id: "transfer-destination-outlet",
    label: "Outlet tujuan",
  },
  destinationProductId: {
    id: "transfer-destination-product",
    label: "Produk tujuan",
  },
  quantity: { id: "transfer-quantity", label: "Jumlah transfer" },
  reason: { id: "transfer-reason", label: "Alasan transfer" },
  reference: { id: "transfer-reference", label: "Referensi" },
};

function subscribeOnline(onChange: () => void): () => void {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

function onlineSnapshot(): boolean {
  return navigator.onLine;
}

function serverOnlineSnapshot(): boolean {
  return true;
}

function fieldError(error: FormErrorState | null, name: string): string | undefined {
  return error?.fieldErrors[name]?.[0];
}

function newIdempotencyKey(): string {
  return globalThis.crypto.randomUUID();
}

/**
 * Owner/Admin transfer form (ADR-0002 §5). Both outlets are explicit, the
 * source and destination stock are shown separately, and the server decides
 * the final pair inside one locked transaction. The idempotency key is reused
 * across retries of the same content and replaced as soon as anything changes.
 */
export function TransferForm({ options }: TransferFormProps) {
  const router = useRouter();
  const idempotencyKey = useRef<string | null>(null);
  const summaryRef = useRef<HTMLDivElement | null>(null);
  const online = useSyncExternalStore(
    subscribeOnline,
    onlineSnapshot,
    serverOnlineSnapshot,
  );

  const [sourceOutletId, setSourceOutletId] = useState("");
  const [sourceProductId, setSourceProductId] = useState("");
  const [destinationOutletId, setDestinationOutletId] = useState("");
  const [destinationProductId, setDestinationProductId] = useState("");
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");
  const [reference, setReference] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<FormErrorState | null>(null);
  const [result, setResult] = useState<StockTransfer | null>(null);

  const sourceProducts = options.products.filter(
    (product) => product.outletId === sourceOutletId,
  );
  const destinationProducts = options.products.filter(
    (product) => product.outletId === destinationOutletId && product.isActive,
  );
  const sourceProduct =
    sourceProducts.find((product) => product.id === sourceProductId) ?? null;
  const destinationProduct =
    destinationProducts.find((product) => product.id === destinationProductId) ??
    null;

  const quantityNumber = /^\d+$/.test(quantity) ? Number(quantity) : Number.NaN;
  const validQuantity = Number.isInteger(quantityNumber) && quantityNumber > 0;
  const trimmedReason = reason.trim();
  const validReason =
    trimmedReason.length >= 3 && trimmedReason.length <= 200;
  const insufficient =
    sourceProduct !== null &&
    validQuantity &&
    quantityNumber > sourceProduct.stockOnHand;

  const activeOutlets = options.outlets.filter((outlet) => outlet.isActive);
  const destinationOutlets = activeOutlets.filter(
    (outlet) => outlet.id !== sourceOutletId,
  );

  let disabledReason: string | null = null;
  if (!online) {
    disabledReason =
      "Anda sedang offline. Transfer membutuhkan server; sambungkan kembali sebelum menyimpan.";
  } else if (!sourceOutletId) {
    disabledReason = "Pilih outlet sumber.";
  } else if (!sourceProduct) {
    disabledReason = "Pilih produk sumber.";
  } else if (!destinationOutletId) {
    disabledReason = "Pilih outlet tujuan.";
  } else if (!destinationProduct) {
    disabledReason =
      destinationProducts.length === 0
        ? "Outlet tujuan belum memiliki produk aktif. Buat produk di outlet tujuan terlebih dahulu."
        : "Pilih produk tujuan.";
  } else if (!validQuantity) {
    disabledReason = "Isi jumlah transfer berupa bilangan bulat minimal 1.";
  } else if (insufficient) {
    disabledReason = `Stok sumber tercatat ${formatStockQuantity(
      sourceProduct.stockOnHand,
    )}. Kurangi jumlah transfer.`;
  } else if (!validReason) {
    disabledReason = "Isi alasan transfer minimal 3 karakter.";
  }

  const errorFields = error
    ? Object.entries(error.fieldErrors).filter(
        ([field, messages]) => messages.length > 0 && FIELD_LABELS[field],
      )
    : [];

  function markEdited() {
    idempotencyKey.current = null;
    setResult(null);
    setError(null);
  }

  useEffect(() => {
    if (error) summaryRef.current?.focus();
  }, [error]);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabledReason !== null || !sourceProduct || !destinationProduct) return;

    const key = idempotencyKey.current ?? newIdempotencyKey();
    idempotencyKey.current = key;

    const payload = {
      sourceOutletId,
      destinationOutletId,
      sourceProductId: sourceProduct.id,
      destinationProductId: destinationProduct.id,
      quantity: quantityNumber,
      reason: trimmedReason,
      reference: reference.trim().length > 0 ? reference.trim() : undefined,
      idempotencyKey: key,
    };

    const clientCheck = stockTransferCreateSchema.safeParse(payload);
    if (!clientCheck.success) {
      const fieldErrors: Record<string, string[]> = {};
      for (const issue of clientCheck.error.issues) {
        const path = issue.path[0];
        if (typeof path !== "string") continue;
        fieldErrors[path] = [...(fieldErrors[path] ?? []), issue.message];
      }
      setError({ message: "Periksa kembali isian transfer.", fieldErrors });
      return;
    }

    setPending(true);
    setError(null);
    setResult(null);

    try {
      const response = await fetch("/api/v1/inventory/transfers", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const failure = await readApiError(response);
        if (failure.code === "CONFLICT") idempotencyKey.current = null;
        setError(failure);
        return;
      }

      const parsed = stockTransferSchema.safeParse(await response.json());
      if (!parsed.success) {
        setError({
          message:
            "Transfer tersimpan, tetapi konfirmasi server tidak dapat dibaca. Muat ulang halaman sebelum mengulang.",
          fieldErrors: {},
        });
        router.refresh();
        return;
      }

      setResult(parsed.data);
      idempotencyKey.current = null;
      setQuantity("");
      setReason("");
      setReference("");
      router.refresh();
    } catch {
      setError({ message: NETWORK_ERROR_MESSAGE, fieldErrors: {} });
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate aria-label="Formulir transfer stok">
      <div className="bo-panel__body">
        {!online ? (
          <div className="bo-alert bo-alert--warning bo-alert--spaced" role="status">
            <p>
              Anda sedang offline. Transfer membutuhkan server dan tidak dapat
              disimpan sampai koneksi kembali. Isian Anda tetap di sini.
            </p>
          </div>
        ) : null}

        {error ? (
          <div
            className="bo-alert bo-alert--danger bo-alert--spaced"
            role="alert"
            tabIndex={-1}
            ref={summaryRef}
          >
            <p>Transfer tidak tersimpan. {error.message}</p>
            {errorFields.length > 0 ? (
              <>
                <p>Periksa {errorFields.length} kolom yang ditandai.</p>
                <ul className="list-disc pl-5">
                  {errorFields.map(([field, messages]) => {
                    const target = FIELD_LABELS[field];
                    return (
                      <li key={field}>
                        <a
                          href={`#${target.id}`}
                          onClick={(event) => {
                            event.preventDefault();
                            document.getElementById(target.id)?.focus();
                          }}
                        >
                          {target.label}: {messages[0]}
                        </a>
                      </li>
                    );
                  })}
                </ul>
              </>
            ) : null}
          </div>
        ) : null}

        <div className="bo-transfer-route">
          <fieldset className="bo-transfer-leg">
            <legend className="bo-transfer-leg__legend">Dari outlet</legend>

            <Field
              label="Outlet sumber"
              htmlFor="transfer-source-outlet"
              required
              error={fieldError(error, "sourceOutletId")}
            >
              <select
                className="bo-select"
                id="transfer-source-outlet"
                value={sourceOutletId}
                onChange={(event) => {
                  const next = event.currentTarget.value;
                  setSourceOutletId(next);
                  setSourceProductId("");
                  if (next === destinationOutletId) {
                    setDestinationOutletId("");
                    setDestinationProductId("");
                  }
                  markEdited();
                }}
                aria-invalid={Boolean(fieldError(error, "sourceOutletId")) || undefined}
                aria-describedby={
                  fieldError(error, "sourceOutletId")
                    ? "transfer-source-outlet-error"
                    : undefined
                }
              >
                <option value="">Pilih outlet sumber</option>
                {options.outlets.map((outlet) => (
                  <option key={outlet.id} value={outlet.id}>
                    {outlet.name}
                    {outlet.isActive ? "" : " (nonaktif)"}
                  </option>
                ))}
              </select>
            </Field>

            <Field
              label="Produk sumber"
              htmlFor="transfer-source-product"
              required
              hint={
                !sourceOutletId
                  ? "Pilih outlet sumber terlebih dahulu."
                  : sourceProducts.length === 0
                    ? "Outlet sumber belum memiliki produk."
                    : "Stok sumber dibaca dari buku besar outlet ini."
              }
              error={fieldError(error, "sourceProductId")}
            >
              <select
                className="bo-select"
                id="transfer-source-product"
                value={sourceProductId}
                disabled={sourceProducts.length === 0}
                onChange={(event) => {
                  setSourceProductId(event.currentTarget.value);
                  markEdited();
                }}
                aria-invalid={Boolean(fieldError(error, "sourceProductId")) || undefined}
                aria-describedby={
                  fieldError(error, "sourceProductId")
                    ? "transfer-source-product-error"
                    : "transfer-source-product-hint"
                }
              >
                <option value="">Pilih produk sumber</option>
                {sourceProducts.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name} — {product.sku} (stok{" "}
                    {formatStockQuantity(product.stockOnHand)} {product.unit})
                    {product.isActive ? "" : " (nonaktif)"}
                  </option>
                ))}
              </select>
            </Field>

            {sourceProduct ? (
              insufficient ? (
                <p
                  className="bo-stock-preview bo-stock-preview--danger"
                  aria-live="polite"
                >
                  Stok sumber tidak cukup: tersedia{" "}
                  <strong>
                    {formatStockQuantity(sourceProduct.stockOnHand)}
                  </strong>
                  , diminta <strong>{formatStockQuantity(quantityNumber)}</strong>
                  . Kurangi jumlah transfer; tidak ada stok yang diubah.
                </p>
              ) : (
                <p className="bo-stock-preview" aria-live="polite">
                  Stok sumber saat ini{" "}
                  <strong>{formatStockQuantity(sourceProduct.stockOnHand)}</strong>{" "}
                  → setelah transfer{" "}
                  <strong>
                    {validQuantity
                      ? formatStockQuantity(
                          sourceProduct.stockOnHand - quantityNumber,
                        )
                      : "—"}
                  </strong>
                </p>
              )
            ) : null}
          </fieldset>

          <p className="bo-transfer-route__arrow" aria-hidden="true">
            →
          </p>

          <fieldset className="bo-transfer-leg">
            <legend className="bo-transfer-leg__legend">Ke outlet</legend>

            <Field
              label="Outlet tujuan"
              htmlFor="transfer-destination-outlet"
              required
              hint="Hanya outlet aktif yang menerima transfer."
              error={fieldError(error, "destinationOutletId")}
            >
              <select
                className="bo-select"
                id="transfer-destination-outlet"
                value={destinationOutletId}
                onChange={(event) => {
                  setDestinationOutletId(event.currentTarget.value);
                  setDestinationProductId("");
                  markEdited();
                }}
                aria-invalid={Boolean(fieldError(error, "destinationOutletId")) || undefined}
                aria-describedby={
                  fieldError(error, "destinationOutletId")
                    ? "transfer-destination-outlet-error"
                    : "transfer-destination-outlet-hint"
                }
              >
                <option value="">Pilih outlet tujuan</option>
                {destinationOutlets.map((outlet) => (
                  <option key={outlet.id} value={outlet.id}>
                    {outlet.name}
                  </option>
                ))}
              </select>
            </Field>

            <Field
              label="Produk tujuan"
              htmlFor="transfer-destination-product"
              required
              hint={
                !destinationOutletId
                  ? "Pilih outlet tujuan terlebih dahulu."
                  : destinationProducts.length === 0
                    ? "Belum ada produk aktif di outlet tujuan. Buat produk di outlet tujuan terlebih dahulu; transfer tidak membuat produk otomatis."
                    : "Produk tujuan harus sudah ada dan aktif di outlet tujuan."
              }
              error={fieldError(error, "destinationProductId")}
            >
              <select
                className="bo-select"
                id="transfer-destination-product"
                value={destinationProductId}
                disabled={destinationProducts.length === 0}
                onChange={(event) => {
                  setDestinationProductId(event.currentTarget.value);
                  markEdited();
                }}
                aria-invalid={Boolean(fieldError(error, "destinationProductId")) || undefined}
                aria-describedby={
                  fieldError(error, "destinationProductId")
                    ? "transfer-destination-product-error"
                    : "transfer-destination-product-hint"
                }
              >
                <option value="">Pilih produk tujuan</option>
                {destinationProducts.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name} — {product.sku} (stok{" "}
                    {formatStockQuantity(product.stockOnHand)} {product.unit})
                  </option>
                ))}
              </select>
            </Field>

            {destinationProduct && !insufficient ? (
              <p className="bo-stock-preview" aria-live="polite">
                Stok tujuan saat ini{" "}
                <strong>{formatStockQuantity(destinationProduct.stockOnHand)}</strong>{" "}
                → setelah transfer{" "}
                <strong>
                  {validQuantity
                    ? formatStockQuantity(
                        destinationProduct.stockOnHand + quantityNumber,
                      )
                    : "—"}
                </strong>
              </p>
            ) : null}
          </fieldset>
        </div>

        <div className="bo-form-grid bo-form-grid--wide bo-field--spaced">
          <Field
            label="Jumlah transfer"
            htmlFor="transfer-quantity"
            required
            hint="Bilangan bulat lebih dari nol."
            error={fieldError(error, "quantity")}
          >
            <Input
              id="transfer-quantity"
              value={quantity}
              inputMode="numeric"
              onChange={(event) => {
                setQuantity(event.currentTarget.value.replace(/\D/g, ""));
                markEdited();
              }}
              aria-invalid={Boolean(fieldError(error, "quantity")) || undefined}
              aria-describedby={
                fieldError(error, "quantity")
                  ? "transfer-quantity-error"
                  : "transfer-quantity-hint"
              }
            />
          </Field>

          <Field
            label="Referensi (opsional)"
            htmlFor="transfer-reference"
            hint="Nomor surat jalan atau catatan internal."
            error={fieldError(error, "reference")}
          >
            <Input
              id="transfer-reference"
              value={reference}
              autoComplete="off"
              onChange={(event) => {
                setReference(event.currentTarget.value);
                markEdited();
              }}
              aria-invalid={Boolean(fieldError(error, "reference")) || undefined}
              aria-describedby={
                fieldError(error, "reference")
                  ? "transfer-reference-error"
                  : "transfer-reference-hint"
              }
            />
          </Field>
        </div>

        <div className="bo-field bo-field--spaced">
          <label className="bo-field__label" htmlFor="transfer-reason">
            Alasan transfer <span className="bo-field__required">Wajib</span>
          </label>
          <Textarea
            id="transfer-reason"
            value={reason}
            maxLength={200}
            onChange={(event) => {
              setReason(event.currentTarget.value);
              markEdited();
            }}
            aria-invalid={Boolean(fieldError(error, "reason")) || undefined}
            aria-describedby={
              fieldError(error, "reason") ? "transfer-reason-error" : "transfer-reason-hint"
            }
          />
          {fieldError(error, "reason") ? (
            <p className="bo-field__error" id="transfer-reason-error">
              {fieldError(error, "reason")}
            </p>
          ) : (
            <p className="bo-field__hint" id="transfer-reason-hint">
              Minimal 3 karakter. Jangan masukkan nama, nomor telepon, atau data
              pribadi lain; alasan tersimpan di log audit.
            </p>
          )}
        </div>

        <div className="bo-form-actions">
          <Button
            type="submit"
            variant="primary"
            disabled={pending || disabledReason !== null}
            aria-busy={pending || undefined}
            aria-describedby={
              disabledReason ? "transfer-requirements" : undefined
            }
          >
            {pending ? "Menyimpan…" : "Simpan transfer"}
          </Button>
        </div>
        {disabledReason ? (
          <p className="bo-field__hint" id="transfer-requirements">
            {disabledReason}
          </p>
        ) : null}

        {result ? (
          <div className="bo-form-status">
            <TransferResultCard transfer={result} />
          </div>
        ) : null}
      </div>
    </form>
  );
}
