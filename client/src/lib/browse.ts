import type { Transaction } from './types';

export function matchesSearch(t: Transaction, search: string, categoryName?: string) {
  const needle = search.trim().toLowerCase();
  return !needle || [t.source, t.note, categoryName].some(text => text?.toLowerCase().includes(needle));
}
