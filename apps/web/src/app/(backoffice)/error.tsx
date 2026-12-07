"use client";

import Link from "next/link";
import { RefreshCw, TriangleAlert } from "lucide-react";
import { messages } from "@/lib/messages";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export default function BackofficeError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="grid min-h-[60svh] place-items-center">
      <Card className="w-full max-w-md p-6 text-center gap-0">
        <span
          className="mx-auto grid size-12 place-items-center rounded-full bg-destructive/10 text-destructive-text"
          aria-hidden
        >
          <TriangleAlert className="size-5" />
        </span>
        <h1 className="mt-4 text-lg font-semibold tracking-tight">
          {messages.errors.dashboardTitle}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{messages.errors.dashboardDescription}</p>
        {error.digest ? (
          <p className="mt-3 text-xs text-muted-foreground">
            {messages.errors.reference}{" "}
            <span className="font-mono tabular-nums">{error.digest}</span>
          </p>
        ) : null}
        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Button type="button" onClick={reset}>
            <RefreshCw className="size-4" aria-hidden />
            {messages.common.retry}
          </Button>
          <Button asChild variant="outline">
            <Link href="/dashboard">{messages.access.backToDashboard}</Link>
          </Button>
        </div>
      </Card>
    </div>
  );
}
