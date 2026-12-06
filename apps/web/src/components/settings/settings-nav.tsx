"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { messages } from "@/lib/messages";
import { cn } from "@/lib/utils";

const tabs = [
  { href: "/settings/outlets", label: messages.settings.tabs.outlets },
  { href: "/settings/staff", label: messages.settings.tabs.staff },
  { href: "/settings/mechanics", label: messages.settings.tabs.mechanics },
];

export function SettingsNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label={messages.settings.tabs.label}
      className="flex gap-1 overflow-x-auto rounded-lg border bg-card p-1 shadow-sm"
    >
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={pathname.startsWith(tab.href) ? "page" : undefined}
          className={cn(
            "whitespace-nowrap rounded-md px-4 py-2 text-sm font-medium transition-colors",
            pathname.startsWith(tab.href)
              ? "bg-secondary text-secondary-foreground"
              : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
