import Link from "next/link";
import { AlertTriangle, ArrowRight, Package, Truck } from "lucide-react";
import { formatMoney, formatNumber } from "@/lib/format";
import { messages } from "@/lib/messages";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";

export type AttentionItem = {
  key: "stock" | "payables";
  label: string;
  detail: string;
  href: string;
  icon: "stock" | "payables";
};

export function AttentionRail({
  items,
  hrefNote,
  className,
}: {
  items: AttentionItem[];
  hrefNote?: string;
  className?: string;
}) {
  return (
    <Card
      data-slot="dashboard-attention"
      className={cn(
        "min-w-0 gap-0 self-start border bg-paper py-0 text-paper-foreground shadow-none",
        className,
      )}
    >
      <div className="flex flex-col gap-0 px-5 py-4">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-semibold tracking-tight">
            {messages.dashboard.attention.title}
          </h2>
        </div>

        {items.length === 0 ? (
          <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
            <AlertTriangle className="size-4 shrink-0" aria-hidden />
            {messages.dashboard.attention.empty}
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-border/70">
            {items.map((item) => {
              const Icon = item.icon === "stock" ? Package : Truck;
              return (
                <li key={item.key}>
                  <Link
                    href={item.href}
                    className="group flex items-start justify-between gap-3 py-3 transition-colors hover:text-primary focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    <span className="flex min-w-0 items-start gap-2.5">
                      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                      <span className="min-w-0">
                        <span className="block text-sm font-medium">{item.label}</span>
                        <span className="mt-0.5 block text-xs text-muted-foreground tabular-nums">
                          {item.detail}
                        </span>
                      </span>
                    </span>
                    <ArrowRight
                      className="mt-1 size-3.5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                      aria-hidden
                    />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}

        {hrefNote ? <p className="mt-3 text-xs text-muted-foreground">{hrefNote}</p> : null}
      </div>
    </Card>
  );
}

export function stockAttentionItem(count: number): AttentionItem {
  return {
    key: "stock",
    label: messages.dashboard.attention.lowStock.replace("{count}", formatNumber(count)),
    detail: messages.dashboard.attention.openStock,
    href: "/inventory?view=stok&lowStock=true",
    icon: "stock",
  };
}

export function payablesAttentionItem(count: number, outstanding: string): AttentionItem {
  return {
    key: "payables",
    label: messages.dashboard.attention.payables.replace("{count}", formatNumber(count)),
    detail: messages.dashboard.attention.payablesAmount.replace(
      "{amount}",
      formatMoney(outstanding),
    ),
    href: "/purchasing/aging",
    icon: "payables",
  };
}
