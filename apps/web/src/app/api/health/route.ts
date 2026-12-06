import { NextResponse } from "next/server";
import { checkDatabase } from "@/server/db";

export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse> {
  try {
    await checkDatabase();
    return NextResponse.json({ data: { status: "ok", database: "ok" } });
  } catch {
    return NextResponse.json(
      {
        error: {
          code: "DATABASE_UNAVAILABLE",
          message: "The database is unavailable",
        },
      },
      { status: 503 },
    );
  }
}
