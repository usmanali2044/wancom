const dayMs = 24 * 60 * 60 * 1000;

export function serviceAccessDeadline(expiresAt: Date, graceDays: number | null | undefined) {
  return new Date(expiresAt.getTime() + (graceDays ?? 3) * dayMs);
}
