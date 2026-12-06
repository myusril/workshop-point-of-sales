const DEFAULT_ANDROID_EMULATOR_HOST = "http://10.0.2.2:3000";

/**
 * Public API origin. Expo inlines EXPO_PUBLIC_* values at build time.
 * The emulator fallback keeps local development unblocked without baking a
 * machine-specific address into the app.
 */
export function getApiBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL?.trim();
  const baseUrl = configured && configured.length > 0 ? configured : DEFAULT_ANDROID_EMULATOR_HOST;
  return baseUrl.replace(/\/+$/, "");
}
