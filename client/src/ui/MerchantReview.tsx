import { FormEvent, useState } from 'react';
import { useStore } from '../data/store';
import { Merchant, signatureOf } from '../lib/merchants';
import type { Recurring, Settings } from '../lib/types';
import { Modal } from './controls';

const MAX_DISMISSED = 200;

export function MerchantReview({ groups, onClose }: { groups: Merchant[][]; onClose: () => void }) {
  return (
    <Modal title="Similar merchants" onClose={onClose}>
      {!groups.length && <p className="muted">All merchant names are sorted out.</p>}
      {!!groups.length && <p className="muted">Pick one name to merge them, or keep them separate.</p>}
      {groups.map(group => <MerchantGroup key={signatureOf(group)} group={group} />)}
    </Modal>
  );
}

function MerchantGroup({ group }: { group: Merchant[] }) {
  const { data, saveTransactions, save } = useStore();
  const [name, setName] = useState(group[0].name);
  const [busy, setBusy] = useState(false);
  const variants = new Set(group.map(m => m.name));
  const needsRename = (source?: string) => !!source && variants.has(source.trim()) && source !== name.trim();

  async function merge(e: FormEvent) {
    e.preventDefault();
    const source = name.trim();
    if (!source) return;
    setBusy(true);
    for (const rule of data.recurring.filter(r => needsRename(r.source))) await save('recurring', { ...rule, source } as Recurring);
    const rows = [...data.transactions, ...data.incomplete].filter(t => needsRename(t.source));
    await saveTransactions(rows.map(t => ({ ...t, source })), () => {});
    setBusy(false);
  }

  async function keepSeparate() {
    setBusy(true);
    const distinctMerchants = [...data.settings!.distinctMerchants ?? [], signatureOf(group)].slice(-MAX_DISMISSED);
    await save('settings', { ...data.settings!, distinctMerchants } as Settings);
    setBusy(false);
  }

  return (
    <form className="merchant-group" onSubmit={merge}>
      <div className="row">
        {group.map(m => (
          <button type="button" key={m.name} className="chip" aria-pressed={m.name === name} onClick={() => setName(m.name)}>
            {m.name} <small>×{m.count}</small>
          </button>
        ))}
      </div>
      <input aria-label="Merged name" maxLength={200} required value={name} onChange={e => setName(e.target.value)} />
      <div className="row between">
        <button type="button" className="button" disabled={busy} onClick={keepSeparate}>Keep separate</button>
        <button className="button primary" disabled={busy || !name.trim()}>{busy ? 'Saving…' : 'Merge'}</button>
      </div>
    </form>
  );
}
