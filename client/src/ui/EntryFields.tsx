import { useMemo, useState } from 'react';
import { useStore } from '../data/store';
import { formatMoney, parseNumber, toInput, toMinor } from '../lib/money';
import { merchantsOf, suggestMerchant } from '../lib/merchants';
import { cashbackOf, lastAtMerchant } from '../lib/stats';
import type { Entry, EntryType } from '../lib/types';
import { CategoryPicker } from './CategoryPicker';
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
    previousCategoryId: '',
    cashback: initial?.cashbackRate ? String(initial.cashbackRate) : '',
    source: initial?.source ?? '',
    note: initial?.note ?? '',
  });
  const set = (patch: Partial<typeof draft>) => setDraft(d => ({ ...d, ...patch }));
  const categories = data.categories
    .filter(c => c.type === draft.type && (!c.archived || c.id === initial?.categoryId))
    .sort((a, b) => a.name.localeCompare(b.name));
  const match = lastAtMerchant(data.transactions, draft.source, draft.type);
  const categoryId = [draft.categoryId, match?.categoryId, draft.previousCategoryId]
    .find(id => categories.some(c => c.id === id)) ?? categories[0]?.id ?? '';
  const foreign = draft.currency !== baseCurrency;
  const amount = toMinor(parseNumber(draft.amount), draft.currency);
  const rate = draft.type === 'expense' && draft.cashback.trim() ? parseNumber(draft.cashback) : 0;
  const badRate = !(rate >= 0 && rate <= 100);
  const entry: Entry | null = amount > 0 && categoryId && !badRate ? {
    type: draft.type, amount, currency: draft.currency, categoryId,
    baseAmount: foreign ? toMinor(parseNumber(draft.baseAmount), baseCurrency) : amount,
    cashbackRate: rate || undefined,
    source: draft.source.trim() || undefined,
    note: draft.note.trim() || undefined,
  } : null;
  const base = foreign ? toMinor(parseNumber(draft.baseAmount), baseCurrency) : amount;
  const cashback = !badRate && base > 0 ? cashbackOf({ type: draft.type, baseAmount: base, cashbackRate: rate }) : 0;
  return { draft, set, categories, categoryId, foreign, badRate, cashback, entry: entry && entry.baseAmount > 0 ? entry : null };
}

export function EntryFields({ draft, set, categories, categoryId, foreign, badRate, cashback, autoFocus = true }: ReturnType<typeof useEntryDraft> & {
  autoFocus?: boolean;
}) {
  const { data, baseCurrency } = useStore();
  const merchants = useMemo(() => merchantsOf(data.transactions), [data]);
  const suggestion = useMemo(() => suggestMerchant(draft.source, merchants), [draft.source, merchants]);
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
        <CategoryPicker key={draft.type} type={draft.type} value={categoryId} categories={categories} onChange={id => set({ categoryId: id })} />
        <Field label={draft.type === 'income' ? 'Payer' : 'Merchant'}>
          <input list="sources" maxLength={200} value={draft.source} onChange={e => set({ source: e.target.value })} />
          <datalist id="sources">{merchants.slice(0, 200).map(m => <option key={m.name} value={m.name} />)}</datalist>
        </Field>
      </div>
      {suggestion && (
        <p className="hint">Did you mean <button type="button" className="more" onClick={() => set({ source: suggestion })}>{suggestion}</button>?</p>
      )}
      {draft.type === 'expense' && (
        <>
          <Field label="Cashback % (optional)">
            <input inputMode="decimal" placeholder="e.g. 1.5" value={draft.cashback} onChange={e => set({ cashback: e.target.value })} />
          </Field>
          {badRate && <p className="warning">Use a number from 0 to 100.</p>}
          {!!cashback && <p className="hint positive">You get {formatMoney(cashback, baseCurrency)} back</p>}
        </>
      )}
      <Field label="Note">
        <input maxLength={2000} placeholder="Optional" value={draft.note} onChange={e => set({ note: e.target.value })} />
      </Field>
    </>
  );
}
