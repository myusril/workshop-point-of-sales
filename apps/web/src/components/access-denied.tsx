import Link from "next/link";
import { messages } from "@/lib/messages";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Illustration } from "@/components/illustration";

export function AccessDenied({ headingLevel = 1 }: { headingLevel?: 1 | 2 }) {
  const Heading = headingLevel === 2 ? "h2" : "h1";

  return (
    <Card className="mx-auto max-w-lg">
      <CardContent className="flex flex-col items-center px-6 py-12 text-center">
        <Illustration name="access-denied" decorative className="h-32 w-auto max-w-full sm:h-40" />
        <Heading className="mt-4 text-lg font-semibold tracking-tight">
          {messages.access.title}
        </Heading>
        <p className="mt-1 text-sm text-muted-foreground">{messages.access.description}</p>
        <p className="mt-3 text-xs text-muted-foreground">{messages.access.hint}</p>
        <Button asChild className="mt-6">
          <Link href="/dashboard">{messages.access.backToDashboard}</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
