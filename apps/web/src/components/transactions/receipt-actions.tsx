"use client";

import { Printer } from "lucide-react";
import { messages } from "@/lib/messages";
import { Button } from "@/components/ui/button";

export function PrintReceiptButton() {
  return (
    <Button type="button" onClick={() => window.print()}>
      <Printer className="size-4" aria-hidden />
      {messages.transactions.receipt.print}
    </Button>
  );
}
