import type { Span } from './dates';
import type { Entry, EntryType, Goal, Transaction } from './types';

export const within = (txs: Transaction[], { from, to }: Span) => txs.filter(t => t.date >= from && t.date <= to);
export const sum = (txs: Transaction[]) => txs.reduce((total, t) => total + t.baseAmount, 0);
export const ofType = (txs: Transaction[], type: EntryType) => txs.filter(t => t.type === type);

export const cashbackOf = (e: Pick<Entry, 'type' | 'baseAmount' | 'cashbackRate'>) =>
  e.type === 'expense' ? Math.round((e.baseAmount * (e.cashbackRate ?? 0)) / 100) : 0;
export const totalCashback = (txs: Transaction[]) => txs.reduce((total, t) => total + cashbackOf(t), 0);

export function totals(txs: Transaction[]) {
  const income = sum(ofType(txs, 'income'));
  const expense = sum(ofType(txs, 'expense'));
  return { income, expense, net: income - expense, savingRate: income ? (income - expense) / income : null };
}

export const byMonth = (txs: Transaction[], months: string[]) =>
  months.map(month => ({ month, ...totals(txs.filter(t => t.date.startsWith(month))) }));

export function groupTotals(txs: Transaction[], key: (t: Transaction) => string) {
  const groups = new Map<string, { key: string; total: number; count: number }>();
  for (const t of txs) {
    const k = key(t);
    const group = groups.get(k) ?? { key: k, total: 0, count: 0 };
    group.total += t.baseAmount;
    group.count += 1;
    groups.set(k, group);
  }
  return [...groups.values()].sort((a, b) => b.total - a.total);
}

export const newestFirst = (a: Transaction, b: Transaction) =>
  b.date.localeCompare(a.date) || (b.createdAt ?? '').localeCompare(a.createdAt ?? '');

export function cumulativeByDay(txs: Transaction[], month: string, days: number) {
  let running = 0;
  return Array.from({ length: days }, (_, i) => {
    const date = `${month}-${String(i + 1).padStart(2, '0')}`;
    running += sum(txs.filter(t => t.date === date));
    return running;
  });
}

export function monthlyNeed({ target, saved, targetDate }: Pick<Goal, 'target' | 'saved' | 'targetDate'>, today: string) {
  const months = (+targetDate.slice(0, 4) - +today.slice(0, 4)) * 12 + +targetDate.slice(5, 7) - +today.slice(5, 7);
  return Math.ceil(Math.max(target - saved, 0) / Math.max(months, 1));
}

const normalize = (s?: string) => (s ?? '').trim().toLowerCase();

export const lastAtMerchant = (txs: Transaction[], source: string, type: EntryType) => normalize(source)
  ? txs.filter(t => t.type === type && !t.missing && normalize(t.source) === normalize(source)).sort(newestFirst)[0]
  : undefined;

export const findDuplicate = (txs: Transaction[], entry: Entry & { date: string; id?: string }) => txs.find(t =>
  t.id !== entry.id && t.date === entry.date && t.type === entry.type && t.amount === entry.amount
  && t.currency === entry.currency && normalize(t.source) === normalize(entry.source));
