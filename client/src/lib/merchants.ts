import type { Transaction } from './types';

export interface Merchant { name: string; count: number }

const keyOf = (name: string) => name
  .normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/#\s*\d+/g, ' ')
  .replace(/['’]/g, '')
  .replace(/[^\p{L}\p{N}]+/gu, ' ')
  .replace(/\b(inc|ltd|llc|co|corp|store)\b/g, ' ')
  .trim().replace(/\s+/g, ' ')
  .replace(/ \d{2,}$/, '');

function distance(a: string, b: string) {
  const rows = [Array.from({ length: b.length + 1 }, (_, j) => j)];
  for (let i = 1; i <= a.length; i++) {
    rows[i] = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
    }
  }
  return rows[a.length][b.length];
}

const allowedTypos = (length: number) => length >= 9 ? 2 : length >= 5 ? 1 : 0;

function similarKeys(a: string, b: string) {
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  const compactShort = short.replaceAll(' ', '');
  const compactLong = long.replaceAll(' ', '');
  if (!compactShort) return false;
  if (compactShort === compactLong) return true;
  if (short.length >= 6 && long.startsWith(`${short} `)) return true;
  if (compactShort.replace(/\d/g, '') === compactLong.replace(/\d/g, '')) return false;
  const typos = allowedTypos(compactShort.length);
  return compactLong.length - compactShort.length <= typos && distance(compactShort, compactLong) <= typos;
}

export function merchantsOf(transactions: Transaction[]): Merchant[] {
  const counts = new Map<string, number>();
  for (const t of transactions) {
    const name = t.source?.trim();
    if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export const signatureOf = (group: Merchant[]) => JSON.stringify(group.map(m => m.name).sort());

export function similarGroups(merchants: Merchant[], dismissed: string[] = []) {
  const keys = merchants.map(m => keyOf(m.name));
  const parent = merchants.map((_, i) => i);
  const root = (i: number): number => parent[i] === i ? i : (parent[i] = root(parent[i]));
  for (let i = 0; i < merchants.length; i++) {
    for (let j = i + 1; j < merchants.length; j++) {
      if (similarKeys(keys[i], keys[j])) parent[root(j)] = root(i);
    }
  }
  const groups = new Map<number, Merchant[]>();
  merchants.forEach((merchant, i) => groups.set(root(i), [...groups.get(root(i)) ?? [], merchant]));
  return [...groups.values()].filter(group => group.length > 1 && !dismissed.includes(signatureOf(group)));
}

export function suggestMerchant(name: string, merchants: Merchant[]) {
  const typed = name.trim();
  if (!typed || merchants.some(m => m.name === typed)) return undefined;
  const key = keyOf(typed);
  return merchants.find(m => similarKeys(key, keyOf(m.name)))?.name;
}
