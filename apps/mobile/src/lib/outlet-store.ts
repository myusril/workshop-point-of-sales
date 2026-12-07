import * as SecureStore from "expo-secure-store";

export const OUTLET_KEY = ["workshop", "outlet", "v1"].join(".");

export async function readStoredOutletId(): Promise<string | null> {
  return SecureStore.getItemAsync(OUTLET_KEY);
}

export async function saveStoredOutletId(outletId: string): Promise<void> {
  await SecureStore.setItemAsync(OUTLET_KEY, outletId);
}

export async function clearStoredOutletId(): Promise<void> {
  await SecureStore.deleteItemAsync(OUTLET_KEY);
}
