import { useDeferredValue, useMemo, useState } from 'react';
import { Download, ListChecks, Pencil, Search, Trash2, TriangleAlert, Upload } from 'lucide-react';
import { useStore } from '../data/store';
import { SORT_OPTIONS, SortKey, compareBy, matchesSearch, sortsByDate } from '../lib/browse';
import { exportCsv } from '../lib/csv';
import { merchantsOf, similarGroups } from '../lib/merchants';
import { formatMoney } from '../lib/money';
import { isIncomplete } from '../lib/review';
import { totalCashback, totals } from '../lib/stats';
import type { EntryType, Transaction } from '../lib/types';
import { BulkDeleteDialog } from '../ui/BulkDeleteDialog';
import { BulkEditDialog } from '../ui/BulkEditDialog';
import { Empty, Modal, PageHeader, Segmented } from '../ui/controls';
import { download } from '../ui/download';
import { MerchantReview } from '../ui/MerchantReview';
import { SearchSelect } from '../ui/SearchSelect';
import { TransactionForm } from '../ui/TransactionForm';
import { TransactionList, monthHeading } from '../ui/TransactionList';
import { ImportDialog } from './ImportDialog';

const PAGE = 200;
const FIX = 'fix';
const SORTED = 'sorted';

export function Transactions({ initialCategory = '' }: { initialCategory?: string }) {
  const { data, baseCurrency, today } = useStore();
  const [search, setSearch] = useState('');
  const [type, setType] = useState<EntryType | 'all'>('all');
  const [category, setCategory] = useState(initialCategory);
  const [year, setYear] = useState('');
  const [month, setMonth] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [selected, setSelected] = useState<Transaction | null>(null);
  const [importing, setImporting] = useState(false);
  const [checked, setChecked] = useState<Set<string> | null>(null);
  const [bulkEditing, setBulkEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [sort, setSort] = useState<SortKey>('newest');
  const [reviewing, setReviewing] = useState(false);

  const lookAlikes = useMemo(
    () => similarGroups(merchantsOf([...data.transactions, ...data.incomplete]), data.settings?.distinctMerchants),
    [data],
  );
  const query = useDeferredValue(search);
  const names = new Map(data.categories.map(c => [c.id, c.name]));
  const all = [...data.transactions, ...data.incomplete];
  const dates = all.map(t => t.date).filter(Boolean);
  const years = [...new Set([...dates.map(d => d.slice(0, 4)), ...(year ? [year] : [])])].sort().reverse();
  const allMonths = [...new Set([...dates.map(d => d.slice(0, 7)), ...(month ? [month] : [])])]
    .filter(m => m.startsWith(year)).sort().reverse();
  const compare = compareBy(sort, id => names.get(id) ?? '');
  const matches = all.filter(t =>
    (type === 'all' || t.type === type)
    && (!category || t.categoryId === category)
    && t.date.startsWith(month || year)
    && matchesSearch(t, query, category ? undefined : names.get(t.categoryId)))
    .sort((a, b) => Number(!!b.missing) - Number(!!a.missing) || compare(a, b));
  const shown = matches.slice(0, limit);
  const groupOf = (t: Transaction) => t.missing ? FIX : sortsByDate(sort) ? t.date.slice(0, 7) : SORTED;
  const headingOf = (group: string) => group === SORTED ? SORT_OPTIONS.find(([key]) => key === sort)![1] : monthHeading(group);
  const groups = [...new Set(shown.map(groupOf))];
  const complete = matches.filter(t => !isIncomplete(t));
  const { income, expense } = totals(complete);
  const cashback = totalCashback(complete);
  const categoryOptions = [...data.categories].sort((a, b) => a.name.localeCompare(b.name))
    .map(c => ({ id: c.id, label: c.name, color: c.color, hint: c.type === 'income' ? 'Income' : undefined }));
  const picked = matches.filter(t => checked?.has(t.id));

  const toggle = (ids: string[]) => setChecked(current => {
    const next = new Set(current);
    const remove = ids.every(id => next.has(id));
    for (const id of ids) {
      if (remove) next.delete(id);
      else next.add(id);
    }
    return next;
  });

  function finishBulk(failedIds: string[]) {
    setBulkEditing(false);
    setDeleting(false);
    setChecked(failedIds.length ? new Set(failedIds) : null);
  }

  return (
    <>
      <div className="sticky-head">
      <PageHeader title="Transactions">
        <button className="button" disabled={!all.length} onClick={() => setChecked(checked ? null : new Set())}>
          <ListChecks size={16} /> {checked ? 'Cancel' : 'Select'}
        </button>
        <button className="button" onClick={() => setImporting(true)}><Upload size={16} /> Import</button>
        <button className="button" disabled={!all.length}
          onClick={() => download(`transactions-${today}.csv`, exportCsv([...matches], data.categories, baseCurrency), 'text/csv')}>
          <Download size={16} /> Export
        </button>
      </PageHeader>

      <div className="filters">
        <div className="search"><Search size={16} /><input type="search" placeholder="Search" aria-label="Search" value={search} onChange={e => setSearch(e.target.value)} /></div>
        <Segmented label="Type" value={type} options={[['all', 'All'], ['expense', 'Expenses'], ['income', 'Income']]} onChange={setType} />
        <SearchSelect label="Category filter" allLabel="All categories" options={categoryOptions} value={category} onChange={setCategory} />
        <select aria-label="Year filter" value={year} onChange={e => { setYear(e.target.value); setMonth(''); }}>
          <option value="">All years</option>
          {years.map(y => <option key={y}>{y}</option>)}
        </select>
        <select aria-label="Month filter" value={month} onChange={e => setMonth(e.target.value)}>
          <option value="">All months</option>
          {allMonths.map(m => <option key={m} value={m}>{monthHeading(m)}</option>)}
        </select>
        <select aria-label="Sort by" value={sort} onChange={e => setSort(e.target.value as SortKey)}>
          {SORT_OPTIONS.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
        </select>
      </div>

      <p className="summary-line">
        {matches.length} {matches.length === 1 ? 'entry' : 'entries'} · <span className="positive">+{formatMoney(income, baseCurrency)}</span> · −{formatMoney(expense, baseCurrency)}
        {!!cashback && <> · <span className="positive">{formatMoney(cashback, baseCurrency)} cashback</span></>}
      </p>
      </div>

      {!!lookAlikes.length && (
        <button type="button" className="notice" onClick={() => setReviewing(true)}>
          <TriangleAlert size={15} /> {lookAlikes.length} {lookAlikes.length === 1 ? 'set of merchant names looks' : 'sets of merchant names look'} alike. Review
        </button>
      )}

      {!matches.length && (
        <div className="card">
          <Empty title={all.length ? 'No matches' : 'No transactions yet'}>
            <span>{all.length ? 'Try a different filter.' : 'Press N to add one, or import a CSV.'}</span>
          </Empty>
        </div>
      )}
      {groups.map(group => {
        const rows = shown.filter(t => groupOf(t) === group);
        return (
          <section key={group} className="month">
            <div className="row between">
              <h2 className={group === FIX ? 'flag' : undefined}>{group === FIX ? `Needs fixing (${rows.length})` : headingOf(group)}</h2>
              {checked && <button type="button" className="more" onClick={() => toggle(rows.map(t => t.id))}>
                {rows.every(t => checked.has(t.id)) ? 'Clear group' : 'Select group'}
              </button>}
            </div>
            <div className="card flush">
              <TransactionList transactions={rows} checked={checked ?? undefined} fullDate={group === SORTED}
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
          <button type="button" className="button danger" disabled={!picked.length} onClick={() => setDeleting(true)}>
            <Trash2 size={15} /> Delete
          </button>
        </div>
      )}
      {bulkEditing && <BulkEditDialog transactions={picked} onDone={finishBulk} onClose={() => setBulkEditing(false)} />}
      {deleting && <BulkDeleteDialog transactions={picked} onDone={finishBulk} onClose={() => setDeleting(false)} />}
      {reviewing && <MerchantReview groups={lookAlikes} onClose={() => setReviewing(false)} />}

      {selected && (
        <Modal title="Edit transaction" onClose={() => setSelected(null)}>
          <TransactionForm transaction={selected} onDone={() => setSelected(null)} />
        </Modal>
      )}
      {importing && <ImportDialog onClose={() => setImporting(false)} />}
    </>
  );
}
