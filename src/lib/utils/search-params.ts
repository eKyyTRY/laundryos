export type RawSearchParams = Record<string, string | string[] | undefined>;

export function firstParam(
  value: string | string[] | undefined,
): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

export function toSearchRecord(
  raw: RawSearchParams,
): Record<string, string | undefined> {
  const record: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(raw)) {
    const first = firstParam(value);
    if (first !== undefined && first !== "") {
      record[key] = first;
    }
  }
  return record;
}
