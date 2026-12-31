import { newestFirst } from './stats';
import type { Transaction } from './types';

export type SortKey = 'newest' | 'oldest' | 'amount-desc' | 'amount-asc' | 'merchant' | 'category';

export const SORT_OPTIONS: [SortKey, string][] = [
  ['newest', 'Newest first'], ['oldest', 'Oldest first'], ['amount-desc', 'Highest amount'],
  ['amount-asc', 'Lowest amount'], ['merchant', 'Merchant A–Z'], ['category', 'Category A–Z'],
];

export const sortsByDate = (sort: SortKey) => sort === 'newest' || sort === 'oldest';

export function matchesSearch(t: Transaction, search: string, categoryName?: string) {
  const needle = search.trim().toLowerCase();
  return !needle || [t.source, t.note, categoryName].some(text => text?.toLowerCase().includes(needle));
}

export function compareBy(sort: SortKey, categoryName: (id: string) => string) {
  const compare: Record<SortKey, (a: Transaction, b: Transaction) => number> = {
    newest: newestFirst,
    oldest: (a, b) => newestFirst(b, a),
    'amount-desc': (a, b) => b.baseAmount - a.baseAmount,
    'amount-asc': (a, b) => a.baseAmount - b.baseAmount,
    merchant: (a, b) => (a.source || categoryName(a.categoryId)).localeCompare(b.source || categoryName(b.categoryId)),
    category: (a, b) => categoryName(a.categoryId).localeCompare(categoryName(b.categoryId)),
  };
  return (a: Transaction, b: Transaction) => compare[sort](a, b) || newestFirst(a, b);
}
