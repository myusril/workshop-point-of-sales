import Link from "next/link";
import { messages } from "@/lib/messages";
import { cn } from "@/lib/utils";

export function InventoryTabs({ active }: { active: "catalogue" | "stock" }) {
  const tabs = [
    {
      key: "catalogue" as const,
      label: messages.inventory.tabs.catalogue,
      href: "/inventory?view=katalog",
    },
    { key: "stock" as const, label: messages.inventory.tabs.stock, href: "/inventory?view=stok" },
  ];

  return (
    <nav
      aria-label={messages.inventory.tabs.label}
      className="flex gap-1 rounded-lg border bg-card p-1 shadow-sm"
    >
      {tabs.map((tab) => (
        <Link
          key={tab.key}
          href={tab.href}
          aria-current={active === tab.key ? "page" : undefined}
          className={cn(
            "flex-1 rounded-md px-4 py-2 text-center text-sm font-medium transition-colors sm:flex-none",
            active === tab.key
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
