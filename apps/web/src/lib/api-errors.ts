import { messages } from "./messages";

const codeMessages = messages.errors.codes as Record<string, string>;
const fieldMessages = messages.errors.fields as Record<string, string>;

export function apiErrorMessage(code: string, fallback?: string): string {
  return codeMessages[code] ?? fallback ?? messages.errors.generic;
}

export function fieldErrorMessage(path: string, fallback: string): string {
  const base = path.split(".")[0] ?? path;
  return fieldMessages[base] ?? fallback;
}
