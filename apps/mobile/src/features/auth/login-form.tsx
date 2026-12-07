import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { LoginInput } from "@workshop/contracts";
import { CircleAlert } from "lucide-react-native";
import { Alert, AlertIcon, AlertText } from "@/components/ui/alert";
import { Button, ButtonSpinner, ButtonText } from "@/components/ui/button";
import { Input, InputField } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { VStack } from "@/components/ui/vstack";
import {
  loginErrorMessage,
  loginFormSchema,
  type LoginFormValues,
} from "@/features/auth/login-validation";

type LoginFormProps = {
  onSubmit: (input: LoginInput) => Promise<void>;
};

const inputShellClass =
  "h-12 rounded-lg border border-border bg-card px-3 data-[focus=true]:border-ring";

export function LoginForm({ onSubmit }: LoginFormProps) {
  const [formError, setFormError] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: { email: "", password: "" },
    mode: "onSubmit",
  });

  const submit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      await onSubmit({ email: values.email, password: values.password });
    } catch (error) {
      setFormError(loginErrorMessage(error));
    }
  });

  return (
    <VStack space="lg">
      <VStack space="xs">
        <Text nativeID="login-email-label" className="text-sm font-medium text-foreground">
          Email
        </Text>
        <Controller
          control={control}
          name="email"
          render={({ field: { onBlur, onChange, value }, fieldState }) => (
            <VStack space="xs">
              <Input isInvalid={Boolean(fieldState.error)} className={inputShellClass}>
                <InputField
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  accessibilityLabel="Email"
                  aria-label="Email"
                  accessibilityLabelledBy="login-email-label"
                  placeholder="nama@example.com"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="email"
                  textContentType="emailAddress"
                  keyboardType="email-address"
                  inputMode="email"
                  returnKeyType="next"
                  editable={!isSubmitting}
                  className="text-base text-foreground placeholder:text-muted-foreground"
                />
              </Input>
              {fieldState.error ? (
                <Text
                  accessibilityRole="alert"
                  accessibilityLiveRegion="polite"
                  className="text-sm text-destructive"
                >
                  {fieldState.error.message}
                </Text>
              ) : null}
            </VStack>
          )}
        />
      </VStack>

      <VStack space="xs">
        <Text nativeID="login-password-label" className="text-sm font-medium text-foreground">
          Kata sandi
        </Text>
        <Controller
          control={control}
          name="password"
          render={({ field: { onBlur, onChange, value }, fieldState }) => (
            <VStack space="xs">
              <Input isInvalid={Boolean(fieldState.error)} className={inputShellClass}>
                <InputField
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  onSubmitEditing={() => void submit()}
                  accessibilityLabel="Kata sandi"
                  aria-label="Kata sandi"
                  accessibilityLabelledBy="login-password-label"
                  placeholder="Masukkan kata sandi"
                  secureTextEntry
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="current-password"
                  textContentType="password"
                  returnKeyType="go"
                  editable={!isSubmitting}
                  className="text-base text-foreground placeholder:text-muted-foreground"
                />
              </Input>
              {fieldState.error ? (
                <Text
                  accessibilityRole="alert"
                  accessibilityLiveRegion="polite"
                  className="text-sm text-destructive"
                >
                  {fieldState.error.message}
                </Text>
              ) : null}
            </VStack>
          )}
        />
      </VStack>

      {formError ? (
        <Alert variant="destructive" accessibilityRole="alert" accessibilityLiveRegion="assertive">
          <AlertIcon as={CircleAlert} />
          <AlertText>{formError}</AlertText>
        </Alert>
      ) : null}

      <Button
        onPress={() => void submit()}
        isDisabled={isSubmitting}
        accessibilityLabel="Masuk"
        aria-label="Masuk"
        className="h-12 w-full rounded-lg"
      >
        {isSubmitting ? <ButtonSpinner /> : null}
        <ButtonText>{isSubmitting ? "Memproses…" : "Masuk"}</ButtonText>
      </Button>
    </VStack>
  );
}
