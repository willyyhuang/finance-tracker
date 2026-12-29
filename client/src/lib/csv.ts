import { parseNumber, toInput, toMinor, currencies } from './money';
import type { Category, EntryType, MissingField, Transaction } from './types';

export function parseCsv(text: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const input = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (input[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && input[i + 1] === '\n') i++;
      rows.push([...row, cell]);
      row = []; cell = '';
    } else cell += c;
  }
  if (cell || row.length) rows.push([...row, cell]);
  return rows.filter(r => r.some(v => v.trim()));
}

const FORMULA = /^[=+\-@\t\r]/;
const escapeCell = (value: string) => {
  const safe = FORMULA.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
const unescapeCell = (value: string) => /^'[=+\-@\t\r]/.test(value) ? value.slice(1) : value;

export const toCsv = (rows: string[][]) => rows.map(r => r.map(escapeCell).join(',')).join('\r\n');

export const FIELDS = ['date', 'type', 'amount', 'currency', 'baseAmount', 'category', 'source', 'note', 'cashbackRate', 'id'] as const;
export type Field = typeof FIELDS[number];
export type Mapping = Partial<Record<Field, number>>;
export type DateOrder = 'mdy' | 'dmy';

export function exportCsv(txs: Transaction[], categories: Category[], baseCurrency: string) {
  const names = new Map(categories.map(c => [c.id, c.name]));
  return toCsv([
    [...FIELDS],
    ...txs.map(t => [
      t.date, t.type, toInput(t.amount, t.currency), t.currency, toInput(t.baseAmount, baseCurrency),
      names.get(t.categoryId) ?? '', t.source ?? '', t.note ?? '', String(t.cashbackRate ?? ''), t.id,
    ]),
  ]);
}

const ALIASES: Record<Field, string[]> = {
  date: ['date', 'transaction date', 'day', 'created', 'created time'],
  type: ['type', 'income/expense', 'kind'],
  amount: ['amount', 'price', 'cost', 'value', 'total'],
  currency: ['currency'],
  baseAmount: ['baseamount', 'base amount', 'converted amount'],
  category: ['category', 'categories', 'tags', 'tag'],
  source: ['source', 'merchant', 'payee', 'payer', 'name', 'title', 'description', 'item'],
  note: ['note', 'notes', 'memo', 'comment'],
  cashbackRate: ['cashbackrate', 'cashback rate', 'cashback %', 'cashback'],
  id: ['id'],
};

export function guessMapping(header: string[]) {
  const names = header.map(h => h.trim().toLowerCase());
  const mapping: Mapping = {};
  for (const field of FIELDS) {
    const alias = ALIASES[field].find(a => names.includes(a));
    if (alias) mapping[field] = names.indexOf(alias);
  }
  return mapping;
}

export function parseDate(value: string, order: DateOrder) {
  const text = value.split('→')[0].trim();
  const build = (y: number, m: number, d: number) => {
    const date = new Date(Date.UTC(y, m - 1, d));
    return date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? date.toISOString().slice(0, 10) : undefined;
  };
  let match = text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (match) return build(+match[1], +match[2], +match[3]);
  match = text.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (match) {
    const [a, b] = [+match[1], +match[2]];
    return order === 'mdy' ? build(+match[3], a, b) : build(+match[3], b, a);
  }
  if (!/[a-z]{3}/i.test(text) || !/\d{4}/.test(text)) return undefined;
  const parsed = new Date(text.replace(/\s+\d{1,2}:\d{2}.*$/, ''));
  if (Number.isNaN(parsed.getTime())) return undefined;
  return build(parsed.getFullYear(), parsed.getMonth() + 1, parsed.getDate());
}

export interface ImportRow extends Omit<Transaction, 'categoryId' | 'version' | 'id'> {
  id?: string;
  category: string;
}

export interface ImportOptions { mapping: Mapping; baseCurrency: string; dateOrder: DateOrder; defaultType: EntryType }

export function toImportRow(cells: string[], options: ImportOptions): ImportRow {
  const { mapping, baseCurrency, dateOrder, defaultType } = options;
  const get = (field: Field) => {
    const index = mapping[field];
    return index === undefined ? '' : unescapeCell((cells[index] ?? '').trim());
  };
  const missing: MissingField[] = [];
  const unread: string[] = [];
  const flag = (field: MissingField, original = '') => {
    missing.push(field);
    if (original) unread.push(`Original ${field}: ${original}`);
  };
  const date = parseDate(get('date'), dateOrder) ?? '';
  if (!date) flag('date', get('date'));
  const value = parseNumber(get('amount')) || 0;
  if (!value) flag('amount', get('amount'));
  const currencyText = get('currency').toUpperCase() || baseCurrency;
  const knownCurrency = currencies.includes(currencyText);
  const currency = knownCurrency ? currencyText : baseCurrency;
  if (!knownCurrency) flag('currency', get('currency'));
  const typeText = get('type').toLowerCase();
  const type: EntryType = typeText.startsWith('inc') ? 'income'
    : typeText.startsWith('exp') ? 'expense'
      : value < 0 ? 'expense' : defaultType;
  const amount = toMinor(Math.abs(value), currency);
  const base = Math.abs(parseNumber(get('baseAmount'))) || 0;
  const sameCurrency = knownCurrency && currency === baseCurrency;
  const baseAmount = sameCurrency ? amount : toMinor(base, baseCurrency);
  if (!baseAmount) flag('baseAmount');
  const category = get('category').replace(/\s*\(https?:\/\/[^)]*\)/g, '').split(',')[0].trim();
  if (!category) flag('category');
  const id = /^[A-Za-z0-9_-]{1,80}$/.test(get('id')) ? get('id') : undefined;
  const rate = parseNumber(get('cashbackRate'));
  return {
    cashbackRate: type === 'expense' && rate > 0 && rate <= 100 ? rate : undefined,
    id, date, type, amount, currency, baseAmount,
    missing: missing.length ? missing : undefined,
    category: category.slice(0, 60) || 'Uncategorized',
    source: get('source').slice(0, 200) || undefined,
    note: [get('note'), ...unread].filter(Boolean).join(' · ').slice(0, 2000) || undefined,
  };
}
