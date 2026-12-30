import { FormEvent, useState } from 'react';
import { TriangleAlert, Trash2 } from 'lucide-react';
import { newItem, useStore } from '../data/store';
import { formatDate } from '../lib/dates';
import { findDuplicate } from '../lib/stats';
import type { Transaction } from '../lib/types';
import { Field } from './controls';
import { EntryFields, useEntryDraft } from './EntryFields';

export function TransactionForm({ transaction, onDone, keepOpen }: {
  transaction?: Transaction; onDone?: () => void; keepOpen?: boolean;
}) {
  const { data, save, remove, today } = useStore();
  const entryDraft = useEntryDraft(transaction);
  const [date, setDate] = useState(transaction?.date ?? today);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const { entry, set } = entryDraft;
  const duplicate = entry && findDuplicate(data.transactions, { ...entry, date, id: transaction?.id });

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!entry || busy) return;
    setBusy(true);
    const saved = await save('tx', { ...(transaction ?? newItem()), ...entry, date, missing: undefined } as Transaction, 'Saved');
    setBusy(false);
    if (!saved) return;
    if (keepOpen) set({ amount: '', baseAmount: '', cashback: '', source: '', note: '', categoryId: '', previousCategoryId: entry.categoryId });
    onDone?.();
  }

  async function destroy() {
    if (!confirming) return setConfirming(true);
    if (await remove('tx', transaction!.id, 'Deleted')) onDone?.();
  }

  return (
    <form className="stack" onSubmit={submit}>
      <EntryFields {...entryDraft} autoFocus={!keepOpen} />
      <Field label="Date"><input type="date" required value={date} onChange={e => setDate(e.target.value)} /></Field>
      {duplicate && (
        <p className="warning" role="status">
          <TriangleAlert size={16} /> Possible duplicate: a matching entry exists on {formatDate(duplicate.date)}.
        </p>
      )}
      <div className="row between">
        {transaction ? (
          <button type="button" className="button danger" onClick={destroy}>
            <Trash2 size={16} /> {confirming ? 'Confirm delete' : 'Delete'}
          </button>
        ) : <span />}
        <button className="button primary" disabled={!entry || busy}>{busy ? 'Saving…' : transaction ? 'Save changes' : 'Add'}</button>
      </div>
    </form>
  );
}
