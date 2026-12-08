"use client";

import { useRouter } from "next/navigation";
import { messages } from "@/lib/messages";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export function InventoryTabs({ active }: { active: "catalogue" | "stock" }) {
  const router = useRouter();
  const tabs = [
    {
      key: "catalogue" as const,
      label: messages.inventory.tabs.catalogue,
      href: "/inventory?view=katalog",
    },
    { key: "stock" as const, label: messages.inventory.tabs.stock, href: "/inventory?view=stok" },
  ];

  return (
    <Tabs
      value={active}
      onValueChange={(value) => {
        const target = tabs.find((tab) => tab.key === value);
        if (target) router.push(target.href);
      }}
      className="gap-0"
    >
      <TabsList aria-label={messages.inventory.tabs.label} className="w-full sm:w-fit">
        {tabs.map((tab) => (
          <TabsTrigger
            key={tab.key}
            value={tab.key}
            aria-current={active === tab.key ? "page" : undefined}
            className="flex-1 px-4 sm:flex-none"
          >
            {tab.label}
          </TabsTrigger>
        ))}
      </TabsList>
      {tabs.map((tab) => (
        <TabsContent key={tab.key} value={tab.key} forceMount className="sr-only" />
      ))}
    </Tabs>
  );
}
