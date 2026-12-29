import { ChangeEvent, useState } from 'react';
import { FileUp } from 'lucide-react';
import { newItem, useStore } from '../data/store';
import { DateOrder, FIELDS, Field as CsvField, ImportRow, Mapping, guessMapping, parseCsv, toImportRow } from '../lib/csv';
import { ulid } from '../lib/id';
import { findDuplicate } from '../lib/stats';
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
  const [dateOrder, setDateOrder] = useState<DateOrder>('mdy');
  const [defaultType, setDefaultType] = useState<EntryType>('expense');
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [busy, setBusy] = useState(false);
  const [header = [], ...body] = rows;

  async function read(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const parsed = parseCsv(await file.text());
    setRows(parsed);
    setMapping(guessMapping(parsed[0] ?? []));
  }

  const results = body.map(cells => toImportRow(cells, { mapping, baseCurrency, dateOrder, defaultType }));
  const valid = results.filter((r): r is ImportRow => typeof r !== 'string');
  const errors = results.flatMap((r, i) => typeof r === 'string' ? [`Row ${i + 2}: ${r}`] : []);
  const ids = new Set(data.transactions.map(t => t.id));
  const isDuplicate = (r: ImportRow) => (r.id && ids.has(r.id)) || !!findDuplicate(data.transactions, { ...r, categoryId: '' });
  const duplicates = valid.filter(isDuplicate);
  const selected = skipDuplicates ? valid.filter(r => !isDuplicate(r)) : valid.filter(r => !r.id || !ids.has(r.id));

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
    notify(`Imported ${created} ${created === 1 ? 'transaction' : 'transactions'}`);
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
            {!!errors.length && (
              <details className="warning">
                <summary>{errors.length} {errors.length === 1 ? 'row' : 'rows'} will be skipped</summary>
                <ul>{errors.slice(0, 50).map(e => <li key={e}>{e}</li>)}</ul>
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
