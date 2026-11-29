import { z } from "zod";

import { AuthError } from "@workshop-pos/auth";

import { jsonError, jsonOk, requireApiContext } from "@/lib/auth/http";
import { getAuthRuntime } from "@/lib/auth/server";

import { getStockTransfer } from "../_lib/transfer-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(
  request: Request,
  routeContext: RouteContext,
): Promise<Response> {
  try {
    const context = await requireApiContext(request, "manage_stock");
    const { id } = await routeContext.params;
    if (!z.uuid().safeParse(id).success) {
      throw AuthError.notFound("Transfer tidak ditemukan.");
    }
    return jsonOk(await getStockTransfer(getAuthRuntime().db, context, id));
  } catch (error) {
    return jsonError(error);
  }
}
