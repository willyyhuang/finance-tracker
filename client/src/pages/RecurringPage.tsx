import { FormEvent, useState } from 'react';
import { Pause, Play, Plus, Trash2 } from 'lucide-react';
import { newItem, useStore } from '../data/store';
import { firstOccurrenceFrom, formatDate } from '../lib/dates';
import type { Frequency, Recurring } from '../lib/types';
import { Dot, Empty, Field, Modal, Money, PageHeader } from '../ui/controls';
import { EntryFields, useEntryDraft } from '../ui/EntryFields';

const FREQUENCIES: [Frequency, string][] = [['weekly', 'Weekly'], ['biweekly', 'Every 2 weeks'], ['monthly', 'Monthly'], ['yearly', 'Yearly']];

export function RecurringPage() {
  const { data, baseCurrency } = useStore();
  const [editing, setEditing] = useState<Recurring | 'new' | null>(null);
  const rules = [...data.recurring].sort((a, b) => Number(b.active) - Number(a.active) || a.nextDate.localeCompare(b.nextDate));
  return (
    <>
      <PageHeader title="Recurring">
        <button className="button primary" onClick={() => setEditing('new')}><Plus size={16} /> New</button>
      </PageHeader>
      <div className="card flush">
        {!rules.length && (
          <Empty title="Nothing repeats yet"><span>Rent, salary and subscriptions are added for you on their due date.</span></Empty>
        )}
        <ul className="list">
          {rules.map(r => {
            const category = data.categories.find(c => c.id === r.categoryId);
            return (
              <li key={r.id}>
                <button className={`list-row ${r.active ? '' : 'faded'}`} onClick={() => setEditing(r)}>
                  <Dot color={category?.color} />
                  <span className="list-main">
                    <span className="truncate">{r.source || category?.name}</span>
                    <small>{FREQUENCIES.find(f => f[0] === r.frequency)?.[1]} · {r.active ? `next ${formatDate(r.nextDate)}` : 'paused'}</small>
                  </span>
                  <Money type={r.type} minor={r.baseAmount} currency={baseCurrency} />
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      {editing && <RecurringDialog rule={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function RecurringDialog({ rule, onClose }: { rule?: Recurring; onClose: () => void }) {
  const { save, remove, today } = useStore();
  const entryDraft = useEntryDraft(rule);
  const [frequency, setFrequency] = useState<Frequency>(rule?.frequency ?? 'monthly');
  const [startDate, setStartDate] = useState(rule?.startDate ?? today);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const { entry } = entryDraft;

  function nextDate(resuming: boolean) {
    if (!rule) return startDate;
    const changed = startDate !== rule.startDate || frequency !== rule.frequency;
    if (changed || resuming) return firstOccurrenceFrom(startDate, frequency, today);
    return rule.nextDate;
  }

  async function persist(active: boolean) {
    if (!entry) return;
    setBusy(true);
    const item = { ...(rule ?? newItem()), ...entry, frequency, startDate, nextDate: nextDate(active && rule?.active === false), active };
    const ok = await save('recurring', item as Recurring, 'Saved');
    setBusy(false);
    if (ok) onClose();
  }

  async function destroy() {
    if (!confirming) return setConfirming(true);
    if (await remove('recurring', rule!.id, 'Deleted')) onClose();
  }

  const submit = (e: FormEvent) => { e.preventDefault(); persist(rule?.active ?? true); };

  return (
    <Modal title={rule ? 'Edit recurring entry' : 'New recurring entry'} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <EntryFields {...entryDraft} />
        <div className="grid-2">
          <Field label="Repeats">
            <select value={frequency} onChange={e => setFrequency(e.target.value as Frequency)}>
              {FREQUENCIES.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
            </select>
          </Field>
          <Field label="Starting"><input type="date" required value={startDate} onChange={e => setStartDate(e.target.value)} /></Field>
        </div>
        {!rule && startDate < today && <p className="warning">Past occurrences since {formatDate(startDate)} will be added.</p>}
        <div className="row between">
          {rule ? (
            <div className="row">
              <button type="button" className="button danger" onClick={destroy}><Trash2 size={16} /> {confirming ? 'Confirm' : 'Delete'}</button>
              <button type="button" className="button" disabled={!entry || busy} onClick={() => persist(!rule.active)}>
                {rule.active ? <><Pause size={16} /> Pause</> : <><Play size={16} /> Resume</>}
              </button>
            </div>
          ) : <span />}
          <button className="button primary" disabled={!entry || busy}>Save</button>
        </div>
      </form>
    </Modal>
  );
}
