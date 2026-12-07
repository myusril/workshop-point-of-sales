import Link from "next/link";
import { History } from "lucide-react";
import { messages } from "@/lib/messages";
import { Button } from "@/components/ui/button";

export function VehicleHistoryLink({ vehicleId, plate }: { vehicleId: string; plate: string }) {
  return (
    <Button asChild variant="outline" size="sm">
      <Link
        href={`/transactions?vehicleId=${encodeURIComponent(vehicleId)}`}
        aria-label={messages.transactions.history.label.replace("{plate}", plate)}
      >
        <History className="size-4" aria-hidden />
        {messages.transactions.history.link}
      </Link>
    </Button>
  );
}
