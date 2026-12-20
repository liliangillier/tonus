/**
 * Builders shared by the tests. Not exported from the package.
 */
import { addDays } from './dates';
import {
  DEFAULT_SETTINGS,
  type CheckIn,
  type CheckItem,
  type CoreInput,
  type LocalDate,
  type Pause,
  type Settings,
  type Weighing,
} from './types';

export const DAILY_ITEMS: readonly CheckItem[] = ['vegLunch', 'vegDinner', 'noSnack', 'noSugar'];
export const VEG: readonly CheckItem[] = ['vegLunch', 'vegDinner'];

/** An instant inside `date` in Paris (13:00 in winter, 14:00 in summer). */
export const during = (date: LocalDate): string => `${date}T12:00:00Z`;

/** An instant at which `date` has just been settled (the next day, after noon in Paris). */
export const settledAfter = (date: LocalDate): string => `${addDays(date, 1)}T12:00:00Z`;

export function check(
  date: LocalDate,
  items: CheckItem | readonly CheckItem[],
  recordedAt: string = during(date),
  value = true,
): CheckIn[] {
  const list = typeof items === 'string' ? [items] : items;
  return list.map((item) => ({ date, item, value, recordedAt }));
}

/** Checks the same items on `count` consecutive days starting at `from`. */
export function checkDays(from: LocalDate, count: number, items: readonly CheckItem[]): CheckIn[] {
  const result: CheckIn[] = [];
  for (let i = 0; i < count; i++) result.push(...check(addDays(from, i), items));
  return result;
}

export function weighing(date: LocalDate, values: Partial<Weighing> = {}): Weighing {
  return {
    date,
    weightKg: 80,
    waistCm: 90,
    source: 'manual',
    recordedAt: during(date),
    ...values,
  };
}

export function makeInput(
  parts: {
    settings?: Partial<Settings>;
    checkIns?: readonly CheckIn[];
    weighings?: readonly Weighing[];
    pauses?: readonly Pause[];
  } = {},
): CoreInput {
  return {
    settings: { ...DEFAULT_SETTINGS, startDate: '2027-01-04', ...parts.settings },
    checkIns: parts.checkIns ?? [],
    weighings: parts.weighings ?? [],
    pauses: parts.pauses ?? [],
  };
}
