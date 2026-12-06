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
