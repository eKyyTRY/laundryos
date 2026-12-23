const JAKARTA_OFFSET = "+07:00";

export function parseJakartaDateTime(value: string): Date | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)) {
    const parsed = new Date(`${trimmed}:00${JAKARTA_OFFSET}`);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(trimmed)) {
    const parsed = new Date(`${trimmed}${JAKARTA_OFFSET}`);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function toJakartaDateInput(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "";

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);

  const map: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== "literal") map[part.type] = part.value;
  }

  return `${map.year}-${map.month}-${map.day}T${map.hour}:${map.minute}`;
}

export function jakartaDayRangeToUtc(
  startDate?: string,
  endDate?: string,
): { startIso?: string; endIso?: string } {
  const start = startDate
    ? new Date(`${startDate}T00:00:00${JAKARTA_OFFSET}`)
    : null;
  const endExclusive = endDate
    ? new Date(`${endDate}T00:00:00${JAKARTA_OFFSET}`)
    : null;

  if (endExclusive) {
    endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);
  }

  return {
    startIso:
      start && !Number.isNaN(start.getTime()) ? start.toISOString() : undefined,
    endIso:
      endExclusive && !Number.isNaN(endExclusive.getTime())
        ? endExclusive.toISOString()
        : undefined,
  };
}
