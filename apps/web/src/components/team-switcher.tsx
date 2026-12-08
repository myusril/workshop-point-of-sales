"use client";

import { useTransition } from "react";
import { usePathname } from "next/navigation";
import { Building2, ChevronsUpDown, LoaderCircle } from "lucide-react";
import type { OutletSummary } from "@workshop/contracts";
import { selectOutlet } from "@/app/(backoffice)/actions";
import { messages } from "@/lib/messages";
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

function destinationFor(pathname: string): string {
  if (pathname.startsWith("/customers/")) return "/customers";
  return staticDestinations.includes(pathname) ? pathname : "/dashboard";
}

export function TeamSwitcher({ outlets, activeOutletId, isOwner }: TeamSwitcherProps) {
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const activeOutlet = outlets.find((outlet) => outlet.id === activeOutletId) ?? outlets[0] ?? null;
  const roleLabel = isOwner ? messages.roles.owner : messages.roles.staff;

  if (!activeOutlet) {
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
      data.set("next", destinationFor(pathname));
      await selectOutlet(data);
    });
  }

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size="lg"
              aria-label={messages.shell.switchOutlet}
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
          </DropdownMenuTrigger>
          <DropdownMenuContent
            side="bottom"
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
                className="gap-2 p-2"
              >
                <span className="grid size-6 shrink-0 place-items-center rounded-md border bg-background text-[10px] font-semibold tabular-nums">
                  {outlet.code}
                </span>
                <span className="min-w-0 flex-1 truncate">{outlet.name}</span>
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
