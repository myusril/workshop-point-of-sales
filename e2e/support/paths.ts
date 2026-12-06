import path from "node:path";
import type { E2eRole } from "./fixtures";

export function authFile(role: E2eRole): string {
  return path.join(process.cwd(), "test-results", ".auth", `${role}.json`);
}
