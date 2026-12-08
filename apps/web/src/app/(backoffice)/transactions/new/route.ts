import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export function GET() {
  return new NextResponse(null, { status: 307, headers: { location: "/pos" } });
}
