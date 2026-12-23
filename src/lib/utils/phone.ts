export function normalizePhoneDigits(value: string): string {
  return value.replace(/[^0-9]/g, "");
}

export function phoneSearchCandidates(value: string): string[] {
  const digits = normalizePhoneDigits(value);
  if (!digits) return [];

  const candidates = new Set<string>([digits]);

  if (digits.startsWith("0")) {
    candidates.add(`62${digits.slice(1)}`);
  } else if (digits.startsWith("62")) {
    candidates.add(`0${digits.slice(2)}`);
  } else if (digits.startsWith("8")) {
    candidates.add(`62${digits}`);
    candidates.add(`0${digits}`);
  }

  return [...candidates].filter((candidate) => candidate.length >= 3);
}

export function formatPhoneForDisplay(phone: string | null): string {
  if (!phone) return "—";
  return phone;
}
