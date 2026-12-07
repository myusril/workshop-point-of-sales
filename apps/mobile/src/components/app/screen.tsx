import type { ReactNode } from "react";
import { ActivityIndicator, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Box } from "@/components/ui/box";
import { Button, ButtonText } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { VStack } from "@/components/ui/vstack";

export function Screen({
  children,
  scroll = true,
  footer,
}: {
  children: ReactNode;
  scroll?: boolean;
  footer?: ReactNode;
}) {
  if (!scroll) {
    return (
      <SafeAreaView className="flex-1 bg-background" edges={["top", "bottom"]}>
        {children}
      </SafeAreaView>
    );
  }
  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top", "bottom"]}>
      <ScrollView
        className="flex-1"
        contentContainerClassName="grow gap-4 px-4 py-4"
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
      {footer ? (
        <Box className="border-t border-border bg-background px-4 py-3">{footer}</Box>
      ) : null}
    </SafeAreaView>
  );
}

export function LoadingState({ label = "Memuat…" }: { label?: string }) {
  return (
    <VStack className="items-center justify-center gap-3 py-16">
      <ActivityIndicator />
      <Text className="text-sm text-muted-foreground">{label}</Text>
    </VStack>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Box className="gap-3 rounded-2xl border border-border bg-card p-5">
      <Text className="text-base text-card-foreground">{message}</Text>
      {onRetry ? (
        <Button variant="outline" className="h-11" onPress={onRetry}>
          <ButtonText>Coba lagi</ButtonText>
        </Button>
      ) : null}
    </Box>
  );
}

export function EmptyState({ message }: { message: string }) {
  return (
    <Box className="rounded-2xl border border-dashed border-border bg-card p-5">
      <Text className="text-sm text-muted-foreground">{message}</Text>
    </Box>
  );
}

export function Badge({
  label,
  tone = "neutral",
}: {
  label: string;
  tone?: "neutral" | "success" | "danger" | "warning";
}) {
  const toneClass =
    tone === "success"
      ? "bg-emerald-100 dark:bg-emerald-950"
      : tone === "danger"
        ? "bg-red-100 dark:bg-red-950"
        : tone === "warning"
          ? "bg-amber-100 dark:bg-amber-950"
          : "bg-muted";
  return (
    <Box className={`rounded-full px-2 py-1 ${toneClass}`}>
      <Text className="text-xs font-semibold text-foreground">{label}</Text>
    </Box>
  );
}
