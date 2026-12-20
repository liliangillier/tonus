import type { Instant, IsoWeekday, LocalDate } from './types';

/** Time zone in which every "day" of the app is defined. */
export const APP_TIME_ZONE = 'Europe/Paris';

const DAY_MS = 86_400_000;
const LOCAL_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Calendar arithmetic is done on UTC midnights, so DST never shifts a day. */
function toUtcMs(date: LocalDate): number {
  const match = LOCAL_DATE.exec(date);
  if (!match) throw new Error(`Invalid local date: ${date}`);
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

function fromUtcMs(ms: number): LocalDate {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDays(date: LocalDate, days: number): LocalDate {
  return fromUtcMs(toUtcMs(date) + days * DAY_MS);
}

/** Number of days from `from` to `to` (negative if `to` is earlier). */
export function daysBetween(from: LocalDate, to: LocalDate): number {
  return Math.round((toUtcMs(to) - toUtcMs(from)) / DAY_MS);
}

export function isoWeekday(date: LocalDate): IsoWeekday {
  return (new Date(toUtcMs(date)).getUTCDay() || 7) as IsoWeekday;
}

/** Monday of the week containing `date`. */
export function startOfWeek(date: LocalDate): LocalDate {
  return addDays(date, 1 - isoWeekday(date));
}

/** Sunday of the week containing `date`. */
export function endOfWeek(date: LocalDate): LocalDate {
  return addDays(startOfWeek(date), 6);
}

export function yearOf(date: LocalDate): number {
  toUtcMs(date);
  return Number(date.slice(0, 4));
}

/** Every day from `from` to `to`, both included. */
export function eachDay(from: LocalDate, to: LocalDate): LocalDate[] {
  const days: LocalDate[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
  return days;
}

export function toEpochMs(instant: Instant): number {
  const ms = instant instanceof Date ? instant.getTime() : new Date(instant).getTime();
  if (Number.isNaN(ms)) throw new Error(`Invalid instant: ${String(instant)}`);
  return ms;
}

const parisFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: APP_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** The Paris calendar day of an instant, and the minutes elapsed since local midnight. */
export function parisDateTime(instant: Instant): { date: LocalDate; minutes: number } {
  const parts: Record<string, string> = {};
  for (const part of parisFormatter.formatToParts(toEpochMs(instant)))
    parts[part.type] = part.value;
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

export function todayInParis(now: Instant): LocalDate {
  return parisDateTime(now).date;
}
