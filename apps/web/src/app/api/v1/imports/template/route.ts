import { apiFailure, requireActor, xlsxResponse } from "@/server/http";
import { generateTemplate } from "@/server/services/import-excel";
import { assertTemplateAllowed } from "@/server/services/imports";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const actor = await requireActor(request);
    assertTemplateAllowed(actor);
    return xlsxResponse(await generateTemplate(), "template-impor-workshop-pos.xlsx");
  } catch (error) {
    return apiFailure(error);
  }
}
