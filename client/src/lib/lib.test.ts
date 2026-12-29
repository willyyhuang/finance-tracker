import { describe, expect, it } from 'vitest';
import { exportCsv, guessMapping, parseCsv, parseDate, toImportRow } from './csv';
import { addMonths, firstOccurrenceFrom, rangeSpan } from './dates';
import { fillRows } from './layout';
import { parseNumber, toMinor } from './money';
import { totals } from './stats';
import type { Category, Transaction } from './types';

const tx: Transaction = {
  id: 'a', version: 1, type: 'expense', date: '2026-01-31', amount: 1250, currency: 'CAD', baseAmount: 1250,
  categoryId: 'c', source: '=HYPERLINK("x")', note: 'line one\nline, "two"', cashbackRate: 1.5,
};
const category: Category = { id: 'c', version: 1, name: 'Food', type: 'expense', color: '#000000', archived: false };

describe('money and dates', () => {
  it('parses amounts into minor units', () => {
    expect(parseNumber('CA$1,234.50')).toBe(1234.5);
    expect(parseNumber('1.234,50')).toBe(1234.5);
    expect(parseNumber('(12)')).toBe(-12);
    expect(toMinor(500, 'JPY')).toBe(500);
  });
  it('clamps month ends and keeps the anchor day for recurring dates', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(firstOccurrenceFrom('2026-01-31', 'monthly', '2026-03-01')).toBe('2026-03-31');
    expect(rangeSpan('last12', { unit: 'month', anchor: '2026-12-15' })).toEqual({ from: '2026-01-01', to: '2026-12-31' });
  });
});

describe('totals', () => {
  it('computes the saving rate only when there is income', () => {
    expect(totals([tx]).savingRate).toBeNull();
    expect(totals([tx, { ...tx, type: 'income', baseAmount: 5000 }]).savingRate).toBe(0.75);
  });
});

describe('csv', () => {
  it('round-trips an export and neutralizes formulas', () => {
    const text = exportCsv([tx], [category], 'CAD');
    expect(text).toContain(`'=HYPERLINK`);
    const [header, row] = parseCsv(text);
    expect(toImportRow(row, { mapping: guessMapping(header), baseCurrency: 'CAD', dateOrder: 'mdy', defaultType: 'income' }))
      .toMatchObject({ id: 'a', date: tx.date, amount: 1250, type: 'expense', category: 'Food', source: tx.source, note: tx.note, cashbackRate: 1.5 });
  });
  it('reads Notion style rows and flags missing required data', () => {
    expect(parseDate('December 28, 2026', 'mdy')).toBe('2026-12-28');
    expect(parseDate('31/02/2026', 'dmy')).toBeUndefined();
    const options = { mapping: { date: 0, amount: 1, currency: 2 }, baseCurrency: 'CAD', dateOrder: 'mdy' as const, defaultType: 'expense' as const };
    expect(toImportRow(['2026-01-01', '100', 'USD'], options)).toMatchObject({ baseAmount: 0, missing: ['baseAmount', 'category'] });
    expect(toImportRow(['soon', '', ''], options)).toMatchObject({ date: '', amount: 0, note: 'Original date: soon' });
  });
});

describe('layout', () => {
  it('fills every row completely', () => {
    expect(fillRows([1, 2, 2])).toEqual([2, 2, 4]);
    expect(fillRows([1, 1, 4, 2, 1])).toEqual([2, 2, 4, 2, 2]);
    expect(fillRows([1, 1, 1, 1, 1])).toEqual([1, 1, 1, 1, 4]);
  });
});
