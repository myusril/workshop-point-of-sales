import type { ReactNode } from "react";
import { ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CircleAlert } from "lucide-react-native";
import { Alert, AlertIcon, AlertText } from "@/components/ui/alert";
import { Badge, BadgeText } from "@/components/ui/badge";
import { Box } from "@/components/ui/box";
import { Button, ButtonText } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Divider } from "@/components/ui/divider";
import { Spinner } from "@/components/ui/spinner";
import { Text } from "@/components/ui/text";
import { VStack } from "@/components/ui/vstack";
import { Illustration, type IllustrationName } from "./illustration";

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
        <Box className="bg-background">
          <Divider />
          <Box className="px-4 py-3">{footer}</Box>
        </Box>
      ) : null}
    </SafeAreaView>
  );
}

export function LoadingState({ label = "Memuat…" }: { label?: string }) {
  return (
    <VStack className="items-center justify-center gap-3 py-16">
      <Spinner />
      <Text className="text-sm text-muted-foreground">{label}</Text>
    </VStack>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <VStack space="sm">
      <Alert variant="destructive" accessibilityRole="alert">
        <AlertIcon as={CircleAlert} />
        <AlertText>{message}</AlertText>
      </Alert>
      {onRetry ? (
        <Button variant="outline" className="h-11" onPress={onRetry}>
          <ButtonText>Coba lagi</ButtonText>
        </Button>
      ) : null}
    </VStack>
  );
}

export function EmptyState({
  message,
  illustration = "empty-no-data",
}: {
  message: string;
  illustration?: IllustrationName;
}) {
  return (
    <Card className="items-center gap-3 rounded-2xl border-dashed p-5 shadow-none">
      <Illustration name={illustration} width={128} height={96} />
      <Text className="text-center text-sm text-muted-foreground">{message}</Text>
    </Card>
  );
}

const BADGE_VARIANT = {
  neutral: "secondary",
  success: "default",
  danger: "destructive",
  warning: "outline",
} as const;

export function StatusBadge({
  label,
  tone = "neutral",
}: {
  label: string;
  tone?: "neutral" | "success" | "danger" | "warning";
}) {
  return (
    <Badge variant={BADGE_VARIANT[tone]}>
      <BadgeText>{label}</BadgeText>
    </Badge>
  );
}
