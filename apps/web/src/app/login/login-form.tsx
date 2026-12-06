"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CircleAlert, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { isRateLimitError } from "@/lib/auth-error";
import { messages } from "@/lib/messages";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type ErrorKind = "missing" | "invalid" | "rate-limited" | null;

export function LoginForm() {
  const router = useRouter();
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<ErrorKind>(null);
  const [pending, setPending] = useState(false);

  const emailInvalid = error === "invalid" || (error === "missing" && !email.trim());
  const passwordInvalid = error === "invalid" || (error === "missing" && !password);

  function clearError() {
    if (error) setError(null);
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!email.trim() || !password) {
      setError("missing");
      if (!email.trim()) {
        emailRef.current?.focus();
      } else {
        passwordRef.current?.focus();
      }
      return;
    }

    setPending(true);
    try {
      const result = await authClient.signIn.email({
        email: email.trim().toLowerCase(),
        password,
        rememberMe: true,
      });
      if (result.error) {
        setError(isRateLimitError(result.error) ? "rate-limited" : "invalid");
        return;
      }
      router.replace("/dashboard");
      router.refresh();
    } catch (error) {
      setError(isRateLimitError(error) ? "rate-limited" : "invalid");
    } finally {
      setPending(false);
    }
  }

  const errorMessage =
    error === "missing"
      ? messages.login.missing
      : error === "invalid"
        ? messages.login.invalid
        : error === "rate-limited"
          ? messages.login.rateLimited
          : null;

  return (
    <form className="space-y-5" method="post" onSubmit={onSubmit} noValidate aria-busy={pending}>
      <div className="space-y-2">
        <Label htmlFor="email">{messages.login.email}</Label>
        <Input
          ref={emailRef}
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            clearError();
          }}
          aria-invalid={emailInvalid || undefined}
          aria-describedby={errorMessage ? "login-error" : undefined}
          disabled={pending}
          required
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="password">{messages.login.password}</Label>
        <div className="relative">
          <Input
            ref={passwordRef}
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            className="pr-11"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              clearError();
            }}
            aria-invalid={passwordInvalid || undefined}
            aria-describedby={errorMessage ? "login-error" : undefined}
            disabled={pending}
            required
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="absolute right-0.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            onClick={() => setShowPassword((visible) => !visible)}
            aria-label={showPassword ? messages.login.hidePassword : messages.login.showPassword}
            aria-pressed={showPassword}
            disabled={pending}
          >
            {showPassword ? (
              <EyeOff className="size-4" aria-hidden />
            ) : (
              <Eye className="size-4" aria-hidden />
            )}
          </Button>
        </div>
      </div>

      {errorMessage ? (
        <p
          id="login-error"
          role="alert"
          className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive-text"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          {errorMessage}
        </p>
      ) : null}

      <Button type="submit" size="lg" className="w-full" disabled={pending} aria-busy={pending}>
        {pending ? (
          <>
            <LoaderCircle className="size-4 animate-spin" aria-hidden />
            {messages.login.submitting}
          </>
        ) : (
          messages.login.submit
        )}
      </Button>
    </form>
  );
}
