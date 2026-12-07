/* eslint-disable @typescript-eslint/no-require-imports */
const { withAndroidManifest } = require("expo/config-plugins");

const MANAGED_PERMISSIONS = new Set([
  "android.permission.BLUETOOTH",
  "android.permission.BLUETOOTH_ADMIN",
  "android.permission.BLUETOOTH_CONNECT",
  "android.permission.BLUETOOTH_SCAN",
  "android.permission.BLUETOOTH_ADVERTISE",
  "android.permission.ACCESS_FINE_LOCATION",
  "android.permission.ACCESS_COARSE_LOCATION",
]);

/**
 * Android manifest permissions for paired ESC/POS printing.
 *
 * Android 12+ needs BLUETOOTH_CONNECT and BLUETOOTH_SCAN at runtime. Legacy
 * BLUETOOTH/BLUETOOTH_ADMIN stay capped at API 30. The thermal library also
 * declares BLUETOOTH_ADVERTISE, which a printer client never uses; removing it
 * keeps the permission surface minimal.
 */
module.exports = function withBluetoothPermissions(config) {
  return withAndroidManifest(config, (config) => {
    const manifest = config.modResults.manifest;
    manifest.$ = manifest.$ ?? {};
    manifest.$["xmlns:tools"] = "http://schemas.android.com/tools";

    const existing = Array.isArray(manifest["uses-permission"]) ? manifest["uses-permission"] : [];
    const kept = existing.filter(
      (entry) => !MANAGED_PERMISSIONS.has(entry?.$?.["android:name"] ?? ""),
    );

    manifest["uses-permission"] = [
      ...kept,
      {
        $: {
          "android:name": "android.permission.BLUETOOTH",
          "android:maxSdkVersion": "30",
        },
      },
      {
        $: {
          "android:name": "android.permission.BLUETOOTH_ADMIN",
          "android:maxSdkVersion": "30",
        },
      },
      {
        $: {
          "android:name": "android.permission.BLUETOOTH_CONNECT",
        },
      },
      {
        $: {
          "android:name": "android.permission.BLUETOOTH_SCAN",
          "android:usesPermissionFlags": "neverForLocation",
          "tools:replace": "android:usesPermissionFlags",
        },
      },
      {
        $: {
          "android:name": "android.permission.BLUETOOTH_ADVERTISE",
          "tools:node": "remove",
        },
      },
      {
        $: {
          "android:name": "android.permission.ACCESS_FINE_LOCATION",
          "tools:node": "remove",
        },
      },
      {
        $: {
          "android:name": "android.permission.ACCESS_COARSE_LOCATION",
          "tools:node": "remove",
        },
      },
    ];

    return config;
  });
};
