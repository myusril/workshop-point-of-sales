import {
  apiErrorSchema,
  loginSchema,
  meResponseSchema,
  type LoginInput,
  type MeResponse,
} from "@workshop/contracts";

export type ApiErrorKind =
  "unauthorized" | "rate-limited" | "network" | "invalid-response" | "server";

export class ApiRequestError extends Error {
  readonly kind: ApiErrorKind;
  readonly status: number | undefined;

  constructor(kind: ApiErrorKind, message: string, status?: number) {
    super(message);
    this.name = "ApiRequestError";
    this.kind = kind;
    this.status = status;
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

export class ApiClient {
  private readonly baseUrl: string;
  private readonly fetchImpl: FetchLike;
  private readonly onUnauthorized: (() => void) | undefined;

  constructor({ baseUrl, fetchImpl, onUnauthorized }: ApiClientOptions) {
    this.baseUrl = baseUrl.replace(/\/+$/, "");
    this.fetchImpl = fetchImpl ?? ((input, init) => fetch(input, init));
    this.onUnauthorized = onUnauthorized;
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
    const response = await this.request("/api/v1/me", {
      method: "GET",
      headers: {
        authorization: `Bearer ${token}`,
      },
    });

    if (response.status === 401) {
      this.onUnauthorized?.();
      throw new ApiRequestError("unauthorized", "Sesi sudah berakhir.", 401);
    }
    if (!response.ok) {
      throw new ApiRequestError("server", "Gagal memuat profil pengguna.", response.status);
    }

    const payload = await this.readJson(response);
    const parsed = meResponseSchema.safeParse(payload);
    if (!parsed.success) {
      throw new ApiRequestError(
        "invalid-response",
        "Respons profil tidak sesuai kontrak.",
        response.status,
      );
    }
    return parsed.data.data;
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
