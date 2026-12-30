import { ChangeEvent, useState } from 'react';
import { FileUp } from 'lucide-react';
import { newItem, useStore } from '../data/store';
import { DateOrder, FIELDS, Field as CsvField, ImportRow, Mapping, guessMapping, parseCsv, toImportRow } from '../lib/csv';
import { ulid } from '../lib/id';
import { describeMissing, isIncomplete, stillMissing } from '../lib/review';
import { findDuplicate, lastAtMerchant } from '../lib/stats';
import type { Category, EntryType, Transaction } from '../lib/types';
import { Field, Modal, Segmented, TYPE_OPTIONS } from '../ui/controls';

const LABELS: Record<CsvField, string> = {
  date: 'Date', type: 'Type', amount: 'Amount', currency: 'Currency', baseAmount: 'Base amount',
  category: 'Category', source: 'Merchant / payer', note: 'Note', cashbackRate: 'Cashback %', id: 'ID',
};
const COLORS = ['#6366f1', '#0ea5e9', '#22a06b', '#f2994a', '#ec4899', '#8b5cf6', '#eab308', '#14b8a6'];
const key = (type: EntryType, name: string) => `${type}:${name.toLowerCase()}`;

export function ImportDialog({ onClose }: { onClose: () => void }) {
  const { data, baseCurrency, save, importTransactions, notify } = useStore();
  const [rows, setRows] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<Mapping>({});
  const [dateOrder, setDateOrder] = useState<DateOrder>(data.settings?.dateFormat?.startsWith('dmy') ? 'dmy' : 'mdy');
  const [defaultType, setDefaultType] = useState<EntryType>('expense');
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [busy, setBusy] = useState(false);
  const [header = [], ...body] = rows;

  function fillCategory(row: ImportRow): ImportRow {
    if (!row.missing?.includes('category')) return row;
    const match = lastAtMerchant(data.transactions, row.source ?? '', row.type);
    const category = data.categories.find(c => c.id === match?.categoryId);
    return category ? { ...row, category: category.name, missing: stillMissing(row.missing, { categoryId: category.id }) } : row;
  }

  async function read(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const parsed = parseCsv(await file.text());
    setRows(parsed);
    setMapping(guessMapping(parsed[0] ?? []));
  }

  const results = body.map(cells => fillCategory(toImportRow(cells, { mapping, baseCurrency, dateOrder, defaultType })));
  const ids = new Set([...data.transactions, ...data.incomplete].map(t => t.id));
  const isDuplicate = (r: ImportRow) => (!!r.id && ids.has(r.id))
    || (!isIncomplete(r) && !!findDuplicate(data.transactions, { ...r, categoryId: '' }));
  const duplicates = results.filter(isDuplicate);
  const selected = skipDuplicates ? results.filter(r => !isDuplicate(r)) : results.filter(r => !r.id || !ids.has(r.id));
  const flagged = selected.filter(r => r.missing);
  const problems = results.flatMap((r, i) => r.missing && selected.includes(r) ? [`Row ${i + 2}: ${describeMissing(r.missing)}`] : []);

  async function createCategories() {
    const known = new Map(data.categories.map(c => [key(c.type, c.name), c.id]));
    for (const row of selected) {
      const k = key(row.type, row.category);
      if (known.has(k)) continue;
      const item = { ...newItem(), name: row.category, type: row.type, color: COLORS[known.size % COLORS.length], archived: false };
      if (!await save('category', item as Category)) return;
      known.set(k, item.id);
    }
    return known;
  }

  async function run() {
    setBusy(true);
    const categories = await createCategories();
    const created = categories && await importTransactions(selected.map(({ category, id, ...row }) =>
      ({ ...row, id: id ?? ulid(), categoryId: categories.get(key(row.type, category))! } as Transaction)));
    setBusy(false);
    if (created === undefined) return;
    notify(`Imported ${created} ${created === 1 ? 'transaction' : 'transactions'}${flagged.length ? `. ${flagged.length} to fix` : ''}`);
    onClose();
  }

  return (
    <Modal title="Import CSV" onClose={onClose}>
      <div className="stack">
        <label className="dropzone">
          <FileUp size={22} />
          <span>{rows.length ? `${body.length} rows loaded. Choose another file` : 'Choose a CSV file (Notion exports work)'}</span>
          <input type="file" accept=".csv,text/csv" onChange={read} />
        </label>
        {!!rows.length && (
          <>
            <div className="grid-2">
              {FIELDS.filter(f => f !== 'id').map(field => (
                <Field key={field} label={LABELS[field]}>
                  <select value={mapping[field] ?? ''} onChange={e => setMapping({ ...mapping, [field]: e.target.value === '' ? undefined : +e.target.value })}>
                    <option value="">Not in file</option>
                    {header.map((h, i) => <option key={i} value={i}>{h}</option>)}
                  </select>
                </Field>
              ))}
              <Field label="Numeric date order">
                <select value={dateOrder} onChange={e => setDateOrder(e.target.value as DateOrder)}>
                  <option value="mdy">Month / day / year</option>
                  <option value="dmy">Day / month / year</option>
                </select>
              </Field>
            </div>
            <div className="row between">
              <span className="muted">Rows without a type</span>
              <Segmented label="Default type" value={defaultType} options={TYPE_OPTIONS} onChange={setDefaultType} />
            </div>
            {!!duplicates.length && (
              <label className="check">
                <input type="checkbox" checked={skipDuplicates} onChange={e => setSkipDuplicates(e.target.checked)} />
                Skip {duplicates.length} likely duplicates
              </label>
            )}
            {!!problems.length && (
              <details className="warning">
                <summary>{problems.length} {problems.length === 1 ? 'row' : 'rows'} will be flagged for fixing</summary>
                <ul>{problems.slice(0, 50).map(e => <li key={e}>{e}</li>)}</ul>
              </details>
            )}
          </>
        )}
        <button className="button primary" disabled={!selected.length || busy} onClick={run}>
          {busy ? 'Importing…' : `Import ${selected.length || ''}`}
        </button>
      </div>
    </Modal>
  );
}
