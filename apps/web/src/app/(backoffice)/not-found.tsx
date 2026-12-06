import Link from "next/link";
import { FileQuestion } from "lucide-react";
import { messages } from "@/lib/messages";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function BackofficeNotFound() {
  return (
    <Card className="mx-auto max-w-lg">
      <CardContent className="flex flex-col items-center px-6 py-12 text-center">
        <span
          className="grid size-12 place-items-center rounded-full bg-accent text-accent-foreground"
          aria-hidden
        >
          <FileQuestion className="size-5" />
        </span>
        <h1 className="mt-4 text-lg font-semibold tracking-tight">{messages.notFound.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{messages.notFound.description}</p>
        <Button asChild className="mt-6">
          <Link href="/dashboard">{messages.access.backToDashboard}</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
