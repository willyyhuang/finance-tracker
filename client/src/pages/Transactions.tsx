import { useState } from 'react';
import { Download, ListChecks, Pencil, Search, Upload } from 'lucide-react';
import { useStore } from '../data/store';
import { exportCsv } from '../lib/csv';
import { formatMoney } from '../lib/money';
import { newestFirst, totalCashback, totals } from '../lib/stats';
import type { EntryType, Transaction } from '../lib/types';
import { BulkEditDialog } from '../ui/BulkEditDialog';
import { Empty, Modal, PageHeader, Segmented } from '../ui/controls';
import { download } from '../ui/download';
import { TransactionForm } from '../ui/TransactionForm';
import { TransactionList, monthHeading } from '../ui/TransactionList';
import { ImportDialog } from './ImportDialog';

const PAGE = 200;

export function Transactions() {
  const { data, baseCurrency, today } = useStore();
  const [search, setSearch] = useState('');
  const [type, setType] = useState<EntryType | 'all'>('all');
  const [category, setCategory] = useState('');
  const [year, setYear] = useState('');
  const [month, setMonth] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [selected, setSelected] = useState<Transaction | null>(null);
  const [importing, setImporting] = useState(false);
  const [checked, setChecked] = useState<Set<string> | null>(null);
  const [bulkEditing, setBulkEditing] = useState(false);

  const names = new Map(data.categories.map(c => [c.id, c.name]));
  const needle = search.trim().toLowerCase();
  const dates = data.transactions.map(t => t.date);
  const years = [...new Set([...dates.map(d => d.slice(0, 4)), ...(year ? [year] : [])])].sort().reverse();
  const allMonths = [...new Set([...dates.map(d => d.slice(0, 7)), ...(month ? [month] : [])])]
    .filter(m => m.startsWith(year)).sort().reverse();
  const matches = data.transactions.filter(t =>
    (type === 'all' || t.type === type)
    && (!category || t.categoryId === category)
    && t.date.startsWith(month || year)
    && (!needle || `${t.source ?? ''} ${t.note ?? ''} ${names.get(t.categoryId) ?? ''}`.toLowerCase().includes(needle)))
    .sort(newestFirst);
  const shown = matches.slice(0, limit);
  const months = [...new Set(shown.map(t => t.date.slice(0, 7)))];
  const { income, expense } = totals(matches);
  const cashback = totalCashback(matches);
  const picked = matches.filter(t => checked?.has(t.id));

  const toggle = (ids: string[]) => setChecked(current => {
    const next = new Set(current);
    const remove = ids.every(id => next.has(id));
    for (const id of ids) remove ? next.delete(id) : next.add(id);
    return next;
  });

  function finishBulkEdit(failedIds: string[]) {
    setBulkEditing(false);
    setChecked(failedIds.length ? new Set(failedIds) : null);
  }

  return (
    <>
      <PageHeader title="Transactions">
        <button className="button" disabled={!data.transactions.length} onClick={() => setChecked(checked ? null : new Set())}>
          <ListChecks size={16} /> {checked ? 'Cancel' : 'Select'}
        </button>
        <button className="button" onClick={() => setImporting(true)}><Upload size={16} /> Import</button>
        <button className="button" disabled={!data.transactions.length}
          onClick={() => download(`transactions-${today}.csv`, exportCsv([...matches], data.categories, baseCurrency), 'text/csv')}>
          <Download size={16} /> Export
        </button>
      </PageHeader>

      <div className="filters">
        <div className="search"><Search size={16} /><input type="search" placeholder="Search" aria-label="Search" value={search} onChange={e => setSearch(e.target.value)} /></div>
        <Segmented label="Type" value={type} options={[['all', 'All'], ['expense', 'Expenses'], ['income', 'Income']]} onChange={setType} />
        <select aria-label="Category filter" value={category} onChange={e => setCategory(e.target.value)}>
          <option value="">All categories</option>
          {data.categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select aria-label="Year filter" value={year} onChange={e => { setYear(e.target.value); setMonth(''); }}>
          <option value="">All years</option>
          {years.map(y => <option key={y}>{y}</option>)}
        </select>
        <select aria-label="Month filter" value={month} onChange={e => setMonth(e.target.value)}>
          <option value="">All months</option>
          {allMonths.map(m => <option key={m} value={m}>{monthHeading(m)}</option>)}
        </select>
      </div>

      <p className="summary-line">
        {matches.length} {matches.length === 1 ? 'entry' : 'entries'} · <span className="positive">+{formatMoney(income, baseCurrency)}</span> · −{formatMoney(expense, baseCurrency)}
        {!!cashback && <> · <span className="positive">{formatMoney(cashback, baseCurrency)} cashback</span></>}
      </p>

      {!matches.length && (
        <div className="card">
          <Empty title={data.transactions.length ? 'No matches' : 'No transactions yet'}>
            <span>{data.transactions.length ? 'Try a different filter.' : 'Press N to add one, or import a CSV.'}</span>
          </Empty>
        </div>
      )}
      {months.map(m => {
        const inMonth = shown.filter(t => t.date.startsWith(m));
        return (
          <section key={m} className="month">
            <div className="row between">
              <h2>{monthHeading(m)}</h2>
              {checked && <button type="button" className="more" onClick={() => toggle(inMonth.map(t => t.id))}>
                {inMonth.every(t => checked.has(t.id)) ? 'Clear month' : 'Select month'}
              </button>}
            </div>
            <div className="card flush">
              <TransactionList transactions={inMonth} checked={checked ?? undefined}
                onSelect={checked ? t => toggle([t.id]) : setSelected} />
            </div>
          </section>
        );
      })}
      {matches.length > limit && <button className="button center" onClick={() => setLimit(limit + PAGE)}>Show more</button>}

      {checked && (
        <div className="select-bar" role="toolbar" aria-label="Selection">
          <strong>{picked.length} selected</strong>
          <button type="button" className="more" disabled={!matches.length} onClick={() => setChecked(new Set(picked.length === matches.length ? [] : matches.map(t => t.id)))}>
            {picked.length && picked.length === matches.length ? 'Clear' : `Select all ${matches.length}`}
          </button>
          <button type="button" className="button primary" disabled={!picked.length} onClick={() => setBulkEditing(true)}>
            <Pencil size={15} /> Edit
          </button>
        </div>
      )}
      {bulkEditing && <BulkEditDialog transactions={picked} onDone={finishBulkEdit} onClose={() => setBulkEditing(false)} />}

      {selected && (
        <Modal title="Edit transaction" onClose={() => setSelected(null)}>
          <TransactionForm transaction={selected} onDone={() => setSelected(null)} />
        </Modal>
      )}
      {importing && <ImportDialog onClose={() => setImporting(false)} />}
    </>
  );
}
