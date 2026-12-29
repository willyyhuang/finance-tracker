import { useState } from 'react';
import { useStore } from '../data/store';
import { toInput, toMinor, parseNumber } from '../lib/money';
import type { Entry, EntryType } from '../lib/types';
import { CurrencySelect, Field, Segmented, TYPE_OPTIONS } from './controls';

export function useEntryDraft(initial?: Partial<Entry>) {
  const { data, baseCurrency } = useStore();
  const currency = initial?.currency ?? baseCurrency;
  const [draft, setDraft] = useState({
    type: initial?.type ?? 'expense' as EntryType,
    amount: initial?.amount ? toInput(initial.amount, currency) : '',
    currency,
    baseAmount: initial?.baseAmount ? toInput(initial.baseAmount, baseCurrency) : '',
    categoryId: initial?.categoryId ?? '',
    source: initial?.source ?? '',
    note: initial?.note ?? '',
  });
  const set = (patch: Partial<typeof draft>) => setDraft(d => ({ ...d, ...patch }));
  const categories = data.categories
    .filter(c => c.type === draft.type && (!c.archived || c.id === initial?.categoryId))
    .sort((a, b) => a.name.localeCompare(b.name));
  const categoryId = categories.some(c => c.id === draft.categoryId) ? draft.categoryId : categories[0]?.id ?? '';
  const foreign = draft.currency !== baseCurrency;
  const amount = toMinor(parseNumber(draft.amount), draft.currency);
  const entry: Entry | null = amount > 0 && categoryId ? {
    type: draft.type, amount, currency: draft.currency, categoryId,
    baseAmount: foreign ? toMinor(parseNumber(draft.baseAmount), baseCurrency) : amount,
    source: draft.source.trim() || undefined,
    note: draft.note.trim() || undefined,
  } : null;
  return { draft, set, categories, categoryId, foreign, entry: entry && entry.baseAmount > 0 ? entry : null };
}

export function EntryFields({ draft, set, categories, categoryId, foreign, autoFocus = true }: ReturnType<typeof useEntryDraft> & {
  autoFocus?: boolean;
}) {
  const { data, baseCurrency } = useStore();
  const sources = [...new Set(data.transactions.map(t => t.source).filter(Boolean))].slice(0, 200);
  return (
    <>
      <Segmented label="Type" value={draft.type} options={TYPE_OPTIONS} onChange={type => set({ type })} />
      <div className="amount-row">
        <input className="amount-input" inputMode="decimal" placeholder="0.00" aria-label="Amount" autoFocus={autoFocus} required
          value={draft.amount} onChange={e => set({ amount: e.target.value })} />
        <CurrencySelect value={draft.currency} onChange={currency => set({ currency })} />
      </div>
      {foreign && (
        <Field label={`Amount in ${baseCurrency}`}>
          <input inputMode="decimal" required value={draft.baseAmount} onChange={e => set({ baseAmount: e.target.value })} />
        </Field>
      )}
      <div className="grid-2">
        <Field label="Category">
          <select value={categoryId} onChange={e => set({ categoryId: e.target.value })} required>
            {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field label={draft.type === 'income' ? 'Payer' : 'Merchant'}>
          <input list="sources" maxLength={200} value={draft.source} onChange={e => set({ source: e.target.value })} />
          <datalist id="sources">{sources.map(s => <option key={s} value={s} />)}</datalist>
        </Field>
      </div>
      <Field label="Note">
        <input maxLength={2000} placeholder="Optional" value={draft.note} onChange={e => set({ note: e.target.value })} />
      </Field>
    </>
  );
}
