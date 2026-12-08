"use client";

import { usePathname, useRouter } from "next/navigation";
import { messages } from "@/lib/messages";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const tabs = [
  { href: "/settings/outlets", label: messages.settings.tabs.outlets },
  { href: "/settings/staff", label: messages.settings.tabs.staff },
  { href: "/settings/mechanics", label: messages.settings.tabs.mechanics },
  { href: "/settings/services", label: messages.settings.tabs.services },
];

export function SettingsNav() {
  const pathname = usePathname();
  const router = useRouter();
  const active = tabs.find((tab) => pathname.startsWith(tab.href))?.href ?? "/settings/outlets";

  return (
    <Tabs value={active} onValueChange={(value) => router.push(value)} className="gap-0">
      <TabsList
        aria-label={messages.settings.tabs.label}
        className="w-full justify-start overflow-x-auto sm:w-fit"
      >
        {tabs.map((tab) => (
          <TabsTrigger
            key={tab.href}
            value={tab.href}
            aria-current={active === tab.href ? "page" : undefined}
            className="flex-none px-4"
          >
            {tab.label}
          </TabsTrigger>
        ))}
      </TabsList>
      {tabs.map((tab) => (
        <TabsContent key={tab.href} value={tab.href} forceMount className="sr-only" />
      ))}
    </Tabs>
  );
}
