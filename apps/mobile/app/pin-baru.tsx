import { useRouter } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useAuth } from "@/src/providers/AuthProvider";
import { PIN_LENGTH } from "@/src/auth/pin";
import { Notice } from "@/src/components/forms";
import { Button } from "@/src/components/ui";
import { ActionBar, FrameHeader, NumericKeypad, Screen } from "@/src/ui";
import { useTheme } from "@/src/theme/ThemeProvider";

type Step = "enter" | "confirm";

/**
 * Device PIN enrollment (DESIGN §7.7): enter six digits, repeat them, then the
 * session is unlocked locally. The PIN never leaves the device in clear text
 * and does not replace the account password.
 */
export default function PinBaruScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { session, setPin } = useAuth();
  const [step, setStep] = useState<Step>("enter");
  const [first, setFirst] = useState("");
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const digits = value.padEnd(PIN_LENGTH, " ").slice(0, PIN_LENGTH);

  async function next() {
    setError(null);
    if (value.length !== PIN_LENGTH) {
      setError(`PIN harus ${PIN_LENGTH} angka.`);
      return;
    }
    if (step === "enter") {
      setFirst(value);
      setValue("");
      setStep("confirm");
      return;
    }
    if (value !== first) {
      setError("PIN tidak sama. Ulangi dari awal.");
      setFirst("");
      setValue("");
      setStep("enter");
      return;
    }
    setSaving(true);
    try {
      await setPin(value);
      router.replace("/");
    } catch {
      setError("PIN tidak dapat disimpan. Coba lagi.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <SafeAreaView
      edges={["top"]}
      style={{ flex: 1, backgroundColor: theme.color.surface.canvas }}
    >
      <FrameHeader
        title="Buat PIN perangkat"
        subtitle={`${session?.user.name ?? "Pengguna"} · ${
          step === "enter" ? "Masukkan 6 angka." : "Ulangi PIN yang sama."
        }`}
      />
      <Screen scroll edges={[]} style={{ paddingBottom: theme.spacing[24] }}>
        <View
          style={{
            width: "100%",
            maxWidth: 480,
            alignSelf: "center",
            gap: theme.spacing[16],
          }}
        >
          <Text style={[theme.type("caption.sm"), { color: theme.color.text.muted }]}>
            PIN ini hanya membuka sesi di perangkat ini dan tidak menggantikan kata sandi akun.
          </Text>

          <View
            accessibilityLabel={`${value.length} dari ${PIN_LENGTH} angka terisi`}
            style={{
              flexDirection: "row",
              justifyContent: "center",
              gap: theme.spacing[12],
              paddingVertical: theme.spacing[16],
            }}
          >
            {digits.split("").map((digit, index) => (
              <View
                key={index}
                style={{
                  width: theme.spacing[20],
                  height: theme.spacing[20],
                  borderRadius: theme.radius.full,
                  borderWidth: theme.border.width.focus,
                  borderColor: digit.trim()
                    ? theme.color.accent.default
                    : theme.color.border.default,
                  backgroundColor: digit.trim() ? theme.color.accent.default : "transparent",
                }}
              />
            ))}
          </View>

          {error ? <Notice tone="danger" message={error} /> : null}

          <NumericKeypad
            value={value}
            onChange={(nextValue) => setValue(nextValue.slice(0, PIN_LENGTH))}
            maxDigits={PIN_LENGTH}
            onLimit={() => setError(`PIN maksimal ${PIN_LENGTH} angka.`)}
          />
        </View>
      </Screen>
      <ActionBar note={value.length === PIN_LENGTH ? null : `PIN ${PIN_LENGTH} angka diperlukan.`}>
        <Button
          label={step === "enter" ? "Lanjut" : "Simpan PIN"}
          onPress={() => void next()}
          disabled={value.length !== PIN_LENGTH}
          loading={saving}
        />
      </ActionBar>
    </SafeAreaView>
  );
}
