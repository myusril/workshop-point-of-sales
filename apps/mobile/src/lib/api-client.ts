import {
  apiErrorSchema,
  customerListResponseSchema,
  customerResponseSchema,
  loginSchema,
  mechanicListResponseSchema,
  mechanicTransactionDetailResponseSchema,
  mechanicVehicleHistoryResponseSchema,
  mechanicWorkloadResponseSchema,
  meResponseSchema,
  outletDetailResponseSchema,
  paymentCreateResponseSchema,
  stockListResponseSchema,
  transactionCreateResponseSchema,
  transactionDetailResponseSchema,
  transactionListResponseSchema,
  vehicleListResponseSchema,
  vehicleResponseSchema,
  type CreateCustomerInput,
  type CreatePaymentRequest,
  type CreateTransactionRequest,
  type CreateVehicleInput,
  type Customer,
  type LoginInput,
  type Mechanic,
  type MechanicTransactionDetail,
  type MechanicVehicleHistoryItem,
  type MechanicWorkloadResponse,
  type MeResponse,
  type OutletDetail,
  type PaymentCreateResponse,
  type PaymentStatus,
  type StockRow,
  type TransactionDetail,
  type TransactionListItem,
  type Vehicle,
} from "@workshop/contracts";
import type { ZodType } from "zod";

export type ApiErrorKind =
  | "unauthorized"
  | "forbidden"
  | "not-found"
  | "conflict"
  | "validation"
  | "rate-limited"
  | "network"
  | "invalid-response"
  | "server";

export class ApiRequestError extends Error {
  readonly kind: ApiErrorKind;
  readonly status: number | undefined;
  readonly code: string | null;
  readonly details: unknown;

  constructor(
    kind: ApiErrorKind,
    message: string,
    status?: number,
    code: string | null = null,
    details: unknown = null,
  ) {
    super(message);
    this.name = "ApiRequestError";
    this.kind = kind;
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

type ApiClientOptions = {
  baseUrl: string;
  fetchImpl?: FetchLike;
  onUnauthorized?: () => void;
};

export type SignInResult = {
  token: string;
};

export type SessionContext = MeResponse["data"];

export type Page<T> = { data: T[]; nextCursor?: string };

export type ListQuery = {
  limit?: number;
  cursor?: string;
  q?: string;
};

type TransactionListOptions = ListQuery & {
  paymentStatus?: PaymentStatus | "all";
  status?: "final" | "void" | "all";
};

function buildQuery(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === "") continue;
    search.set(key, String(value));
  }
  const serialized = search.toString();
  return serialized ? `?${serialized}` : "";
}

function statusToKind(status: number): ApiErrorKind {
  if (status === 401) return "unauthorized";
  if (status === 403) return "forbidden";
  if (status === 404) return "not-found";
  if (status === 409) return "conflict";
  if (status === 422) return "validation";
  if (status === 429) return "rate-limited";
  return "server";
}

export class ApiClient {
  private readonly baseUrl: string;
  private readonly fetchImpl: FetchLike;
  private readonly onUnauthorized: (() => void) | undefined;

  constructor({ baseUrl, fetchImpl, onUnauthorized }: ApiClientOptions) {
    this.baseUrl = baseUrl.replace(/\/+$/, "");
    this.fetchImpl = fetchImpl ?? ((input, init) => fetch(input, init));
    this.onUnauthorized = onUnauthorized;
  }

  get originUrl(): string {
    return this.baseUrl;
  }

  async signIn(input: LoginInput): Promise<SignInResult> {
    const body = loginSchema.parse(input);
    const response = await this.request("/api/auth/sign-in/email", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: this.origin(),
      },
      body: JSON.stringify(body),
    });

    if (response.status === 401) {
      throw new ApiRequestError("unauthorized", "Email atau kata sandi salah.", 401);
    }
    if (response.status === 429) {
      throw new ApiRequestError(
        "rate-limited",
        "Terlalu banyak percobaan masuk. Coba lagi nanti.",
        429,
      );
    }
    if (!response.ok) {
      throw new ApiRequestError("server", "Server menolak permintaan masuk.", response.status);
    }

    const headerToken = response.headers.get("set-auth-token");
    if (headerToken) return { token: headerToken };

    const payload = (await this.readJson(response)) as { token?: unknown } | null;
    if (payload && typeof payload.token === "string" && payload.token.length > 0) {
      return { token: payload.token };
    }

    throw new ApiRequestError(
      "invalid-response",
      "Server tidak mengembalikan token sesi.",
      response.status,
    );
  }

  async me(token: string): Promise<SessionContext> {
    const response = await this.authorizedRequest("/api/v1/me", token, { method: "GET" });
    return this.parse(response, meResponseSchema, "Respons profil tidak sesuai kontrak.").then(
      (payload) => payload.data,
    );
  }

  async getOutlet(outletId: string, token: string): Promise<OutletDetail> {
    const response = await this.authorizedRequest(
      `/api/v1/outlets/${encodeURIComponent(outletId)}`,
      token,
      { method: "GET" },
    );
    const payload = await this.parse(
      response,
      outletDetailResponseSchema,
      "Respons outlet tidak sesuai kontrak.",
    );
    return payload.data;
  }

  async listCustomers(outletId: string, query: ListQuery, token: string): Promise<Page<Customer>> {
    const path = `/api/v1/outlets/${encodeURIComponent(outletId)}/customers${buildQuery({
      limit: query.limit ?? 20,
      cursor: query.cursor,
      q: query.q,
    })}`;
    return this.getPage(path, customerListResponseSchema, token);
  }

  async createCustomer(
    outletId: string,
    input: CreateCustomerInput,
    token: string,
  ): Promise<Customer> {
    const response = await this.authorizedRequest(
      `/api/v1/outlets/${encodeURIComponent(outletId)}/customers`,
      token,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(input),
      },
    );
    const payload = await this.parse(
      response,
      customerResponseSchema,
      "Respons pelanggan tidak sesuai kontrak.",
    );
    return payload.data;
  }

  async listVehicles(
    outletId: string,
    query: ListQuery & { customerId?: string },
    token: string,
  ): Promise<Page<Vehicle>> {
    const path = `/api/v1/outlets/${encodeURIComponent(outletId)}/vehicles${buildQuery({
      limit: query.limit ?? 20,
      cursor: query.cursor,
      q: query.q,
      customerId: query.customerId,
    })}`;
    return this.getPage(path, vehicleListResponseSchema, token);
  }

  async createVehicle(
    outletId: string,
    input: CreateVehicleInput,
    token: string,
  ): Promise<Vehicle> {
    const response = await this.authorizedRequest(
      `/api/v1/outlets/${encodeURIComponent(outletId)}/vehicles`,
      token,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(input),
      },
    );
    const payload = await this.parse(
      response,
      vehicleResponseSchema,
      "Respons kendaraan tidak sesuai kontrak.",
    );
    return payload.data;
  }

  async listStock(outletId: string, query: ListQuery, token: string): Promise<Page<StockRow>> {
    const path = `/api/v1/outlets/${encodeURIComponent(outletId)}/stock${buildQuery({
      limit: query.limit ?? 20,
      cursor: query.cursor,
      q: query.q,
    })}`;
    return this.getPage(path, stockListResponseSchema, token);
  }

  async listMechanics(outletId: string, token: string): Promise<Mechanic[]> {
    const path = `/api/v1/outlets/${encodeURIComponent(outletId)}/mechanics${buildQuery({
      limit: 100,
    })}`;
    const page = await this.getPage(path, mechanicListResponseSchema, token);
    return page.data;
  }

  async createTransaction(
    outletId: string,
    input: CreateTransactionRequest,
    idempotencyKey: string,
    token: string,
  ): Promise<TransactionDetail> {
    const response = await this.authorizedRequest(
      `/api/v1/outlets/${encodeURIComponent(outletId)}/transactions`,
      token,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "idempotency-key": idempotencyKey,
        },
        body: JSON.stringify(input),
      },
    );
    const payload = await this.parse(
      response,
      transactionCreateResponseSchema,
      "Respons transaksi tidak sesuai kontrak.",
    );
    return payload.data;
  }

  async listTransactions(
    outletId: string,
    query: TransactionListOptions,
    token: string,
  ): Promise<Page<TransactionListItem>> {
    const path = `/api/v1/outlets/${encodeURIComponent(outletId)}/transactions${buildQuery({
      limit: query.limit ?? 20,
      cursor: query.cursor,
      q: query.q,
      paymentStatus: query.paymentStatus,
      status: query.status ?? "all",
    })}`;
    return this.getPage(path, transactionListResponseSchema, token);
  }

  async getTransaction(
    outletId: string,
    transactionId: string,
    token: string,
  ): Promise<TransactionDetail> {
    const response = await this.authorizedRequest(
      `/api/v1/outlets/${encodeURIComponent(outletId)}/transactions/${encodeURIComponent(
        transactionId,
      )}`,
      token,
      { method: "GET" },
    );
    const payload = await this.parse(
      response,
      transactionDetailResponseSchema,
      "Respons transaksi tidak sesuai kontrak.",
    );
    return payload.data;
  }

  async getMechanicTransaction(
    outletId: string,
    transactionId: string,
    token: string,
  ): Promise<MechanicTransactionDetail> {
    const response = await this.authorizedRequest(
      `/api/v1/outlets/${encodeURIComponent(outletId)}/transactions/${encodeURIComponent(
        transactionId,
      )}`,
      token,
      { method: "GET" },
    );
    const payload = await this.parse(
      response,
      mechanicTransactionDetailResponseSchema,
      "Respons transaksi tidak sesuai kontrak.",
    );
    return payload.data;
  }

  async createPayment(
    outletId: string,
    transactionId: string,
    input: CreatePaymentRequest,
    idempotencyKey: string,
    token: string,
  ): Promise<PaymentCreateResponse> {
    const response = await this.authorizedRequest(
      `/api/v1/outlets/${encodeURIComponent(outletId)}/transactions/${encodeURIComponent(
        transactionId,
      )}/payments`,
      token,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "idempotency-key": idempotencyKey,
        },
        body: JSON.stringify(input),
      },
    );
    return this.parse(
      response,
      paymentCreateResponseSchema,
      "Respons pembayaran tidak sesuai kontrak.",
    );
  }

  async getMechanicWorkload(
    outletId: string,
    query: { from: string; to: string; limit?: number; cursor?: string },
    token: string,
  ): Promise<MechanicWorkloadResponse> {
    const path = `/api/v1/reports/mechanic-workload${buildQuery({
      outletId,
      from: query.from,
      to: query.to,
      limit: query.limit ?? 20,
      cursor: query.cursor,
    })}`;
    const response = await this.authorizedRequest(path, token, { method: "GET" });
    return this.parse(
      response,
      mechanicWorkloadResponseSchema,
      "Respons beban kerja tidak sesuai kontrak.",
    );
  }

  async getMechanicVehicleHistory(
    outletId: string,
    vehicleId: string,
    query: { limit?: number; cursor?: string },
    token: string,
  ): Promise<Page<MechanicVehicleHistoryItem>> {
    const path = `/api/v1/outlets/${encodeURIComponent(outletId)}/vehicles/${encodeURIComponent(
      vehicleId,
    )}/history${buildQuery({ limit: query.limit ?? 20, cursor: query.cursor })}`;
    return this.getPage(path, mechanicVehicleHistoryResponseSchema, token);
  }

  /** Bearer-authenticated A4 receipt PDF URL; the token is never placed in the URL. */
  receiptPdfUrl(outletId: string, transactionId: string): string {
    return `${this.baseUrl}/api/v1/outlets/${encodeURIComponent(
      outletId,
    )}/transactions/${encodeURIComponent(transactionId)}/receipt.pdf`;
  }

  private async getPage<T>(
    path: string,
    schema: ZodType<{ data: T[]; nextCursor?: string }>,
    token: string,
  ): Promise<Page<T>> {
    const response = await this.authorizedRequest(path, token, { method: "GET" });
    return this.parse(response, schema, "Respons daftar tidak sesuai kontrak.");
  }

  private authorizedRequest(path: string, token: string, init: RequestInit): Promise<Response> {
    return this.request(path, {
      ...init,
      headers: {
        ...init.headers,
        authorization: `Bearer ${token}`,
      },
    });
  }

  private async parse<T>(
    response: Response,
    schema: ZodType<T>,
    invalidMessage: string,
  ): Promise<T> {
    const payload = await this.readJson(response);

    if (response.status === 401) {
      this.onUnauthorized?.();
      throw new ApiRequestError("unauthorized", "Sesi sudah berakhir.", 401);
    }

    if (!response.ok) {
      const parsedError = apiErrorSchema.safeParse(payload);
      const code = parsedError.success ? parsedError.data.error.code : null;
      const message = parsedError.success
        ? parsedError.data.error.message
        : "Server menolak permintaan.";
      const details = parsedError.success ? (parsedError.data.error.details ?? null) : null;
      throw new ApiRequestError(
        statusToKind(response.status),
        message,
        response.status,
        code,
        details,
      );
    }

    const parsed = schema.safeParse(payload);
    if (!parsed.success) {
      throw new ApiRequestError("invalid-response", invalidMessage, response.status);
    }
    return parsed.data;
  }

  private origin(): string {
    try {
      return new URL(this.baseUrl).origin;
    } catch {
      return this.baseUrl;
    }
  }

  private async request(path: string, init: RequestInit): Promise<Response> {
    try {
      return await this.fetchImpl(`${this.baseUrl}${path}`, {
        ...init,
        headers: {
          accept: "application/json",
          ...init.headers,
        },
      });
    } catch {
      throw new ApiRequestError("network", "Tidak dapat terhubung ke server.");
    }
  }

  private async readJson(response: Response): Promise<unknown> {
    try {
      return (await response.json()) as unknown;
    } catch {
      return null;
    }
  }
}

export function readApiError(payload: unknown): { code: string; message: string } | null {
  const parsed = apiErrorSchema.safeParse(payload);
  return parsed.success ? parsed.data.error : null;
}
