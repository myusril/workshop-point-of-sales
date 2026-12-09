"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronsUpDown, LoaderCircle, LogOut, Moon, Sun } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { initials } from "@/lib/display";
import { messages } from "@/lib/messages";
import { useIsMobile } from "@/hooks/use-mobile";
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
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";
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

export function NavUser({
  user,
  roleLabel,
  variant = "sidebar",
}: {
  user: { name: string; email: string };
  roleLabel: string;
  variant?: "sidebar" | "topbar";
}) {
  const router = useRouter();
  const isMobile = useIsMobile();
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

  const menu = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {variant === "topbar" ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`${initials(user.name)} — ${messages.shell.userMenu}`}
            className="data-[state=open]:bg-accent"
          >
            <Avatar className="size-8 rounded-full">
              <AvatarFallback className="rounded-full bg-accent font-semibold text-accent-foreground">
                {initials(user.name)}
              </AvatarFallback>
            </Avatar>
          </Button>
        ) : (
          <SidebarMenuButton
            size="lg"
            aria-label={`${user.name} ${user.email} — ${messages.shell.userMenu}`}
            className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
          >
            <Avatar className="h-8 w-8 rounded-lg">
              <AvatarFallback className="rounded-lg bg-accent font-semibold text-accent-foreground">
                {initials(user.name)}
              </AvatarFallback>
            </Avatar>
            <span className="grid flex-1 text-left text-sm leading-tight">
              <span className="truncate font-medium">{user.name}</span>
              <span className="truncate text-xs text-muted-foreground">{user.email}</span>
            </span>
            <ChevronsUpDown className="ml-auto size-4" aria-hidden />
          </SidebarMenuButton>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side={isMobile ? "bottom" : "right"}
        align="end"
        sideOffset={4}
        className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg"
      >
        <DropdownMenuLabel className="p-0 font-normal">
          <span className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
            <Avatar className="h-8 w-8 rounded-lg">
              <AvatarFallback className="rounded-lg bg-accent font-semibold text-accent-foreground">
                {initials(user.name)}
              </AvatarFallback>
            </Avatar>
            <span className="grid flex-1 text-left text-sm leading-tight">
              <span className="text-xs font-normal text-muted-foreground">
                {messages.shell.signedInAs}
              </span>
              <span className="truncate font-medium">{user.name}</span>
              <span className="truncate text-xs font-normal text-muted-foreground">
                {roleLabel}
              </span>
            </span>
          </span>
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

  if (variant === "topbar") return menu;

  return (
    <SidebarMenu>
      <SidebarMenuItem>{menu}</SidebarMenuItem>
    </SidebarMenu>
  );
}
