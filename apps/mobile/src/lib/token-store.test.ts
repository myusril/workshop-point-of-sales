jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

import * as SecureStore from "expo-secure-store";
import { clearToken, readToken, saveToken, TOKEN_KEY } from "@/lib/token-store";

const mockedSecureStore = jest.mocked(SecureStore);

describe("token store", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("persists the bearer token only in expo-secure-store", async () => {
    mockedSecureStore.setItemAsync.mockResolvedValueOnce();
    await saveToken("bearer-token-value");

    expect(mockedSecureStore.setItemAsync).toHaveBeenCalledTimes(1);
    expect(mockedSecureStore.setItemAsync).toHaveBeenCalledWith(TOKEN_KEY, "bearer-token-value");
  });

  it("reads a stored token and returns null when absent", async () => {
    mockedSecureStore.getItemAsync.mockResolvedValueOnce("stored-token");
    await expect(readToken()).resolves.toBe("stored-token");

    mockedSecureStore.getItemAsync.mockResolvedValueOnce(null);
    await expect(readToken()).resolves.toBeNull();
    expect(mockedSecureStore.getItemAsync).toHaveBeenCalledWith(TOKEN_KEY);
  });

  it("deletes the token on logout", async () => {
    mockedSecureStore.deleteItemAsync.mockResolvedValueOnce();
    await clearToken();

    expect(mockedSecureStore.deleteItemAsync).toHaveBeenCalledWith(TOKEN_KEY);
  });
});
