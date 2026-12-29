import { FormEvent, useState } from 'react';
import { Archive, ArchiveRestore, ArrowRight, Plus, Trash2 } from 'lucide-react';
import { newItem, useStore } from '../data/store';
import { formatMoney, parseNumber, toInput, toMinor } from '../lib/money';
import type { Budget, Category, EntryType } from '../lib/types';
import { Dot, Field, Modal, PALETTE, PageHeader, Segmented, TYPE_OPTIONS } from '../ui/controls';

export function Categories() {
  const { data, baseCurrency } = useStore();
  const [type, setType] = useState<EntryType>('expense');
  const [editing, setEditing] = useState<Category | 'new' | null>(null);
  const categories = data.categories.filter(c => c.type === type)
    .sort((a, b) => Number(a.archived) - Number(b.archived) || a.name.localeCompare(b.name));
  const budgets = new Map(data.budgets.map(b => [b.id, b]));
  const counts = new Map<string, number>();
  for (const t of [...data.transactions, ...data.incomplete]) counts.set(t.categoryId, (counts.get(t.categoryId) ?? 0) + 1);
  return (
    <>
      <PageHeader title="Categories">
        <Segmented label="Type" value={type} options={TYPE_OPTIONS} onChange={setType} />
        <button className="button primary" onClick={() => setEditing('new')}><Plus size={16} /> New</button>
      </PageHeader>
      <div className="card flush">
        <ul className="list">
          {categories.map(c => (
            <li key={c.id} className="category-row">
              <button className={`list-row ${c.archived ? 'faded' : ''}`} onClick={() => setEditing(c)}>
                <Dot color={c.color} />
                <span className="list-main"><span className="truncate">{c.name}</span></span>
                <small>
                  {c.archived ? 'Archived' : budgets.has(c.id) ? `${formatMoney(budgets.get(c.id)!.amount, baseCurrency)} / month` : ''}
                </small>
              </button>
              <a className="view-link" href={`#/transactions?category=${c.id}`} aria-label={`View ${c.name} transactions`} title="View transactions">
                {counts.get(c.id) ?? 0} <ArrowRight size={15} />
              </a>
            </li>
          ))}
        </ul>
      </div>
      {editing && <CategoryDialog category={editing === 'new' ? undefined : editing} type={type} onClose={() => setEditing(null)} />}
    </>
  );
}

function CategoryDialog({ category, type, onClose }: { category?: Category; type: EntryType; onClose: () => void }) {
  const { data, baseCurrency, save, remove } = useStore();
  const budget = data.budgets.find(b => b.id === category?.id);
  const [name, setName] = useState(category?.name ?? '');
  const [color, setColor] = useState(category?.color ?? PALETTE[0]);
  const [limit, setLimit] = useState(budget ? toInput(budget.amount, baseCurrency) : '');
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const used = !!category && [...data.transactions, ...data.incomplete, ...data.recurring].some(e => e.categoryId === category.id);

  async function destroy() {
    if (!confirming) return setConfirming(true);
    setBusy(true);
    const ok = await remove('category', category!.id, 'Deleted')
      && (!budget || await remove('budget', budget.id));
    setBusy(false);
    if (ok) onClose();
  }

  async function persist(archived: boolean) {
    setBusy(true);
    const item = { ...(category ?? { ...newItem(), type }), name: name.trim(), color, archived } as Category;
    const amount = toMinor(parseNumber(limit), baseCurrency);
    let ok = await save('category', item, 'Saved');
    if (ok && item.type === 'expense') {
      if (amount > 0) ok = await save('budget', { ...(budget ?? { id: item.id, version: 0 }), amount } as Budget);
      else if (budget) ok = await remove('budget', budget.id);
    }
    setBusy(false);
    if (ok) onClose();
  }

  const submit = (e: FormEvent) => { e.preventDefault(); if (name.trim()) persist(category?.archived ?? false); };

  return (
    <Modal title={category ? 'Edit category' : 'New category'} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <Field label="Name"><input value={name} maxLength={60} required autoFocus onChange={e => setName(e.target.value)} /></Field>
        <div className="swatches" role="group" aria-label="Color">
          {PALETTE.map(p => (
            <button type="button" key={p} aria-pressed={p === color} aria-label={p} onClick={() => setColor(p)}><Dot color={p} /></button>
          ))}
        </div>
        {(category?.type ?? type) === 'expense' && (
          <Field label={`Monthly budget (${baseCurrency})`}>
            <input inputMode="decimal" placeholder="No limit" value={limit} onChange={e => setLimit(e.target.value)} />
          </Field>
        )}
        <div className="row between">
          {category ? (
            <div className="row">
              {!used && (
                <button type="button" className="button danger" disabled={busy} onClick={destroy}>
                  <Trash2 size={16} /> {confirming ? 'Confirm delete' : 'Delete'}
                </button>
              )}
              {(used || category.archived) && (
                <button type="button" className="button" disabled={busy} onClick={() => persist(!category.archived)}>
                  {category.archived ? <><ArchiveRestore size={16} /> Restore</> : <><Archive size={16} /> Archive</>}
                </button>
              )}
            </div>
          ) : <span />}
          <button className="button primary" disabled={busy}>Save</button>
        </div>
      </form>
    </Modal>
  );
}
