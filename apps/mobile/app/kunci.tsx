import { useRouter } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useAuth } from "@/src/providers/AuthProvider";
import { useSync } from "@/src/providers/SyncProvider";
import { PIN_LENGTH } from "@/src/auth/pin";
import { Notice } from "@/src/components/forms";
import { TextLink } from "@/src/components/ui";
import { FrameHeader, NumericKeypad, Screen } from "@/src/ui";
import { useTheme } from "@/src/theme/ThemeProvider";

/**
 * Shared-device lock (DESIGN §7.7, §7.9): the signed-in identity, the PIN dots,
 * the keypad, and the pending-queue count. A wrong PIN clears the entry and
 * keeps the session; a locked-out PIN requires the full password sign-in.
 */
export default function KunciScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { session, unlock, forgetDevice } = useAuth();
  const { pendingTotal, lastError } = useSync();
  const [value, setValue] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const roleLabel =
    session?.user.role === "MECHANIC"
      ? "Mekanik"
      : session?.user.role === "CASHIER"
        ? "Kasir"
        : session?.user.role === "ADMIN"
          ? "Admin"
          : "Pemilik";

  async function submit(pin: string) {
    if (checking) return;
    setChecking(true);
    try {
      const result = await unlock(pin);
      if (result.ok) {
        router.replace("/");
        return;
      }
      setMessage(result.message ?? "PIN tidak dapat diverifikasi.");
      setValue("");
      if (result.requiresFullLogin) {
        await forgetDevice();
        router.replace("/masuk");
      }
    } finally {
      setChecking(false);
    }
  }

  return (
    <SafeAreaView
      edges={["top", "bottom"]}
      style={{ flex: 1, backgroundColor: theme.color.surface.canvas }}
    >
      <FrameHeader
        title="Perangkat terkunci"
        subtitle={`${session?.user.name ?? "Pengguna"} · ${roleLabel}`}
      />
      <Screen edges={[]} style={{ justifyContent: "center" }}>
        <View
          style={{
            width: "100%",
            maxWidth: 480,
            alignSelf: "center",
            gap: theme.spacing[16],
          }}
        >
          {pendingTotal > 0 ? (
            <Notice
              tone="warning"
              message={`${pendingTotal} transaksi menunggu sinkron di perangkat ini.`}
            />
          ) : null}

          <View
            accessibilityLabel={`${value.length} dari ${PIN_LENGTH} angka terisi`}
            style={{
              flexDirection: "row",
              justifyContent: "center",
              gap: theme.spacing[12],
            }}
          >
            {Array.from({ length: PIN_LENGTH }, (_entry, index) => (
              <View
                key={index}
                style={{
                  width: theme.spacing[20],
                  height: theme.spacing[20],
                  borderRadius: theme.radius.full,
                  borderWidth: theme.border.width.focus,
                  borderColor:
                    index < value.length
                      ? theme.color.accent.default
                      : theme.color.border.default,
                  backgroundColor:
                    index < value.length ? theme.color.accent.default : "transparent",
                }}
              />
            ))}
          </View>

          {message ? <Notice tone="danger" message={message} /> : null}
          {!message && lastError ? <Notice tone="warning" message={lastError} /> : null}

          <NumericKeypad
            value={value}
            onChange={(next) => {
              const trimmed = next.slice(0, PIN_LENGTH);
              setValue(trimmed);
              if (trimmed.length === PIN_LENGTH) void submit(trimmed);
            }}
            maxDigits={PIN_LENGTH}
          />

          <TextLink
            label="Lupa PIN? Masuk dengan kata sandi"
            onPress={() => {
              void (async () => {
                await forgetDevice();
                router.replace("/masuk");
              })();
            }}
          />

          <Text style={[theme.type("caption.sm"), { color: theme.color.text.muted }]}>
            Perangkat terkunci otomatis saat tidak dipakai. Data penjualan yang belum tersinkron
            tetap tersimpan.
          </Text>
        </View>
      </Screen>
    </SafeAreaView>
  );
}
