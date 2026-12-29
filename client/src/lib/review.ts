import type { MissingField, Transaction } from './types';

export const MISSING_LABELS: Record<MissingField, string> = {
  date: 'date', amount: 'amount', baseAmount: 'base amount', currency: 'currency', category: 'category',
};

export const describeMissing = (missing: MissingField[]) => `Missing ${missing.map(f => MISSING_LABELS[f]).join(', ')}`;

export const isIncomplete = (t: Pick<Transaction, 'missing'>) => !!t.missing?.some(f => f !== 'category');

export function stillMissing(missing: MissingField[] | undefined, changes: Partial<Transaction>) {
  const left = (missing ?? []).filter(field => !(field === 'date' && changes.date) && !(field === 'category' && changes.categoryId));
  return left.length ? left : undefined;
}
