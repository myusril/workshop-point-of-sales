"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronsUpDown, LoaderCircle, LogOut, Moon, Sun } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { initials } from "@/lib/display";
import { messages } from "@/lib/messages";
import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { StatusAlert } from "@/components/status-alert";

const STORAGE_KEY = "workshop-pos-theme";

function applyTheme(dark: boolean): void {
  document.documentElement.classList.toggle("dark", dark);
}

function toggleTheme(): void {
  const next = !document.documentElement.classList.contains("dark");
  applyTheme(next);
  try {
    window.localStorage.setItem(STORAGE_KEY, next ? "dark" : "light");
  } catch {
    // Storage may be unavailable; the class toggle still applies for this session.
  }
}

export function UserMenu({
  user,
  roleLabel,
  className,
}: {
  user: { name: string; email: string };
  roleLabel: string;
  className?: string;
}) {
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
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          className={cn("h-auto w-full justify-start gap-2.5 px-2 py-2 text-left", className)}
          aria-label={messages.shell.userMenu}
        >
          <Avatar>
            <AvatarFallback className="bg-accent font-semibold text-accent-foreground">
              {initials(user.name)}
            </AvatarFallback>
          </Avatar>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{user.name}</span>
            <span className="block truncate text-xs text-muted-foreground">{user.email}</span>
          </span>
          <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" side="top" className="w-64">
        <DropdownMenuLabel className="space-y-0.5">
          <span className="block text-xs font-normal text-muted-foreground">
            {messages.shell.signedInAs}
          </span>
          <span className="block truncate">{user.name}</span>
          <span className="block text-xs font-normal text-muted-foreground">{roleLabel}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={toggleTheme}>
          <Moon className="size-4 dark:hidden" aria-hidden />
          <Sun className="hidden size-4 dark:block" aria-hidden />
          {messages.shell.themeToggle}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          disabled={pending}
          aria-busy={pending}
          onSelect={(event) => {
            event.preventDefault();
            void signOut();
          }}
        >
          {pending ? (
            <LoaderCircle className="size-4 animate-spin" aria-hidden />
          ) : (
            <LogOut className="size-4" aria-hidden />
          )}
          {pending ? messages.shell.logoutPending : messages.shell.logout}
        </DropdownMenuItem>
        {error ? (
          <div className="p-1">
            <StatusAlert tone="error" className="px-2 py-1.5 text-xs">
              {messages.shell.logoutError}
            </StatusAlert>
          </div>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
