import { KeyboardAvoidingView, Platform, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Info } from "lucide-react-native";
import { Alert, AlertIcon, AlertText } from "@/components/ui/alert";
import { Illustration } from "@/components/app/illustration";
import { LoginForm } from "@/features/auth/login-form";
import { useAuth } from "@/features/auth/session";
import { Box } from "@/components/ui/box";
import { Card } from "@/components/ui/card";
import { Text } from "@/components/ui/text";
import { VStack } from "@/components/ui/vstack";

export function LoginScreen() {
  const { signIn, message } = useAuth();

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top", "bottom"]}>
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          className="flex-1"
          contentContainerClassName="grow justify-center px-5 py-10"
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          <VStack space="2xl" className="mx-auto w-full max-w-md">
            <Illustration name="login-workshop" width={180} height={140} />
            <VStack space="sm">
              <Box className="h-12 w-12 items-center justify-center rounded-xl bg-primary">
                <Text className="text-2xl font-bold text-primary-foreground">W</Text>
              </Box>
              <Text className="text-3xl font-bold text-foreground">Workshop POS</Text>
              <Text className="text-base text-muted-foreground">
                Masuk untuk memulai operasional outlet.
              </Text>
            </VStack>

            <Card className="gap-0 rounded-2xl p-5">
              {message ? (
                <Alert className="mb-4" accessibilityRole="alert">
                  <AlertIcon as={Info} />
                  <AlertText>{message}</AlertText>
                </Alert>
              ) : null}
              <LoginForm onSubmit={signIn} />
            </Card>

            <Text className="text-center text-sm text-muted-foreground">
              Butuh bantuan akses? Hubungi Admin outlet Anda.
            </Text>
          </VStack>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
