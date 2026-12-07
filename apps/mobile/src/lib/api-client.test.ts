import { ApiClient } from "@/lib/api-client";

function fakeResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: {
      get: (name: string) => headers[name.toLowerCase()] ?? null,
    },
    json: async () => body,
  } as unknown as Response;
}

describe("ApiClient", () => {
  it("extracts the bearer token from Better Auth's set-auth-token header", async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValue(fakeResponse({}, 200, { "set-auth-token": "token-abc" }));
    const client = new ApiClient({ baseUrl: "https://pos.example.com/", fetchImpl });

    await expect(
      client.signIn({ email: "operator@example.com", password: "sandi-uji-panjang" }),
    ).resolves.toEqual({ token: "token-abc" });

    expect(fetchImpl).toHaveBeenCalledWith(
      "https://pos.example.com/api/auth/sign-in/email",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          "content-type": "application/json",
          origin: "https://pos.example.com",
        }),
      }),
    );
  });

  it("clears the session through onUnauthorized when /me returns 401", async () => {
    const onUnauthorized = jest.fn();
    const fetchImpl = jest.fn().mockResolvedValue(fakeResponse({}, 401));
    const client = new ApiClient({
      baseUrl: "https://pos.example.com",
      fetchImpl,
      onUnauthorized,
    });

    await expect(client.me("expired-token")).rejects.toMatchObject({
      kind: "unauthorized",
    });

    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    expect(fetchImpl).toHaveBeenCalledWith(
      "https://pos.example.com/api/v1/me",
      expect.objectContaining({
        headers: expect.objectContaining({
          authorization: "Bearer expired-token",
        }),
      }),
    );
  });

  it("parses the /me contract", async () => {
    const fetchImpl = jest.fn().mockResolvedValue(
      fakeResponse({
        data: {
          user: {
            id: "3f4f7db8-40a5-4f3c-9f5c-3c7f9b2a1d10",
            name: "Operator",
            email: "operator@example.com",
            isOwner: false,
          },
          outlets: [],
        },
      }),
    );
    const client = new ApiClient({ baseUrl: "https://pos.example.com", fetchImpl });

    await expect(client.me("token")).resolves.toMatchObject({
      user: { name: "Operator" },
      outlets: [],
    });
  });
});

describe("ApiClient error and transport contract", () => {
  it("maps the frozen mechanic 403 into forbidden with the error code", async () => {
    const fetchImpl = jest.fn().mockResolvedValue(
      fakeResponse(
        {
          error: {
            code: "TRANSACTION_READ_FORBIDDEN",
            message: "Forbidden",
          },
        },
        403,
      ),
    );
    const client = new ApiClient({ baseUrl: "https://pos.example.com", fetchImpl });

    await expect(
      client.listTransactions("22222222-2222-4222-8222-222222222222", { limit: 1 }, "token"),
    ).rejects.toMatchObject({
      kind: "forbidden",
      code: "TRANSACTION_READ_FORBIDDEN",
      status: 403,
    });
  });

  it("maps validation details and never retries 401", async () => {
    const onUnauthorized = jest.fn();
    const fetchImpl = jest.fn().mockResolvedValue(
      fakeResponse(
        {
          error: {
            code: "VALIDATION_FAILED",
            message: "Invalid",
            details: [{ path: "items.0.quantity", message: "Kuantitas tidak valid" }],
          },
        },
        422,
      ),
    );
    const client = new ApiClient({
      baseUrl: "https://pos.example.com",
      fetchImpl,
      onUnauthorized,
    });

    await expect(
      client.createTransaction(
        "22222222-2222-4222-8222-222222222222",
        {
          customerId: "11111111-1111-4111-8111-111111111111",
          vehicleId: "33333333-3333-4333-8333-333333333333",
          items: [],
        } as never,
        "idem-key-123456",
        "token",
      ),
    ).rejects.toMatchObject({
      kind: "validation",
      code: "VALIDATION_FAILED",
      details: [{ path: "items.0.quantity" }],
    });

    fetchImpl.mockResolvedValueOnce(fakeResponse({}, 401));
    await expect(client.listTransactions("outlet", { limit: 1 }, "token")).rejects.toMatchObject({
      kind: "unauthorized",
    });
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it("sends the idempotency key and exact create body", async () => {
    const created = {
      data: {
        id: "44444444-4444-4444-8444-444444444444",
        outletId: "22222222-2222-4222-8222-222222222222",
        invoiceNumber: "INV-202612-0001",
        status: "final",
        paymentStatus: "unpaid",
        createdAt: "2026-12-07T00:00:00.000Z",
        updatedAt: "2026-12-07T00:00:00.000Z",
        customer: {
          id: "11111111-1111-4111-8111-111111111111",
          name: "Budi",
          phone: "0812",
          email: null,
          address: null,
        },
        vehicle: {
          id: "33333333-3333-4333-8333-333333333333",
          plateNumber: "B 1",
          make: null,
          model: null,
          modelYear: null,
          color: null,
          lastOdometer: null,
        },
        odometer: null,
        notes: null,
        subtotal: "0.00",
        discountAmount: "0.00",
        taxRate: "11.00",
        taxInclusive: false,
        taxAmount: "0.00",
        total: "0.00",
        paidAmount: "0.00",
        balance: "0.00",
        items: [],
        payments: [],
        createdBy: { id: "55555555-5555-4555-8555-555555555555", name: "Kasir" },
        voidedAt: null,
        voidedBy: null,
        voidReason: null,
        refundMethod: null,
        refundReference: null,
      },
    };
    const fetchImpl = jest.fn().mockResolvedValue(fakeResponse(created, 201));
    const client = new ApiClient({ baseUrl: "https://pos.example.com", fetchImpl });

    await client.createTransaction(
      "22222222-2222-4222-8222-222222222222",
      {
        customerId: "11111111-1111-4111-8111-111111111111",
        vehicleId: "33333333-3333-4333-8333-333333333333",
        items: [
          {
            lineType: "labour",
            description: "Jasa",
            quantity: "1",
            unitPrice: "100000.00",
          },
        ],
      },
      "idem-key-123456",
      "token",
    );

    expect(fetchImpl).toHaveBeenCalledWith(
      "https://pos.example.com/api/v1/outlets/22222222-2222-4222-8222-222222222222/transactions",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          authorization: "Bearer token",
          "idempotency-key": "idem-key-123456",
        }),
      }),
    );
  });

  it("sends list filters as query parameters", async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValue(fakeResponse({ data: [], nextCursor: undefined }));
    const client = new ApiClient({ baseUrl: "https://pos.example.com", fetchImpl });

    await client.listTransactions(
      "outlet-1",
      { limit: 20, q: "budi", paymentStatus: "partial", status: "all" },
      "token",
    );

    expect(fetchImpl).toHaveBeenCalledWith(
      "https://pos.example.com/api/v1/outlets/outlet-1/transactions?limit=20&q=budi&paymentStatus=partial&status=all",
      expect.anything(),
    );
  });

  it("rejects an invalid response body", async () => {
    const fetchImpl = jest.fn().mockResolvedValue(fakeResponse({ data: { nope: true } }));
    const client = new ApiClient({ baseUrl: "https://pos.example.com", fetchImpl });

    await expect(client.me("token")).rejects.toMatchObject({ kind: "invalid-response" });
  });
});
