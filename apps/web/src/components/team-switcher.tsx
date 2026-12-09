"use client";

import { useTransition } from "react";
import { usePathname } from "next/navigation";
import { Building2, ChevronsUpDown, LoaderCircle } from "lucide-react";
import type { OutletSummary } from "@workshop/contracts";
import { selectOutlet } from "@/app/(backoffice)/actions";
import { useIsMobile } from "@/hooks/use-mobile";
import { messages } from "@/lib/messages";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";

type TeamSwitcherProps = {
  outlets: OutletSummary[];
  activeOutletId: string | null;
  isOwner: boolean;
  variant?: "sidebar" | "topbar";
  nextPath?: string;
};

const staticDestinations = [
  "/dashboard",
  "/customers",
  "/inventory",
  "/import",
  "/settings/outlets",
  "/settings/staff",
  "/settings/mechanics",
  "/settings/services",
];

function destinationFor(pathname: string, nextPath?: string): string {
  if (nextPath) return nextPath;
  if (pathname.startsWith("/pos")) return "/pos";
  if (pathname.startsWith("/customers/")) return "/customers";
  return staticDestinations.includes(pathname) ? pathname : "/dashboard";
}

export function TeamSwitcher({
  outlets,
  activeOutletId,
  isOwner,
  variant = "sidebar",
  nextPath,
}: TeamSwitcherProps) {
  const pathname = usePathname();
  const isMobile = useIsMobile();
  const [pending, startTransition] = useTransition();
  const activeOutlet = outlets.find((outlet) => outlet.id === activeOutletId) ?? outlets[0] ?? null;
  const roleLabel = isOwner ? messages.roles.owner : messages.roles.staff;

  if (!activeOutlet) {
    if (variant === "topbar") {
      return (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled
          title={messages.shell.noOutletHint}
        >
          <Building2 className="size-4" aria-hidden />
          <span className="truncate">{messages.shell.noOutlet}</span>
        </Button>
      );
    }
    return (
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton
            size="lg"
            disabled
            title={messages.shell.noOutletHint}
            className="data-[state=open]:bg-sidebar-accent"
          >
            <span className="grid aspect-square size-8 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
              <Building2 className="size-4" aria-hidden />
            </span>
            <span className="grid flex-1 text-left text-sm leading-tight">
              <span className="truncate font-medium">{messages.shell.noOutlet}</span>
              <span className="truncate text-xs text-muted-foreground">
                {messages.shell.noOutletHint}
              </span>
            </span>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    );
  }

  function select(outletId: string) {
    startTransition(async () => {
      const data = new FormData();
      data.set("outletId", outletId);
      data.set("next", destinationFor(pathname, nextPath));
      await selectOutlet(data);
    });
  }

  const menu = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {variant === "topbar" ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={`${activeOutlet.name} — ${messages.shell.switchOutlet}`}
            aria-busy={pending}
            className="max-w-56 data-[state=open]:bg-accent"
          >
            <Building2 className="size-4" aria-hidden />
            <span className="truncate">{activeOutlet.name}</span>
            {pending ? (
              <LoaderCircle className="size-4 animate-spin" aria-hidden />
            ) : (
              <ChevronsUpDown className="size-4" aria-hidden />
            )}
          </Button>
        ) : (
          <SidebarMenuButton
            size="lg"
            aria-label={`${activeOutlet.name} ${activeOutlet.code} ${roleLabel} — ${messages.shell.switchOutlet}`}
            aria-busy={pending}
            className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
          >
            <span className="grid aspect-square size-8 shrink-0 place-items-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
              <Building2 className="size-4" aria-hidden />
            </span>
            <span className="grid flex-1 text-left text-sm leading-tight">
              <span className="truncate font-medium">{activeOutlet.name}</span>
              <span className="truncate text-xs text-muted-foreground">
                <span className="tabular-nums">{activeOutlet.code}</span> · {roleLabel}
              </span>
            </span>
            {pending ? (
              <LoaderCircle className="ml-auto size-4 animate-spin" aria-hidden />
            ) : (
              <ChevronsUpDown className="ml-auto size-4" aria-hidden />
            )}
          </SidebarMenuButton>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side={isMobile ? "bottom" : "right"}
        align="start"
        sideOffset={4}
        className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg"
      >
        <DropdownMenuLabel className="text-xs text-muted-foreground">
          {messages.shell.outletMenuLabel}
        </DropdownMenuLabel>
        {outlets.map((outlet) => (
          <DropdownMenuCheckboxItem
            key={outlet.id}
            checked={outlet.id === activeOutlet.id}
            disabled={pending}
            onSelect={() => select(outlet.id)}
            aria-label={outlet.name}
            className="gap-2 py-2"
          >
            <Building2 className="size-4 text-muted-foreground" aria-hidden />
            <span className="min-w-0 flex-1 truncate">{outlet.name}</span>
            <span className="text-xs text-muted-foreground tabular-nums">{outlet.code}</span>
          </DropdownMenuCheckboxItem>
        ))}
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
