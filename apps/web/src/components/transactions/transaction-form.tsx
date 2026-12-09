"use client";

import { useCallback, useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ShoppingCart, X } from "lucide-react";
import type { Mechanic, ServiceCatalogueItem, StockRow } from "@workshop/contracts";
import {
  createTransactionAction,
  previewTransactionTotalsAction,
  searchTransactionPartsAction,
  type CustomerOption,
  type PreviewTotals,
  type VehicleOption,
} from "@/app/(backoffice)/transactions/actions";
import { IDLE_ACTION_STATE, type ActionState } from "@/lib/action-result";
import { formatMoney, moneyInputValue } from "@/lib/format";
import { messages } from "@/lib/messages";
import { useIsDesktop } from "@/hooks/use-desktop";
import { usePosWorkspace } from "@/components/pos/pos-workspace";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { CataloguePanel } from "./catalogue-panel";
import type { LineDraft } from "./line-draft";
import { OrderPanel, type Shortage } from "@/components/pos/order-panel";

type CreateState = ActionState<{ id: string }>;

type PreviewItem =
  | {
      lineType: "labour";
      description: string;
      quantity: string;
      unitPrice: string;
      discountAmount: string;
      mechanicId?: string;
      overrideReasonCode?: string;
    }
  | {
      lineType: "part";
      partId: string;
      quantity: string;
      unitPrice?: string;
      discountAmount: string;
      overrideReasonCode?: string;
    };

const copy = messages.transactions.create;

function makeLine(
  key: string,
  lineType: LineDraft["lineType"],
  origin: LineDraft["origin"],
): LineDraft {
  return {
    key,
    lineType,
    origin,
    description: "",
    partId: "",
    quantity: "1",
    unitPrice: "",
    discountAmount: "0.00",
    mechanicId: "",
    overrideReasonCode: "",
  };
}

function mergeParts(...groups: StockRow[][]): StockRow[] {
  const seen = new Set<string>();
  const merged: StockRow[] = [];
  for (const group of groups) {
    for (const part of group) {
      if (seen.has(part.part.id)) continue;
      seen.add(part.part.id);
      merged.push(part);
    }
  }
  return merged;
}

function positive(value: string): boolean {
  const parsed = Number(value.replace(",", "."));
  return Number.isFinite(parsed) && parsed > 0;
}

function moneyValid(value: string): boolean {
  return /^(0|[1-9]\d{0,11})(\.\d{1,2})?$/.test(value);
}

export function TransactionForm({
  initialCustomers,
  initialParts,
  initialServices,
  mechanics,
  canOverride,
  canManageServices,
  idempotencyKey,
}: {
  initialCustomers: CustomerOption[];
  initialParts: StockRow[];
  initialServices: ServiceCatalogueItem[];
  mechanics: Mechanic[];
  canOverride: boolean;
  canManageServices: boolean;
  idempotencyKey: string;
}) {
  const router = useRouter();
  const isDesktop = useIsDesktop();
  const workspaceReady = isDesktop !== null;
  const desktopLayout = isDesktop === true;
  const { query, tab, setTab, cartOpen, setCartOpen, cartTriggerRef, setCartSummary } =
    usePosWorkspace();
  const [state, formAction, pending] = useActionState<CreateState, FormData>(
    createTransactionAction,
    IDLE_ACTION_STATE,
  );
  const nextKey = useRef(1);
  const initialPartsRef = useRef(initialParts);
  const partSearchRequest = useRef(0);
  const [customer, setCustomer] = useState<CustomerOption | null>(null);
  const [vehicle, setVehicle] = useState<VehicleOption | null>(null);
  const [vehicleId, setVehicleId] = useState("");
  const [catalogueParts, setCatalogueParts] = useState<StockRow[]>(initialParts);
  const [parts, setParts] = useState<StockRow[]>(initialParts);
  const [partSearchPending, setPartSearchPending] = useState(false);
  const [partSearchNoResults, setPartSearchNoResults] = useState(false);
  const [partSearchError, setPartSearchError] = useState<string | null>(null);
  const [lines, setLines] = useState<LineDraft[]>([]);
  const [catalogueAnnouncement, setCatalogueAnnouncement] = useState("");
  const linesRef = useRef(lines);

  useEffect(() => {
    linesRef.current = lines;
  }, [lines]);

  const [transactionDiscount, setTransactionDiscount] = useState("");
  const [discountReasonCode, setDiscountReasonCode] = useState("");
  const [stockOverrideReason, setStockOverrideReason] = useState("");
  const [odometer, setOdometer] = useState("");
  const [notes, setNotes] = useState("");
  const [totals, setTotals] = useState<PreviewTotals | null>(null);
  const [previewPending, setPreviewPending] = useState(false);

  useEffect(() => {
    if (state.status !== "success" || !state.data?.id) return;
    router.replace(`/transactions/${state.data.id}?notice=created`);
  }, [state, router]);

  const partsById = new Map(parts.map((part) => [part.part.id, part]));

  function buildItem(line: LineDraft, preview: boolean): PreviewItem {
    const part = partsById.get(line.partId);
    if (line.lineType === "part") {
      const price = canOverride
        ? moneyInputValue(line.unitPrice)
        : moneyInputValue(part?.part.sellingPrice ?? "");
      return {
        lineType: "part",
        partId: line.partId,
        quantity: line.quantity,
        ...(preview || canOverride ? { unitPrice: price } : {}),
        discountAmount: line.discountAmount || "0.00",
        ...(line.overrideReasonCode ? { overrideReasonCode: line.overrideReasonCode } : {}),
      };
    }
    return {
      lineType: "labour",
      description: line.description.trim(),
      quantity: line.quantity,
      unitPrice: moneyInputValue(line.unitPrice),
      discountAmount: line.discountAmount || "0.00",
      ...(line.mechanicId ? { mechanicId: line.mechanicId } : {}),
      ...(line.overrideReasonCode ? { overrideReasonCode: line.overrideReasonCode } : {}),
    };
  }

  function previewReady(line: LineDraft): boolean {
    if (!positive(line.quantity)) return false;
    if (line.lineType === "labour") {
      return line.description.trim().length > 0 && moneyValid(moneyInputValue(line.unitPrice));
    }
    const part = partsById.get(line.partId);
    if (!part) return false;
    const price = canOverride
      ? moneyValid(moneyInputValue(line.unitPrice))
      : part.part.sellingPrice !== "";
    return price;
  }

  function lineNeedsReason(line: LineDraft): boolean {
    if (!canOverride) return false;
    const discount = Number(line.discountAmount || "0");
    if (discount > 0) return true;
    if (line.lineType !== "part") return false;
    const part = partsById.get(line.partId);
    if (!part) return false;
    return Number(moneyInputValue(line.unitPrice)) !== Number(part.part.sellingPrice);
  }

  const missingReason = lines.some((line) => lineNeedsReason(line) && !line.overrideReasonCode);

  const shortages: Shortage[] = Array.from(
    lines.reduce((accumulator, line) => {
      if (line.lineType !== "part" || !line.partId) return accumulator;
      accumulator.set(
        line.partId,
        (accumulator.get(line.partId) ?? 0) + Number(line.quantity || "0"),
      );
      return accumulator;
    }, new Map<string, number>()),
  )
    .map(([partId, requested]) => {
      const part = partsById.get(partId);
      if (!part) return null;
      return { part, requested, available: Number(part.quantityOnHand) };
    })
    .filter((item): item is Shortage => item !== null && item.requested > item.available);

  const stockOverrideMissing =
    shortages.length > 0 && canOverride && stockOverrideReason.trim().length < 10;
  const discountReasonMissing =
    canOverride && Number(transactionDiscount || "0") > 0 && discountReasonCode === "";

  const itemsPreview = lines.map((line) => buildItem(line, true));
  const previewable = lines.length > 0 && lines.every(previewReady);
  const itemsJson = JSON.stringify(lines.map((line) => buildItem(line, false)));
  const transactionDiscountValue = moneyInputValue(transactionDiscount) || "0.00";
  const cartTotal = previewable && totals ? formatMoney(totals.total) : null;

  useEffect(() => {
    setCartSummary(lines.length, cartTotal);
  }, [lines.length, cartTotal, setCartSummary]);

  useEffect(() => {
    if (!previewable) return;
    let active = true;
    const timer = setTimeout(() => {
      setPreviewPending(true);
      void previewTransactionTotalsAction({
        items: itemsPreview,
        discountAmount: transactionDiscountValue,
      })
        .then((result) => {
          if (active) setTotals(result);
        })
        .finally(() => {
          if (active) setPreviewPending(false);
        });
    }, 350);
    return () => {
      active = false;
      clearTimeout(timer);
    };
    // The serialised line data is the real dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(itemsPreview), transactionDiscountValue, previewable]);

  function updateLine(index: number, patch: Partial<LineDraft>) {
    setLines((current) =>
      current.map((line, lineIndex) => (lineIndex === index ? { ...line, ...patch } : line)),
    );
  }

  function nextLineKey(): string {
    const key = `line-${nextKey.current}`;
    nextKey.current += 1;
    return key;
  }

  function announce(name: string) {
    setCatalogueAnnouncement(copy.catalogueAdded.replace("{name}", name));
  }

  function addManualLabour() {
    setLines((current) => [...current, makeLine(nextLineKey(), "labour", "manual")]);
  }

  function addPartToCart(part: StockRow) {
    const key = nextLineKey();
    setLines((current) => [
      ...current,
      {
        ...makeLine(key, "part", "part"),
        partId: part.part.id,
        description: part.part.name,
        unitPrice: part.part.sellingPrice,
      },
    ]);
    announce(part.part.name);
  }

  function addServiceToCart(service: ServiceCatalogueItem) {
    const key = nextLineKey();
    setLines((current) => [
      ...current,
      {
        ...makeLine(key, "labour", "service"),
        serviceId: service.id,
        description: service.name,
        unitPrice: service.defaultPrice,
      },
    ]);
    announce(service.name);
  }

  function removeLine(index: number) {
    setLines((current) => current.filter((_, lineIndex) => lineIndex !== index));
  }

  const searchParts = useCallback(async (value: string) => {
    const q = value.trim();
    const requestId = partSearchRequest.current + 1;
    partSearchRequest.current = requestId;
    if (q === "") {
      const selectedIds = new Set(linesRef.current.map((line) => line.partId).filter(Boolean));
      setCatalogueParts(initialPartsRef.current);
      setParts((current) =>
        mergeParts(
          initialPartsRef.current,
          current.filter((part) => selectedIds.has(part.part.id)),
        ),
      );
      setPartSearchPending(false);
      setPartSearchNoResults(false);
      setPartSearchError(null);
      return;
    }

    setPartSearchPending(true);
    const result = await searchTransactionPartsAction(q);
    if (partSearchRequest.current !== requestId) return;
    setPartSearchPending(false);
    if (result.status === "success") {
      const resultParts = result.data ?? [];
      const selectedIds = new Set(linesRef.current.map((line) => line.partId).filter(Boolean));
      setCatalogueParts(resultParts);
      setParts((current) =>
        mergeParts(
          resultParts,
          current.filter((part) => selectedIds.has(part.part.id)),
        ),
      );
      setPartSearchNoResults(resultParts.length === 0);
      setPartSearchError(null);
    } else if (result.status === "error") {
      setPartSearchNoResults(false);
      setPartSearchError(result.message);
    }
  }, []);

  useEffect(() => {
    if (tab !== "parts") return;
    const timer = setTimeout(() => {
      void searchParts(query);
    }, 350);
    return () => clearTimeout(timer);
  }, [query, tab, searchParts]);

  const fieldErrors =
    state.status === "error" && state.fieldErrors ? Object.values(state.fieldErrors) : [];
  const ready =
    idempotencyKey !== "" &&
    customer !== null &&
    vehicleId !== "" &&
    lines.length > 0 &&
    previewable &&
    !missingReason &&
    !stockOverrideMissing &&
    !discountReasonMissing;

  const orderPanel = (
    <OrderPanel
      initialCustomers={initialCustomers}
      customer={customer}
      vehicle={vehicle}
      vehicleId={vehicleId}
      onCustomerChange={(next) => {
        setCustomer(next);
        setVehicle(null);
        setVehicleId("");
      }}
      onVehicleChange={(next) => {
        setVehicle(next);
        setVehicleId(next?.id ?? "");
      }}
      lines={lines}
      lineTotals={
        previewable && totals
          ? totals.lines.map((line) => formatMoney(line.total))
          : lines.map(() => "—")
      }
      cartTotal={cartTotal}
      parts={parts}
      mechanics={mechanics}
      canOverride={canOverride}
      onChange={updateLine}
      onRemove={removeLine}
      onAddManualLabour={addManualLabour}
      transactionDiscount={transactionDiscount}
      onTransactionDiscountChange={setTransactionDiscount}
      discountReasonCode={discountReasonCode}
      onDiscountReasonCodeChange={setDiscountReasonCode}
      odometer={odometer}
      onOdometerChange={setOdometer}
      notes={notes}
      onNotesChange={setNotes}
      stockOverrideReason={stockOverrideReason}
      onStockOverrideReasonChange={setStockOverrideReason}
      shortages={shortages}
      missingReason={missingReason}
      discountReasonMissing={discountReasonMissing}
      stockOverrideMissing={stockOverrideMissing}
      totals={totals}
      previewable={previewable}
      previewPending={previewPending}
      state={state}
      fieldErrors={fieldErrors}
      pending={pending}
      ready={ready}
    />
  );

  return (
    <form
      id="pos-transaction-form"
      action={formAction}
      className="flex min-h-0 flex-1 flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_24rem] xl:grid-cols-[minmax(0,1fr)_26rem]"
      noValidate
    >
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      <input type="hidden" name="customerId" value={customer?.id ?? ""} />
      <input type="hidden" name="vehicleId" value={vehicleId} />
      <input type="hidden" name="items" value={itemsJson} />
      <input type="hidden" name="discountAmount" value={transactionDiscountValue} />
      <input type="hidden" name="odometer" value={odometer} />
      <input type="hidden" name="notes" value={notes} />
      {discountReasonCode ? (
        <input type="hidden" name="discountReasonCode" value={discountReasonCode} />
      ) : null}
      {shortages.length > 0 && stockOverrideReason.trim() ? (
        <input type="hidden" name="stockOverrideReason" value={stockOverrideReason.trim()} />
      ) : null}
      <p role="status" aria-live="polite" className="sr-only">
        {catalogueAnnouncement}
      </p>

      {!workspaceReady ? (
        <div
          role="status"
          className="flex flex-1 items-center justify-center p-8 text-sm text-muted-foreground"
        >
          {messages.pos.loadingWorkspace}
        </div>
      ) : (
        <>
          <section
            aria-labelledby="catalogue-heading"
            className="min-w-0 px-3 pt-4 pb-28 sm:px-4 lg:min-h-0 lg:overflow-y-auto lg:px-5 lg:py-5"
          >
            <CataloguePanel
              tab={tab}
              onTabChange={setTab}
              query={query}
              parts={catalogueParts}
              services={initialServices}
              canOverride={canOverride}
              canManageServices={canManageServices}
              partSearchPending={partSearchPending}
              partSearchNoResults={partSearchNoResults}
              partSearchError={partSearchError}
              onAddPart={addPartToCart}
              onAddService={addServiceToCart}
              onAddManualLabour={addManualLabour}
            />
          </section>

          {desktopLayout ? (
            <aside
              aria-label={copy.cartLabel}
              className="min-h-0 border-l lg:sticky lg:top-0 lg:h-[calc(100dvh-4rem)]"
            >
              {orderPanel}
            </aside>
          ) : null}

          {!desktopLayout ? (
            <>
              <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur supports-[backdrop-filter]:bg-background/85">
                <Button
                  type="button"
                  className="h-12 w-full justify-between px-4 text-base"
                  onClick={(event) => {
                    cartTriggerRef.current = event.currentTarget;
                    setCartOpen(true);
                  }}
                >
                  <span className="sr-only">{messages.pos.cartButton}</span>
                  <span className="flex items-center gap-2">
                    <ShoppingCart className="size-4" aria-hidden />
                    {messages.pos.cartCount.replace("{count}", String(lines.length))}
                  </span>
                  <span className="tabular-nums">{cartTotal ?? messages.common.notAvailable}</span>
                </Button>
              </div>

              <Sheet open={cartOpen} onOpenChange={setCartOpen}>
                <SheetContent
                  side="right"
                  showCloseButton={false}
                  className="w-full max-w-none gap-0 p-0"
                  onCloseAutoFocus={(event) => {
                    if (!cartTriggerRef.current) return;
                    event.preventDefault();
                    cartTriggerRef.current.focus();
                  }}
                >
                  <SheetHeader className="border-b p-4 text-left">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <SheetTitle>{messages.pos.cartSheetTitle}</SheetTitle>
                        <SheetDescription>{messages.pos.cartSheetDescription}</SheetDescription>
                      </div>
                      <SheetClose asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={messages.common.close}
                        >
                          <X className="size-4" aria-hidden />
                        </Button>
                      </SheetClose>
                    </div>
                  </SheetHeader>
                  <div className="min-h-0 flex-1">{orderPanel}</div>
                </SheetContent>
              </Sheet>
            </>
          ) : null}
        </>
      )}
    </form>
  );
}
