/**
 * Identity normalizers shared by manual entry and Excel import. Every helper
 * returns `null` for input that cannot produce a stable identity; callers turn
 * that into a validation error. Valid output is idempotent.
 */

const PHONE_SEPARATORS: Record<string, true> = {
  " ": true,
  "\t": true,
  "-": true,
  "(": true,
  ")": true,
  ".": true,
};

export function normalizePhone(input: string): string | null {
  const trimmed = input.trim();
  if (trimmed.length === 0) return null;

  let digits = "";
  let plusUsed = false;
  for (const character of trimmed) {
    if (PHONE_SEPARATORS[character] === true) continue;
    if (character >= "0" && character <= "9") {
      digits += character;
      continue;
    }
    if (character === "+" && digits.length === 0 && !plusUsed) {
      plusUsed = true;
      continue;
    }
    return null;
  }

  if (digits.length === 0) return null;
  if (digits.startsWith("62")) digits = `0${digits.slice(2)}`;
  else if (digits.startsWith("8")) digits = `0${digits}`;

  if (!/^\d{7,15}$/.test(digits)) return null;
  return digits;
}

export function normalizePlate(input: string): string | null {
  const normalized = input.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (normalized.length < 3 || normalized.length > 12) return null;
  return normalized;
}

export function normalizeSku(input: string): string | null {
  const normalized = input.trim().toUpperCase();
  if (normalized.length < 1 || normalized.length > 64) return null;
  return normalized;
}
