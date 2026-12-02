import { env } from '../config/env.js';

/** Return YYYY-MM-DD parts for Asia/Karachi "now". */
export function karachiParts(date = new Date()) {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: env.APP_TIMEZONE || 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const parts = Object.fromEntries(fmt.formatToParts(date).filter((p) => p.type !== 'literal').map((p) => [p.type, p.value]));
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
}

export function periodForMonth(year, month, dueDateDay = 10) {
  const start = new Date(Date.UTC(year, month - 1, 1));
  const end = new Date(Date.UTC(year, month, 0));
  const due = new Date(Date.UTC(year, month - 1, Math.min(Math.max(Number(dueDateDay) || 10, 1), 28), 18, 59, 59));
  return { start, end, due };
}

export function currentBillingPeriod(date = new Date(), dueDateDay = 10) {
  const { year, month } = karachiParts(date);
  return periodForMonth(year, month, dueDateDay);
}

export function addDays(date, days) {
  const d = new Date(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}
