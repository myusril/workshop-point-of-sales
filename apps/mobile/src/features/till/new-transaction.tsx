import { useCallback, useMemo, useState } from "react";
import { router } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { parseQuantity } from "@workshop/domain";
import type { Customer, StockRow, Vehicle } from "@workshop/contracts";
import { CircleAlert } from "lucide-react-native";
import { Alert, AlertIcon, AlertText } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogBody,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
} from "@/components/ui/alert-dialog";
import { Button, ButtonSpinner, ButtonText } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { HStack } from "@/components/ui/hstack";
import { Input, InputField } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Text } from "@/components/ui/text";
import { VStack } from "@/components/ui/vstack";
import { EmptyState, ErrorState, LoadingState, Screen } from "@/components/app/screen";
import { useAuth } from "@/features/auth/session";
import { useOutlet } from "@/features/outlet/outlet-context";
import {
  useCustomers,
  useMechanics,
  useOutletDetail,
  useStock,
  useVehicles,
} from "@/features/till/queries";
import {
  buildCreateTransactionInput,
  calculateDraftTotals,
  idempotencyKeyForRevision,
  mapCreateErrorToLineErrors,
  parseMoneyInput,
  parseQuantityInput,
  type DraftLine,
  type IdempotencyState,
} from "@/features/till/draft";
import { formatIdr } from "@/features/till/format";
import { useDebouncedValue } from "@/lib/hooks";
import { ApiRequestError } from "@/lib/api-client";

type Step = "customer" | "vehicle" | "compose";
type Adding = "labour" | "part" | null;

export function NewTransactionScreen() {
  const { outlet, retryCapability } = useOutlet();
  const { client, token } = useAuth();
  const queryClient = useQueryClient();
  const outletDetail = useOutletDetail(outlet?.id ?? null);

  const [step, setStep] = useState<Step>("customer");
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const [odometer, setOdometer] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [revision, setRevision] = useState(0);
  const [idempotency, setIdempotency] = useState<IdempotencyState | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [lineErrors, setLineErrors] = useState<Record<string, string>>({});
  const [adding, setAdding] = useState<Adding>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const bump = useCallback(() => setRevision((value) => value + 1), []);

  const taxSource = outletDetail.data ?? outlet;
  const totals = useMemo(
    () => (taxSource ? calculateDraftTotals(lines, taxSource) : null),
    [lines, taxSource],
  );

  function resetToCustomer() {
    setCustomer(null);
    setVehicle(null);
    setOdometer("");
    setNotes("");
    setLines([]);
    setStep("customer");
    bump();
  }

  function selectCustomer(next: Customer) {
    setCustomer(next);
    setVehicle(null);
    setStep("vehicle");
    bump();
  }

  function selectVehicle(next: Vehicle) {
    setVehicle(next);
    setOdometer(next.lastOdometer === null ? "" : String(next.lastOdometer));
    setStep("compose");
    bump();
  }

  function addLine(line: DraftLine) {
    setLines((current) => [...current, line]);
    setAdding(null);
    setSaveError(null);
    setLineErrors({});
    bump();
  }

  function updateLine(localId: string, patch: Partial<DraftLine>) {
    setLines((current) =>
      current.map((line) =>
        line.localId === localId ? ({ ...line, ...patch } as DraftLine) : line,
      ),
    );
    bump();
  }

  function removeLine(localId: string) {
    setLines((current) => current.filter((line) => line.localId !== localId));
    setLineErrors((current) => {
      if (!(localId in current)) return current;
      const next = { ...current };
      delete next[localId];
      return next;
    });
    bump();
  }

  async function submit() {
    if (!outlet || !token || !customer || !vehicle) return;
    if (lines.length === 0) {
      setSaveError("Tambahkan minimal satu item.");
      return;
    }
    let input;
    try {
      input = buildCreateTransactionInput({
        customer,
        vehicle,
        odometer,
        notes,
        lines,
      });
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Data transaksi belum lengkap.");
      return;
    }

    const resolved = idempotencyKeyForRevision(idempotency, revision, () => randomUUID());
    setIdempotency(resolved.state);

    setSubmitting(true);
    setSaveError(null);
    setLineErrors({});
    try {
      const created = await client.createTransaction(outlet.id, input, resolved.state.key, token);
      queryClient.setQueryData(["transaction", outlet.id, created.id], created);
      await queryClient.invalidateQueries({ queryKey: ["transactions", outlet.id] });
      await queryClient.invalidateQueries({ queryKey: ["stock", outlet.id] });
      router.replace({
        pathname: "/till/transactions/[id]",
        params: { id: created.id },
      });
    } catch (error) {
      if (error instanceof ApiRequestError) {
        const mapped = mapCreateErrorToLineErrors(error, lines);
        if (Object.keys(mapped).length > 0) setLineErrors(mapped);
        if (error.code === "STOCK_INSUFFICIENT") {
          setSaveError("Stok tidak mencukupi. Periksa jumlah sparepart.");
        } else if (error.kind === "validation") {
          setSaveError(validationMessages(error.details));
        } else if (error.kind === "network") {
          setSaveError("Gagal menyimpan. Periksa koneksi lalu coba lagi.");
        } else if (error.kind === "forbidden") {
          retryCapability();
          setSaveError("Akses Anda berubah. Memeriksa ulang…");
        } else {
          setSaveError(error.message || "Gagal menyimpan transaksi.");
        }
      } else {
        setSaveError("Gagal menyimpan transaksi.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  function confirmSubmit() {
    if (submitting) return;
    setConfirmOpen(true);
  }

  if (step === "customer") {
    return (
      <CustomerStep
        outletId={outlet?.id ?? null}
        onSelect={selectCustomer}
        onCancel={() => router.back()}
      />
    );
  }

  if (step === "vehicle" && customer) {
    return (
      <VehicleStep
        outletId={outlet?.id ?? null}
        customer={customer}
        onSelect={selectVehicle}
        onBack={resetToCustomer}
      />
    );
  }

  return (
    <>
      <Screen
        footer={
          <Button
            className="h-[48px]"
            disabled={submitting || lines.length === 0}
            onPress={confirmSubmit}
            accessibilityLabel="Simpan transaksi"
          >
            {submitting ? <ButtonSpinner /> : <ButtonText>Simpan Transaksi</ButtonText>}
          </Button>
        }
      >
        <VStack space="xs">
          <Text className="text-2xl font-bold text-foreground">Transaksi Baru</Text>
          <Text className="text-sm text-muted-foreground">
            {customer?.name} · {vehicle?.plateNumber}
          </Text>
          <HStack space="xs" className="gap-2">
            <Button size="sm" variant="outline" className="h-8" onPress={resetToCustomer}>
              <ButtonText>Ganti pelanggan</ButtonText>
            </Button>
          </HStack>
        </VStack>

        <Card className="gap-0 rounded-2xl p-4">
          <VStack space="sm">
            <Input>
              <InputField
                accessibilityLabel="Odometer"
                placeholder="Odometer (km)"
                keyboardType="number-pad"
                value={odometer}
                onChangeText={(value) => {
                  setOdometer(value.replace(/[^0-9]/g, ""));
                  bump();
                }}
              />
            </Input>
            {vehicle?.lastOdometer !== null &&
            vehicle?.lastOdometer !== undefined &&
            odometer.length > 0 &&
            Number.parseInt(odometer, 10) < vehicle.lastOdometer ? (
              <Text className="text-xs text-amber-600">
                Odometer lebih kecil dari catatan terakhir.
              </Text>
            ) : null}
            <Input>
              <InputField
                accessibilityLabel="Catatan"
                placeholder="Catatan (opsional)"
                value={notes}
                onChangeText={(value) => {
                  setNotes(value.slice(0, 1000));
                  bump();
                }}
                multiline
              />
            </Input>
          </VStack>
        </Card>

        <VStack space="sm">
          <HStack className="items-center justify-between">
            <Text className="text-base font-semibold text-foreground">Item</Text>
            <HStack space="xs" className="gap-2">
              <Button
                size="sm"
                variant="outline"
                className="h-9"
                onPress={() => setAdding("labour")}
              >
                <ButtonText>Jasa</ButtonText>
              </Button>
              <Button size="sm" variant="outline" className="h-9" onPress={() => setAdding("part")}>
                <ButtonText>Sparepart</ButtonText>
              </Button>
            </HStack>
          </HStack>

          {adding === "labour" ? (
            <LabourForm
              onAdd={addLine}
              onCancel={() => setAdding(null)}
              outletId={outlet?.id ?? null}
            />
          ) : null}
          {adding === "part" ? (
            <PartForm
              onAdd={addLine}
              onCancel={() => setAdding(null)}
              outletId={outlet?.id ?? null}
            />
          ) : null}

          {lines.length === 0 ? (
            <EmptyState
              message="Belum ada item. Tambahkan jasa atau sparepart."
              illustration="empty-cart"
            />
          ) : (
            lines.map((line, index) => (
              <Card key={line.localId} className="gap-0 rounded-2xl p-4">
                <VStack space="sm">
                  <HStack className="items-start justify-between gap-3">
                    <VStack space="xs" className="flex-1">
                      <Text className="text-xs text-muted-foreground">
                        {line.kind === "labour" ? "Jasa" : `Sparepart · ${line.sku}`}
                      </Text>
                      {line.kind === "labour" ? (
                        <Input>
                          <InputField
                            accessibilityLabel={`Deskripsi item ${index + 1}`}
                            value={line.description}
                            onChangeText={(value) => {
                              updateLine(line.localId, { description: value.slice(0, 200) });
                            }}
                          />
                        </Input>
                      ) : (
                        <Text className="text-base text-card-foreground">{line.name}</Text>
                      )}
                    </VStack>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-8"
                      onPress={() => removeLine(line.localId)}
                      accessibilityLabel={`Hapus item ${index + 1}`}
                    >
                      <ButtonText>Hapus</ButtonText>
                    </Button>
                  </HStack>

                  <HStack space="sm" className="gap-2">
                    <VStack space="xs" className="flex-1">
                      <Text className="text-xs text-muted-foreground">Qty</Text>
                      <Input>
                        <InputField
                          accessibilityLabel={`Kuantitas item ${index + 1}`}
                          keyboardType="decimal-pad"
                          value={line.quantity}
                          onChangeText={(value) => updateLine(line.localId, { quantity: value })}
                        />
                      </Input>
                    </VStack>
                    {line.kind === "labour" ? (
                      <VStack space="xs" className="flex-1">
                        <Text className="text-xs text-muted-foreground">Harga satuan</Text>
                        <Input>
                          <InputField
                            accessibilityLabel={`Harga item ${index + 1}`}
                            keyboardType="decimal-pad"
                            value={line.unitPrice}
                            onChangeText={(value) => updateLine(line.localId, { unitPrice: value })}
                          />
                        </Input>
                      </VStack>
                    ) : (
                      <VStack space="xs" className="flex-1">
                        <Text className="text-xs text-muted-foreground">Harga satuan</Text>
                        <Text className="text-base text-card-foreground">
                          {formatIdr(line.unitPrice)}
                        </Text>
                      </VStack>
                    )}
                  </HStack>

                  {lineErrors[line.localId] ? (
                    <Text className="text-sm text-destructive">{lineErrors[line.localId]}</Text>
                  ) : null}

                  <HStack className="justify-between">
                    <Text className="text-xs text-muted-foreground">
                      {line.kind === "labour" && line.mechanicId
                        ? "Mekanik ditugaskan"
                        : line.kind === "part"
                          ? "Harga katalog"
                          : "Tanpa mekanik"}
                    </Text>
                    <Text className="text-sm font-medium text-card-foreground">
                      {lineTotalLabel(line)}
                    </Text>
                  </HStack>
                </VStack>
              </Card>
            ))
          )}
        </VStack>

        <Card className="gap-0 rounded-2xl p-4">
          <VStack space="sm">
            <HStack className="justify-between">
              <Text className="text-sm text-muted-foreground">Subtotal</Text>
              <Text className="text-sm text-card-foreground">
                {totals ? formatIdr(totals.subtotal) : "—"}
              </Text>
            </HStack>
            <HStack className="justify-between">
              <Text className="text-sm text-muted-foreground">
                PPN {taxSource?.taxRate ?? "—"}%{taxSource?.taxInclusive ? " termasuk" : ""}
              </Text>
              <Text className="text-sm text-card-foreground">
                {totals ? formatIdr(totals.taxAmount) : "—"}
              </Text>
            </HStack>
            <HStack className="justify-between">
              <Text className="text-base font-semibold text-foreground">Total</Text>
              <Text className="text-base font-semibold text-foreground">
                {totals ? formatIdr(totals.total) : "—"}
              </Text>
            </HStack>
          </VStack>
        </Card>

        {saveError ? (
          <Alert variant="destructive" accessibilityRole="alert">
            <AlertIcon as={CircleAlert} />
            <AlertText>{saveError}</AlertText>
          </Alert>
        ) : null}
      </Screen>
      <AlertDialog isOpen={confirmOpen} onClose={() => setConfirmOpen(false)} size="md">
        <AlertDialogBackdrop />
        <AlertDialogContent>
          <AlertDialogHeader>
            <Text className="text-lg font-semibold text-foreground">Simpan transaksi?</Text>
          </AlertDialogHeader>
          <AlertDialogBody className="mt-2">
            <Text className="text-sm text-muted-foreground">
              Transaksi final tidak dapat diubah. Simpan?
            </Text>
          </AlertDialogBody>
          <AlertDialogFooter className="mt-4">
            <Button variant="outline" className="h-11" onPress={() => setConfirmOpen(false)}>
              <ButtonText>Batal</ButtonText>
            </Button>
            <Button
              className="h-11"
              onPress={() => {
                setConfirmOpen(false);
                void submit();
              }}
            >
              <ButtonText>Simpan</ButtonText>
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function lineTotalLabel(line: DraftLine): string {
  const quantity = parseQuantityInput(line.quantity);
  const price = parseMoneyInput(line.unitPrice, { allowZero: true });
  if (!quantity || !price) return "—";
  const total = (quantity.value * price.value + 500n) / 1000n;
  return formatIdr(total);
}

function validationMessages(details: unknown): string {
  if (Array.isArray(details)) {
    const messages = details
      .map((item) =>
        item && typeof item === "object" && "message" in item && typeof item.message === "string"
          ? item.message
          : null,
      )
      .filter((message): message is string => Boolean(message));
    if (messages.length > 0) return messages.join(" ");
  }
  return "Data transaksi tidak valid.";
}

function CustomerStep({
  outletId,
  onSelect,
  onCancel,
}: {
  outletId: string | null;
  onSelect: (customer: Customer) => void;
  onCancel: () => void;
}) {
  const { client, token } = useAuth();
  const queryClient = useQueryClient();
  const [query, setQuery] = useState("");
  const debounced = useDebouncedValue(query, 300);
  const customers = useCustomers(outletId, debounced);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function createCustomer() {
    if (!outletId || !token) return;
    if (name.trim().length === 0 || phone.trim().length < 6) {
      setError("Nama dan nomor telepon wajib diisi.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const created = await client.createCustomer(
        outletId,
        { name: name.trim(), phone: phone.trim() },
        token,
      );
      await queryClient.invalidateQueries({ queryKey: ["customers", outletId] });
      onSelect(created);
    } catch (caught) {
      if (caught instanceof ApiRequestError && caught.code === "CUSTOMER_PHONE_TAKEN") {
        setError("Nomor telepon sudah terdaftar.");
      } else {
        setError("Gagal menyimpan pelanggan.");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen>
      <HStack className="items-center justify-between">
        <Text className="text-2xl font-bold text-foreground">Pelanggan</Text>
        <Button variant="ghost" className="h-9" onPress={onCancel}>
          <ButtonText>Batal</ButtonText>
        </Button>
      </HStack>

      <Input>
        <InputField
          accessibilityLabel="Cari pelanggan"
          placeholder="Cari nama atau telepon"
          value={query}
          onChangeText={setQuery}
          autoCapitalize="none"
        />
      </Input>

      {customers.isPending ? (
        <LoadingState />
      ) : customers.isError ? (
        <ErrorState message="Gagal memuat pelanggan." onRetry={() => customers.refetch()} />
      ) : (customers.data?.data.length ?? 0) === 0 ? (
        <EmptyState message="Pelanggan tidak ditemukan." illustration="no-results" />
      ) : (
        <VStack space="sm">
          {customers.data?.data.map((item) => (
            <Button
              key={item.id}
              variant="outline"
              className="min-h-14 justify-start"
              onPress={() => onSelect(item)}
            >
              <VStack space="xs" className="items-start">
                <ButtonText>{item.name}</ButtonText>
                <Text className="text-xs text-muted-foreground">{item.phone}</Text>
              </VStack>
            </Button>
          ))}
        </VStack>
      )}

      <Card className="gap-0 rounded-2xl p-4">
        <VStack space="sm">
          <Button
            variant="ghost"
            className="h-9 justify-start"
            onPress={() => setCreating((v) => !v)}
          >
            <ButtonText>{creating ? "Tutup form" : "Pelanggan baru"}</ButtonText>
          </Button>
          {creating ? (
            <>
              <Input>
                <InputField
                  accessibilityLabel="Nama pelanggan baru"
                  placeholder="Nama"
                  value={name}
                  onChangeText={setName}
                />
              </Input>
              <Input>
                <InputField
                  accessibilityLabel="Telepon pelanggan baru"
                  placeholder="Nomor telepon"
                  keyboardType="phone-pad"
                  value={phone}
                  onChangeText={setPhone}
                />
              </Input>
              {error ? <Text className="text-sm text-destructive">{error}</Text> : null}
              <Button
                className="h-11"
                disabled={saving}
                onPress={() => void createCustomer()}
                accessibilityLabel="Simpan pelanggan baru"
              >
                {saving ? <ButtonSpinner /> : <ButtonText>Simpan Pelanggan</ButtonText>}
              </Button>
            </>
          ) : null}
        </VStack>
      </Card>
    </Screen>
  );
}

function VehicleStep({
  outletId,
  customer,
  onSelect,
  onBack,
}: {
  outletId: string | null;
  customer: Customer;
  onSelect: (vehicle: Vehicle) => void;
  onBack: () => void;
}) {
  const { client, token } = useAuth();
  const queryClient = useQueryClient();
  const [query, setQuery] = useState("");
  const debounced = useDebouncedValue(query, 300);
  const vehicles = useVehicles(outletId, customer.id, debounced);
  const [creating, setCreating] = useState(false);
  const [plateNumber, setPlateNumber] = useState("");
  const [make, setMake] = useState("");
  const [model, setModel] = useState("");
  const [color, setColor] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function createVehicle() {
    if (!outletId || !token) return;
    if (plateNumber.trim().length === 0) {
      setError("Nomor polisi wajib diisi.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const created = await client.createVehicle(
        outletId,
        {
          customerId: customer.id,
          plateNumber: plateNumber.trim(),
          make: make.trim() || undefined,
          model: model.trim() || undefined,
          color: color.trim() || undefined,
        },
        token,
      );
      await queryClient.invalidateQueries({ queryKey: ["vehicles", outletId] });
      onSelect(created);
    } catch (caught) {
      if (caught instanceof ApiRequestError && caught.code === "VEHICLE_PLATE_TAKEN") {
        setError("Nomor polisi sudah terdaftar.");
      } else {
        setError("Gagal menyimpan kendaraan.");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen>
      <HStack className="items-center justify-between">
        <Text className="text-2xl font-bold text-foreground">Kendaraan</Text>
        <Button variant="ghost" className="h-9" onPress={onBack}>
          <ButtonText>Ganti pelanggan</ButtonText>
        </Button>
      </HStack>
      <Text className="text-sm text-muted-foreground">{customer.name}</Text>

      <Input>
        <InputField
          accessibilityLabel="Cari kendaraan"
          placeholder="Cari nomor polisi"
          value={query}
          onChangeText={setQuery}
          autoCapitalize="characters"
        />
      </Input>

      {vehicles.isPending ? (
        <LoadingState />
      ) : vehicles.isError ? (
        <ErrorState message="Gagal memuat kendaraan." onRetry={() => vehicles.refetch()} />
      ) : (vehicles.data?.data.length ?? 0) === 0 ? (
        <EmptyState message="Kendaraan tidak ditemukan." illustration="no-results" />
      ) : (
        <VStack space="sm">
          {vehicles.data?.data.map((item) => (
            <Button
              key={item.id}
              variant="outline"
              className="min-h-14 justify-start"
              onPress={() => onSelect(item)}
            >
              <VStack space="xs" className="items-start">
                <ButtonText>{item.plateNumber}</ButtonText>
                <Text className="text-xs text-muted-foreground">
                  {[item.make, item.model].filter(Boolean).join(" ") || "—"}
                  {item.lastOdometer !== null ? ` · ${item.lastOdometer} km` : ""}
                </Text>
              </VStack>
            </Button>
          ))}
        </VStack>
      )}

      <Card className="gap-0 rounded-2xl p-4">
        <VStack space="sm">
          <Button
            variant="ghost"
            className="h-9 justify-start"
            onPress={() => setCreating((v) => !v)}
          >
            <ButtonText>{creating ? "Tutup form" : "Kendaraan baru"}</ButtonText>
          </Button>
          {creating ? (
            <>
              <Input>
                <InputField
                  accessibilityLabel="Nomor polisi baru"
                  placeholder="Nomor polisi"
                  autoCapitalize="characters"
                  value={plateNumber}
                  onChangeText={setPlateNumber}
                />
              </Input>
              <HStack space="sm" className="gap-2">
                <Input className="flex-1">
                  <InputField placeholder="Merek" value={make} onChangeText={setMake} />
                </Input>
                <Input className="flex-1">
                  <InputField placeholder="Model" value={model} onChangeText={setModel} />
                </Input>
              </HStack>
              <Input>
                <InputField placeholder="Warna" value={color} onChangeText={setColor} />
              </Input>
              {error ? <Text className="text-sm text-destructive">{error}</Text> : null}
              <Button
                className="h-11"
                disabled={saving}
                onPress={() => void createVehicle()}
                accessibilityLabel="Simpan kendaraan baru"
              >
                {saving ? <ButtonSpinner /> : <ButtonText>Simpan Kendaraan</ButtonText>}
              </Button>
            </>
          ) : null}
        </VStack>
      </Card>
    </Screen>
  );
}

function LabourForm({
  outletId,
  onAdd,
  onCancel,
}: {
  outletId: string | null;
  onAdd: (line: DraftLine) => void;
  onCancel: () => void;
}) {
  const mechanics = useMechanics(outletId);
  const [description, setDescription] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [unitPrice, setUnitPrice] = useState("");
  const [mechanicId, setMechanicId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function add() {
    if (description.trim().length === 0) {
      setError("Deskripsi jasa wajib diisi.");
      return;
    }
    if (!parseQuantityInput(quantity)) {
      setError("Kuantitas tidak valid.");
      return;
    }
    if (!parseMoneyInput(unitPrice, { allowZero: true })) {
      setError("Harga tidak valid.");
      return;
    }
    onAdd({
      kind: "labour",
      localId: randomUUID(),
      description: description.trim(),
      quantity,
      unitPrice,
      mechanicId,
    });
  }

  return (
    <Card className="gap-0 rounded-2xl border-primary/40 p-4">
      <VStack space="sm">
        <Text className="text-base font-semibold text-foreground">Tambah jasa</Text>
        <Input>
          <InputField
            accessibilityLabel="Deskripsi jasa"
            placeholder="Deskripsi jasa"
            value={description}
            onChangeText={setDescription}
          />
        </Input>
        <HStack space="sm" className="gap-2">
          <Input className="flex-1">
            <InputField
              accessibilityLabel="Kuantitas jasa"
              placeholder="Qty"
              keyboardType="decimal-pad"
              value={quantity}
              onChangeText={setQuantity}
            />
          </Input>
          <Input className="flex-1">
            <InputField
              accessibilityLabel="Harga jasa"
              placeholder="Harga satuan"
              keyboardType="decimal-pad"
              value={unitPrice}
              onChangeText={setUnitPrice}
            />
          </Input>
        </HStack>
        <Text className="text-xs text-muted-foreground">Mekanik (opsional)</Text>
        <HStack space="xs" className="flex-wrap gap-2">
          <Button
            size="sm"
            variant={mechanicId === null ? "default" : "outline"}
            className="h-8"
            onPress={() => setMechanicId(null)}
          >
            <ButtonText>Tanpa mekanik</ButtonText>
          </Button>
          {(mechanics.data ?? []).map((mechanic) => (
            <Button
              key={mechanic.id}
              size="sm"
              variant={mechanicId === mechanic.id ? "default" : "outline"}
              className="h-8"
              onPress={() => setMechanicId(mechanic.id)}
            >
              <ButtonText>{mechanic.name}</ButtonText>
            </Button>
          ))}
        </HStack>
        {error ? <Text className="text-sm text-destructive">{error}</Text> : null}
        <HStack space="sm" className="gap-2">
          <Button variant="outline" className="h-10 flex-1" onPress={onCancel}>
            <ButtonText>Batal</ButtonText>
          </Button>
          <Button className="h-10 flex-1" onPress={add}>
            <ButtonText>Tambah</ButtonText>
          </Button>
        </HStack>
      </VStack>
    </Card>
  );
}

function PartForm({
  outletId,
  onAdd,
  onCancel,
}: {
  outletId: string | null;
  onAdd: (line: DraftLine) => void;
  onCancel: () => void;
}) {
  const [query, setQuery] = useState("");
  const debounced = useDebouncedValue(query, 300);
  const stock = useStock(outletId, debounced);
  const [selected, setSelected] = useState<StockRow | null>(null);
  const [quantity, setQuantity] = useState("1");
  const [error, setError] = useState<string | null>(null);

  let warning: string | null = null;
  const parsedQuantity = parseQuantityInput(quantity);
  if (selected && parsedQuantity) {
    try {
      if (parsedQuantity.value > parseQuantity(selected.quantityOnHand)) {
        warning = "Jumlah melebihi stok tercatat. Server akan memvalidasi.";
      }
    } catch {
      warning = null;
    }
  }

  function add() {
    if (!selected) {
      setError("Pilih sparepart.");
      return;
    }
    if (!parsedQuantity) {
      setError("Kuantitas tidak valid.");
      return;
    }
    onAdd({
      kind: "part",
      localId: randomUUID(),
      partId: selected.part.id,
      sku: selected.part.sku,
      name: selected.part.name,
      unit: selected.part.unit,
      quantity,
      unitPrice: selected.part.sellingPrice,
    });
  }

  return (
    <Card className="gap-0 rounded-2xl border-primary/40 p-4">
      <VStack space="sm">
        <Text className="text-base font-semibold text-foreground">Tambah sparepart</Text>
        <Input>
          <InputField
            accessibilityLabel="Cari sparepart"
            placeholder="Cari SKU atau nama"
            value={query}
            onChangeText={(value) => {
              setQuery(value);
              setSelected(null);
            }}
            autoCapitalize="none"
          />
        </Input>
        {stock.isPending ? (
          <Spinner />
        ) : stock.isError ? (
          <ErrorState message="Gagal memuat stok." onRetry={() => stock.refetch()} />
        ) : (stock.data?.data.length ?? 0) === 0 ? (
          <Text className="text-sm text-muted-foreground">Sparepart tidak ditemukan.</Text>
        ) : (
          <VStack space="xs">
            {stock.data?.data.map((row) => (
              <Button
                key={row.part.id}
                size="sm"
                variant={selected?.part.id === row.part.id ? "default" : "outline"}
                className="min-h-[48px] justify-start"
                onPress={() => setSelected(row)}
              >
                <VStack space="xs" className="items-start">
                  <ButtonText>
                    {row.part.sku} · {row.part.name}
                  </ButtonText>
                  <Text className="text-xs text-muted-foreground">
                    {formatIdr(row.part.sellingPrice)} / {row.part.unit} · stok {row.quantityOnHand}
                  </Text>
                </VStack>
              </Button>
            ))}
          </VStack>
        )}
        <Input>
          <InputField
            accessibilityLabel="Kuantitas sparepart"
            placeholder="Qty"
            keyboardType="decimal-pad"
            value={quantity}
            onChangeText={setQuantity}
          />
        </Input>
        {warning ? <Text className="text-xs text-amber-600">{warning}</Text> : null}
        {error ? <Text className="text-sm text-destructive">{error}</Text> : null}
        <HStack space="sm" className="gap-2">
          <Button variant="outline" className="h-10 flex-1" onPress={onCancel}>
            <ButtonText>Batal</ButtonText>
          </Button>
          <Button className="h-10 flex-1" onPress={add}>
            <ButtonText>Tambah</ButtonText>
          </Button>
        </HStack>
      </VStack>
    </Card>
  );
}
