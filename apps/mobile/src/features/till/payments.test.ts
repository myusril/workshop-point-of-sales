import { validatePayment } from "@/features/till/payments";

const balance = 13300000n; // Rp 133.000,00

describe("payment validation", () => {
  it("requires cash tendered and computes change", () => {
    const missing = validatePayment(
      { method: "cash", amount: "100000", tendered: "", reference: "" },
      balance,
    );
    expect(missing.request).toBeNull();
    expect(missing.errors.tendered).toMatch(/wajib/);

    const short = validatePayment(
      { method: "cash", amount: "100000", tendered: "90000", reference: "" },
      balance,
    );
    expect(short.request).toBeNull();
    expect(short.errors.tendered).toMatch(/kurang/);

    const ok = validatePayment(
      { method: "cash", amount: "100000", tendered: "120000", reference: "" },
      balance,
    );
    expect(ok.request).toEqual({
      method: "cash",
      amount: "100000.00",
      tenderedAmount: "120000.00",
    });
    expect(ok.change).toBe(2000000n);
  });

  it("rejects overpayment and zero", () => {
    const over = validatePayment(
      { method: "transfer", amount: "133000.01", tendered: "", reference: "" },
      balance,
    );
    expect(over.request).toBeNull();
    expect(over.errors.amount).toMatch(/Melebihi sisa tagihan/);

    const zero = validatePayment(
      { method: "transfer", amount: "0", tendered: "", reference: "" },
      balance,
    );
    expect(zero.request).toBeNull();
  });

  it("accepts exact balance and partial non-cash payments", () => {
    const exact = validatePayment(
      { method: "qris", amount: "133000", tendered: "", reference: "REF-1" },
      balance,
    );
    expect(exact.request).toEqual({
      method: "qris",
      amount: "133000.00",
      reference: "REF-1",
    });

    const partial = validatePayment(
      { method: "debit", amount: "50000", tendered: "", reference: "" },
      balance,
    );
    expect(partial.request).toEqual({ method: "debit", amount: "50000.00" });
    expect(partial.change).toBeNull();
  });

  it("accepts full payment and ignores cash-only fields for non-cash", () => {
    const full = validatePayment(
      { method: "cash", amount: "133000", tendered: "133000", reference: "" },
      balance,
    );
    expect(full.request?.tenderedAmount).toBe("133000.00");
    expect(full.change).toBe(0n);
  });

  it("rejects an over-long reference", () => {
    const result = validatePayment(
      { method: "transfer", amount: "1000", tendered: "", reference: "x".repeat(121) },
      balance,
    );
    expect(result.request).toBeNull();
    expect(result.errors.reference).toBeDefined();
  });
});
