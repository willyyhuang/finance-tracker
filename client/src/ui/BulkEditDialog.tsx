import { FormEvent, useState } from 'react';
import { useStore } from '../data/store';
import { parseNumber } from '../lib/money';
import { stillMissing } from '../lib/review';
import type { Transaction } from '../lib/types';
import { CategoryPicker } from './CategoryPicker';
import { Field, Modal } from './controls';

export function BulkEditDialog({ transactions, onDone, onClose }: {
  transactions: Transaction[]; onDone: (failedIds: string[]) => void; onClose: () => void;
}) {
  const { data, saveTransactions } = useStore();
  const [categoryId, setCategoryId] = useState('');
  const [source, setSource] = useState('');
  const [cashback, setCashback] = useState('');
  const [note, setNote] = useState('');
  const [date, setDate] = useState('');
  const [progress, setProgress] = useState<number | null>(null);

  const types = new Set(transactions.map(t => t.type));
  const type = types.size === 1 ? transactions[0].type : null;
  const categories = data.categories.filter(c => c.type === type && !c.archived).sort((a, b) => a.name.localeCompare(b.name));
  const rate = cashback.trim() ? parseNumber(cashback) : null;
  const badRate = rate !== null && !(rate >= 0 && rate <= 100);
  const changes: Partial<Transaction> = {
    ...(categoryId && { categoryId }),
    ...(source.trim() && { source: source.trim() }),
    ...(note.trim() && { note: note.trim() }),
    ...(date && { date }),
  };
  const changesRate = rate !== null && !badRate && types.has('expense');
  const ready = !badRate && (changesRate || Object.keys(changes).length > 0);
  const count = `${transactions.length} ${transactions.length === 1 ? 'entry' : 'entries'}`;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!ready || progress !== null) return;
    setProgress(0);
    const updated = transactions.map(t => ({
      ...t, ...changes,
      missing: stillMissing(t.missing, changes),
      ...(changesRate && t.type === 'expense' && { cashbackRate: rate || undefined }),
    }));
    onDone(await saveTransactions(updated, setProgress));
  }

  return (
    <Modal title={`Edit ${count}`} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <p className="muted">Only the fields you fill in will change.</p>
        {type
          ? <CategoryPicker type={type} value={categoryId} categories={categories} onChange={setCategoryId} placeholder="Keep current" />
          : <p className="warning">To change category, select only expenses or only income.</p>}
        <Field label={type === 'income' ? 'Payer' : type === 'expense' ? 'Merchant' : 'Merchant / payer'}>
          <input maxLength={200} placeholder="Keep current" value={source} onChange={e => setSource(e.target.value)} />
        </Field>
        {types.has('expense') && (
          <Field label="Cashback % (0 removes it)">
            <input inputMode="decimal" placeholder="Keep current" value={cashback} onChange={e => setCashback(e.target.value)} />
          </Field>
        )}
        {badRate && <p className="warning">Use a number from 0 to 100.</p>}
        <Field label="Note">
          <input maxLength={2000} placeholder="Keep current" value={note} onChange={e => setNote(e.target.value)} />
        </Field>
        <Field label="Date"><input type="date" value={date} onChange={e => setDate(e.target.value)} /></Field>
        <button className="button primary" disabled={!ready || progress !== null}>
          {progress === null ? `Apply to ${count}` : `Saving ${progress} of ${transactions.length}…`}
        </button>
      </form>
    </Modal>
  );
}
