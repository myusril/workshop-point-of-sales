import Link from "next/link";
import { ShieldX } from "lucide-react";
import { messages } from "@/lib/messages";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export function AccessDenied() {
  return (
    <Card className="mx-auto max-w-lg">
      <CardContent className="flex flex-col items-center px-6 py-12 text-center">
        <span
          className="grid size-12 place-items-center rounded-full bg-destructive/10 text-destructive-text"
          aria-hidden
        >
          <ShieldX className="size-5" />
        </span>
        <h1 className="mt-4 text-lg font-semibold tracking-tight">{messages.access.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{messages.access.description}</p>
        <p className="mt-3 text-xs text-muted-foreground">{messages.access.hint}</p>
        <Button asChild className="mt-6">
          <Link href="/dashboard">{messages.access.backToDashboard}</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
