import type { Customer, Vehicle } from "@workshop/contracts";
import {
  buildCreateTransactionInput,
  calculateDraftTotals,
  idempotencyKeyForRevision,
  mapCreateErrorToLineErrors,
  parseMoneyInput,
  parseQuantityInput,
  type Draft,
} from "@/features/till/draft";

const customer: Customer = {
  id: "11111111-1111-4111-8111-111111111111",
  outletId: "22222222-2222-4222-8222-222222222222",
  name: "Budi",
  phone: "081200000000",
  email: null,
  address: null,
  createdAt: "2026-12-07T00:00:00.000Z",
  updatedAt: "2026-12-07T00:00:00.000Z",
};

const vehicle: Vehicle = {
  id: "33333333-3333-4333-8333-333333333333",
  outletId: customer.outletId,
  customerId: customer.id,
  plateNumber: "B 1234 XYZ",
  make: null,
  model: null,
  modelYear: null,
  color: null,
  vin: null,
  lastOdometer: 1000,
  customer: { id: customer.id, name: customer.name },
  createdAt: "2026-12-07T00:00:00.000Z",
  updatedAt: "2026-12-07T00:00:00.000Z",
};

function draft(overrides: Partial<Draft> = {}): Draft {
  return {
    customer,
    vehicle,
    odometer: "",
    notes: "",
    lines: [],
    ...overrides,
  };
}

describe("transaction draft", () => {
  it("builds an exact labour-only request with no discount or override fields", () => {
    const input = buildCreateTransactionInput(
      draft({
        lines: [
          {
            kind: "labour",
            localId: "local-1",
            description: "  Ganti oli  ",
            quantity: "1",
            unitPrice: "150000",
            mechanicId: "44444444-4444-4444-8444-444444444444",
          },
        ],
      }),
    );

    expect(input).toEqual({
      customerId: customer.id,
      vehicleId: vehicle.id,
      items: [
        {
          lineType: "labour",
          description: "Ganti oli",
          quantity: "1",
          unitPrice: "150000.00",
          mechanicId: "44444444-4444-4444-8444-444444444444",
        },
      ],
    });
    expect(Object.keys(input)).not.toContain("discountAmount");
    expect(input.items[0]).not.toHaveProperty("discountAmount");
    expect(input.items[0]).not.toHaveProperty("overrideReasonCode");
  });

  it("builds a parts-only request without part unitPrice", () => {
    const input = buildCreateTransactionInput(
      draft({
        lines: [
          {
            kind: "part",
            localId: "local-2",
            partId: "55555555-5555-4555-8555-555555555555",
            sku: "OLI-1",
            name: "Oli mesin",
            unit: "pcs",
            quantity: "2",
            unitPrice: "75000.00",
          },
        ],
      }),
    );

    expect(input.items).toEqual([
      { lineType: "part", partId: "55555555-5555-4555-8555-555555555555", quantity: "2" },
    ]);
    expect(input.items[0]).not.toHaveProperty("unitPrice");
  });

  it("supports mixed lines and canonical decimal values", () => {
    const input = buildCreateTransactionInput(
      draft({
        odometer: "123456",
        notes: "  Servis rutin  ",
        lines: [
          {
            kind: "labour",
            localId: "local-1",
            description: "Jasa",
            quantity: "1,5",
            unitPrice: "100000,5",
            mechanicId: null,
          },
          {
            kind: "part",
            localId: "local-2",
            partId: "55555555-5555-4555-8555-555555555555",
            sku: "OLI-1",
            name: "Oli",
            unit: "pcs",
            quantity: "0,25",
            unitPrice: "75000.00",
          },
        ],
      }),
    );

    expect(input.odometer).toBe(123456);
    expect(input.notes).toBe("Servis rutin");
    expect(input.items).toEqual([
      {
        lineType: "labour",
        description: "Jasa",
        quantity: "1.5",
        unitPrice: "100000.50",
      },
      {
        lineType: "part",
        partId: "55555555-5555-4555-8555-555555555555",
        quantity: "0.25",
      },
    ]);
  });

  it("omits optional fields when empty", () => {
    const input = buildCreateTransactionInput(
      draft({
        lines: [
          {
            kind: "labour",
            localId: "local-1",
            description: "Jasa",
            quantity: "1",
            unitPrice: "0",
            mechanicId: null,
          },
        ],
      }),
    );
    expect(input).not.toHaveProperty("odometer");
    expect(input).not.toHaveProperty("notes");
    expect(input.items[0]).not.toHaveProperty("mechanicId");
  });

  it("matches the domain totals for exclusive and inclusive outlets", () => {
    const lines = [
      {
        kind: "labour" as const,
        localId: "local-1",
        description: "Jasa",
        quantity: "1",
        unitPrice: "150000.00",
        mechanicId: null,
      },
      {
        kind: "part" as const,
        localId: "local-2",
        partId: "55555555-5555-4555-8555-555555555555",
        sku: "OLI-1",
        name: "Oli",
        unit: "pcs",
        quantity: "2",
        unitPrice: "75000.00",
      },
    ];

    const exclusive = calculateDraftTotals(lines, { taxRate: "11.00", taxInclusive: false });
    expect(exclusive).not.toBeNull();
    expect(exclusive?.subtotal).toBe(30000000n);
    expect(exclusive?.taxAmount).toBe(3300000n);
    expect(exclusive?.total).toBe(33300000n);

    const inclusive = calculateDraftTotals(lines, { taxRate: "11.00", taxInclusive: true });
    expect(inclusive?.total).toBe(30000000n);
    expect(inclusive?.taxAmount).toBe(2972973n);
  });

  it("validates money and quantity input", () => {
    expect(parseMoneyInput("150000")).toEqual({ canonical: "150000.00", value: 15000000n });
    expect(parseMoneyInput("150000,5")).toEqual({ canonical: "150000.50", value: 15000050n });
    expect(parseMoneyInput("0")).toBeNull();
    expect(parseMoneyInput("1.234")).toBeNull();
    expect(parseMoneyInput("-1")).toBeNull();

    expect(parseQuantityInput("1,5")).toEqual({ canonical: "1.5", value: 1500n });
    expect(parseQuantityInput("0")).toBeNull();
    expect(parseQuantityInput("1.2345")).toBeNull();
    expect(parseQuantityInput("abc")).toBeNull();
  });

  it("reuses an idempotency key only while the revision is unchanged", () => {
    const first = idempotencyKeyForRevision(null, 3, () => "key-1");
    expect(first.reused).toBe(false);
    expect(first.state).toEqual({ key: "key-1", revision: 3 });

    const retry = idempotencyKeyForRevision(first.state, 3, () => "key-2");
    expect(retry.reused).toBe(true);
    expect(retry.state.key).toBe("key-1");

    const edited = idempotencyKeyForRevision(retry.state, 4, () => "key-2");
    expect(edited.reused).toBe(false);
    expect(edited.state).toEqual({ key: "key-2", revision: 4 });
  });
});

describe("server error to line mapping", () => {
  const lines = [
    {
      kind: "labour" as const,
      localId: "labour-1",
      description: "Jasa",
      quantity: "1",
      unitPrice: "100000.00",
      mechanicId: null,
    },
    {
      kind: "part" as const,
      localId: "part-1",
      partId: "55555555-5555-4555-8555-555555555555",
      sku: "OLI-1",
      name: "Oli",
      unit: "pcs",
      quantity: "2",
      unitPrice: "75000.00",
    },
  ];

  it("maps STOCK_INSUFFICIENT to the matching part line", () => {
    expect(
      mapCreateErrorToLineErrors(
        {
          code: "STOCK_INSUFFICIENT",
          details: {
            partId: "55555555-5555-4555-8555-555555555555",
            requested: "2",
            available: "1",
          },
        },
        lines,
      ),
    ).toEqual({ "part-1": "Stok tersedia 1." });
  });

  it("maps VALIDATION_FAILED item paths to local line ids", () => {
    expect(
      mapCreateErrorToLineErrors(
        {
          code: "VALIDATION_FAILED",
          details: [
            { path: "items.0.quantity", message: "Kuantitas tidak valid" },
            { path: "items.1.quantity", message: "Melebihi stok" },
            { path: "customerId", message: "Pelanggan tidak valid" },
          ],
        },
        lines,
      ),
    ).toEqual({
      "labour-1": "Kuantitas tidak valid",
      "part-1": "Melebihi stok",
    });
  });

  it("ignores unrelated errors", () => {
    expect(mapCreateErrorToLineErrors({ code: "INVOICE_CONFLICT", details: null }, lines)).toEqual(
      {},
    );
  });
});
