import { FormEvent, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { newItem, useStore } from '../data/store';
import { formatMonth } from '../lib/dates';
import { formatMoney, parseNumber, toInput, toMinor } from '../lib/money';
import { monthlyNeed } from '../lib/stats';
import type { Goal } from '../lib/types';
import { Progress } from './charts';
import { Empty, Field, Modal } from './controls';

export function Goals() {
  const { data, baseCurrency, today } = useStore();
  const [editing, setEditing] = useState<Goal | 'new' | null>(null);
  const [adding, setAdding] = useState<Goal | null>(null);
  const goals = [...data.goals].sort((a, b) => a.targetDate.localeCompare(b.targetDate));

  const status = (goal: Goal) => {
    const by = `${formatMonth(goal.targetDate)} ${goal.targetDate.slice(0, 4)}`;
    if (goal.saved >= goal.target) return 'Reached';
    if (goal.targetDate < today) return `Past ${by}`;
    return `${formatMoney(monthlyNeed(goal, today), baseCurrency)} a month until ${by}`;
  };

  return (
    <>
      {!goals.length && <Empty title="No goals yet" />}
      <ul className="ranked">
        {goals.map(goal => (
          <li key={goal.id}>
            <div className="row between">
              <button type="button" className="link truncate" onClick={() => setEditing(goal)}>{goal.name}</button>
              <button type="button" className="more" aria-label={`Add money to ${goal.name}`} onClick={() => setAdding(goal)}>Add money</button>
            </div>
            <Progress ratio={Math.min(goal.saved / goal.target, 1)} />
            <span className="money">{formatMoney(goal.saved, baseCurrency)} <small>of {formatMoney(goal.target, baseCurrency)}</small></span>
            <small>{status(goal)}</small>
          </li>
        ))}
      </ul>
      <button type="button" className="more" onClick={() => setEditing('new')}><Plus size={14} /> New goal</button>
      {editing && <GoalDialog goal={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
      {adding && <AddMoneyDialog goal={adding} onClose={() => setAdding(null)} />}
    </>
  );
}

function AddMoneyDialog({ goal, onClose }: { goal: Goal; onClose: () => void }) {
  const { baseCurrency, save } = useStore();
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const added = toMinor(parseNumber(amount), baseCurrency);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!(added > 0)) return;
    setBusy(true);
    const ok = await save('goal', { ...goal, saved: goal.saved + added } as Goal, 'Saved');
    setBusy(false);
    if (ok) onClose();
  }

  return (
    <Modal title={`Add to ${goal.name}`} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <Field label={`Amount (${baseCurrency})`}>
          <input className="amount-input" inputMode="decimal" placeholder="0.00" autoFocus required value={amount} onChange={e => setAmount(e.target.value)} />
        </Field>
        <button className="button primary" disabled={!(added > 0) || busy}>Add money</button>
      </form>
    </Modal>
  );
}

function GoalDialog({ goal, onClose }: { goal?: Goal; onClose: () => void }) {
  const { baseCurrency, save, remove, today } = useStore();
  const [name, setName] = useState(goal?.name ?? '');
  const [target, setTarget] = useState(goal ? toInput(goal.target, baseCurrency) : '');
  const [saved, setSaved] = useState(goal ? toInput(goal.saved, baseCurrency) : '');
  const [targetDate, setTargetDate] = useState(goal?.targetDate ?? '');
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const targetAmount = toMinor(parseNumber(target), baseCurrency);
  const savedAmount = saved.trim() ? toMinor(parseNumber(saved), baseCurrency) : 0;
  const valid = !!name.trim() && targetAmount > 0 && savedAmount >= 0 && !!targetDate;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!valid) return;
    setBusy(true);
    const item = { ...(goal ?? newItem()), name: name.trim(), target: targetAmount, saved: savedAmount, targetDate };
    const ok = await save('goal', item as Goal, 'Saved');
    setBusy(false);
    if (ok) onClose();
  }

  async function destroy() {
    if (!confirming) return setConfirming(true);
    if (await remove('goal', goal!.id, 'Deleted')) onClose();
  }

  return (
    <Modal title={goal ? 'Edit goal' : 'New goal'} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <Field label="Name"><input value={name} maxLength={60} required autoFocus placeholder="Name your goal" onChange={e => setName(e.target.value)} /></Field>
        <Field label={`Target (${baseCurrency})`}><input inputMode="decimal" required value={target} onChange={e => setTarget(e.target.value)} /></Field>
        <Field label="Saved so far"><input inputMode="decimal" placeholder="0" value={saved} onChange={e => setSaved(e.target.value)} /></Field>
        <Field label="Target date"><input type="date" required min={goal ? undefined : today} value={targetDate} onChange={e => setTargetDate(e.target.value)} /></Field>
        <div className="row between">
          {goal ? (
            <button type="button" className="button danger" onClick={destroy}>
              <Trash2 size={16} /> {confirming ? 'Confirm delete' : 'Delete'}
            </button>
          ) : <span />}
          <button className="button primary" disabled={!valid || busy}>Save</button>
        </div>
      </form>
    </Modal>
  );
}
