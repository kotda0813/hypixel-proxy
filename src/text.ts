export function stripFormatting(text: string): string {
  return text.replace(/§[0-9a-fk-or]/gi, "");
}

export function chatComponentToPlain(value: unknown): string {
  if (typeof value === "string") {
    try {
      return chatComponentToPlain(JSON.parse(value));
    } catch {
      return stripFormatting(value);
    }
  }
  if (Array.isArray(value)) return value.map(chatComponentToPlain).join("");
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const own = typeof record.text === "string" ? record.text : "";
    const extra = Array.isArray(record.extra) ? chatComponentToPlain(record.extra) : "";
    return stripFormatting(own + extra);
  }
  return "";
}
