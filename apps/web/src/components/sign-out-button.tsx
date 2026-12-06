"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, LogOut } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { messages } from "@/lib/messages";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function SignOutButton({ className }: { className?: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);

  async function signOut() {
    setPending(true);
    setError(false);
    try {
      const result = await authClient.signOut();
      if (result.error) {
        setError(true);
        return;
      }
      router.replace("/login");
      router.refresh();
    } catch {
      setError(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <Button
        type="button"
        variant="ghost"
        size="default"
        className="justify-start px-2 text-muted-foreground hover:text-foreground"
        onClick={signOut}
        disabled={pending}
        aria-busy={pending}
      >
        {pending ? (
          <LoaderCircle className="size-4 animate-spin" aria-hidden />
        ) : (
          <LogOut className="size-4" aria-hidden />
        )}
        {pending ? messages.shell.logoutPending : messages.shell.logout}
      </Button>
      {error ? (
        <p role="alert" className="px-2 text-xs text-destructive-text">
          {messages.shell.logoutError}
        </p>
      ) : null}
    </div>
  );
}
