export function textValue(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

export function optionalText(formData: FormData, name: string): string | undefined {
  const value = textValue(formData, name);
  return value === "" ? undefined : value;
}

export function nullableText(formData: FormData, name: string): string | null {
  const value = textValue(formData, name);
  return value === "" ? null : value;
}

export function checkboxValue(formData: FormData, name: string): boolean {
  const value = formData.get(name);
  return value === "on" || value === "true" || value === "1";
}

export function intOrNull(formData: FormData, name: string): number | null {
  const value = textValue(formData, name);
  if (value === "") return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) ? parsed : Number.NaN;
}

export function intValue(formData: FormData, name: string): number | undefined {
  const value = textValue(formData, name);
  if (value === "") return undefined;
  const parsed = Number(value);
  return Number.isInteger(parsed) ? parsed : Number.NaN;
}
