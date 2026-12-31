import type { DateFormat, Frequency, Range } from './types';

export interface Period { unit: 'month' | 'year'; anchor: string }
export interface Span { from: string; to: string }

const pad = (n: number) => String(n).padStart(2, '0');
const toUtc = (date: string) => new Date(`${date}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);
export const daysInMonth = (month: string) => new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0)).getUTCDate();

export function today(timezone: string, now = new Date()) {
  const options = { year: 'numeric', month: '2-digit', day: '2-digit' } as const;
  try { return new Intl.DateTimeFormat('en-CA', { ...options, timeZone: timezone }).format(now); }
  catch { return new Intl.DateTimeFormat('en-CA', options).format(now); }
}

export function addDays(date: string, days: number) {
  const d = toUtc(date);
  d.setUTCDate(d.getUTCDate() + days);
  return iso(d);
}

export function addMonths(date: string, months: number) {
  const total = +date.slice(0, 4) * 12 + (+date.slice(5, 7) - 1) + months;
  const month = `${Math.floor(total / 12)}-${pad((total % 12) + 1)}`;
  return `${month}-${pad(Math.min(+date.slice(8, 10) || 1, daysInMonth(month)))}`;
}

const occurrence = (start: string, frequency: Frequency, n: number) =>
  frequency === 'weekly' || frequency === 'biweekly'
    ? addDays(start, (frequency === 'weekly' ? 7 : 14) * n)
    : addMonths(start, frequency === 'monthly' ? n : 12 * n);

export function firstOccurrenceFrom(start: string, frequency: Frequency, from: string) {
  let n = 0;
  while (occurrence(start, frequency, n) < from) n++;
  return occurrence(start, frequency, n);
}

export const shiftPeriod = ({ unit, anchor }: Period, step: number): Period =>
  ({ unit, anchor: addMonths(anchor, unit === 'month' ? step : 12 * step) });

export function periodSpan({ unit, anchor }: Period): Span {
  if (unit === 'year') return { from: `${anchor.slice(0, 4)}-01-01`, to: `${anchor.slice(0, 4)}-12-31` };
  const month = anchor.slice(0, 7);
  return { from: `${month}-01`, to: `${month}-${pad(daysInMonth(month))}` };
}

export function rangeSpan(range: Range, period: Period): Span {
  const span = periodSpan(period);
  if (range === 'all') return { from: '0000-01-01', to: '9999-12-31' };
  if (range === 'year') return periodSpan({ unit: 'year', anchor: period.anchor });
  if (range === 'last6' || range === 'last12') {
    return { from: addMonths(`${span.to.slice(0, 7)}-01`, range === 'last6' ? -5 : -11), to: span.to };
  }
  return span;
}

export function monthsBetween({ from, to }: Span) {
  const months: string[] = [];
  for (let d = `${from.slice(0, 7)}-01`; d <= to; d = addMonths(d, 1)) months.push(d.slice(0, 7));
  return months;
}

const format = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(undefined, { ...options, timeZone: 'UTC' }).format(toUtc(date));

let dateFormat: DateFormat = 'auto';
export const setDateFormat = (next: DateFormat = 'auto') => { dateFormat = next; };

const formatters = new Map<string, Intl.DateTimeFormat>();
function formatter(locale: string | undefined, options: Intl.DateTimeFormatOptions) {
  const key = `${locale}${JSON.stringify(options)}`;
  let cached = formatters.get(key);
  if (!cached) formatters.set(key, cached = new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }));
  return cached;
}

const named = (locale: string | undefined, date: string, options: Intl.DateTimeFormatOptions) =>
  formatter(locale, { month: 'short', day: 'numeric', ...options }).format(toUtc(date));
const slashed = (...parts: string[]) => parts.join('/');

const FORMATS: Record<DateFormat, { day: (date: string) => string; full: (date: string) => string }> = {
  auto: { day: d => named(undefined, d, {}), full: d => named(undefined, d, { year: 'numeric' }) },
  mdy: { day: d => named('en-US', d, {}), full: d => named('en-US', d, { year: 'numeric' }) },
  dmy: { day: d => named('en-GB', d, {}), full: d => named('en-GB', d, { year: 'numeric' }) },
  iso: { day: d => d.slice(5), full: d => d },
  'mdy-num': { day: d => slashed(d.slice(5, 7), d.slice(8)), full: d => slashed(d.slice(5, 7), d.slice(8), d.slice(0, 4)) },
  'dmy-num': { day: d => slashed(d.slice(8), d.slice(5, 7)), full: d => slashed(d.slice(8), d.slice(5, 7), d.slice(0, 4)) },
};

export const formatDay = (date: string) => FORMATS[dateFormat].day(date);
export const formatDate = (date: string) => FORMATS[dateFormat].full(date);
export const dateExample = (format: DateFormat, date: string) => FORMATS[format].full(date);
export const formatMonth = (month: string) => format(`${month.slice(0, 7)}-01`, { month: 'short' });
export const formatPeriod = ({ unit, anchor }: Period) =>
  unit === 'year' ? anchor.slice(0, 4) : format(anchor, { month: 'long', year: 'numeric' });
