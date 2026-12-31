import { ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { addDays, firstOccurrenceFrom, setDateFormat, today } from '../lib/dates';
import { ulid } from '../lib/id';
import { isIncomplete } from '../lib/review';
import type { Api, Category, Data, Kind, RawItem, Recurring, Settings, Transaction } from '../lib/types';

const KEY = ['items'];
const PREFIXES: Record<Kind, string> = {
  tx: 'TX#', category: 'CAT#', recurring: 'REC#', budget: 'BUD#', goal: 'GOAL#', settings: 'SETTINGS', dashboard: 'DASHBOARD',
};
const IMPORT_BATCH = 100;
const EDIT_BATCH = 10;
const EDIT_BATCH_MS = 600;

export function toData(items: RawItem[]): Data {
  const of = <T,>(kind: Kind) => items.filter(i => i.SK.startsWith(PREFIXES[kind])) as unknown as T[];
  const transactions = of<Transaction>('tx');
  return {
    transactions: transactions.filter(t => !isIncomplete(t)), incomplete: transactions.filter(isIncomplete),
    categories: of('category'), recurring: of('recurring'), budgets: of('budget'), goals: of('goal'),
    settings: of<Data['settings']>('settings')[0], dashboard: of<Data['dashboard']>('dashboard')[0],
  };
}

const DEFAULT_CATEGORIES: [string, Category['type'], string][] = [
  ['Groceries', 'expense', '#22a06b'], ['Dining', 'expense', '#f2994a'], ['Housing', 'expense', '#6366f1'],
  ['Transport', 'expense', '#0ea5e9'], ['Utilities', 'expense', '#eab308'], ['Health', 'expense', '#ef4444'],
  ['Shopping', 'expense', '#ec4899'], ['Entertainment', 'expense', '#8b5cf6'], ['Other', 'expense', '#94a3b8'],
  ['Salary', 'income', '#10b981'], ['Other income', 'income', '#14b8a6'],
];

export const newItem = () => ({ id: ulid(), version: 0 });

interface Toast { id: number; text: string; isError: boolean }

function useStoreValue(api: Api) {
  const client = useQueryClient();
  const query = useQuery({ queryKey: KEY, queryFn: api.list });
  const isAdmin = useQuery({ queryKey: ['admin'], queryFn: api.isAdmin }).data ?? false;
  const data = useMemo(() => toData(query.data ?? []), [query.data]);
  setDateFormat(data.settings?.dateFormat);
  const [toasts, setToasts] = useState<Toast[]>([]);

  const notify = useCallback((text: string, isError = false) => {
    const id = Date.now() + Math.random();
    setToasts(list => [...list, { id, text, isError }]);
    setTimeout(() => setToasts(list => list.filter(t => t.id !== id)), isError ? 6000 : 2500);
  }, []);

  const merge = useCallback((items: RawItem[], removed: string[] = []) => client.setQueryData<RawItem[]>(KEY, old => {
    const next = new Map((old ?? []).map(i => [i.SK, i]));
    for (const key of removed) next.delete(key);
    for (const item of items) next.set(item.SK, item);
    return [...next.values()];
  }), [client]);

  const attempt = useCallback(async <T,>(action: () => Promise<T>) => {
    try { return await action(); }
    catch (e) {
      notify(navigator.onLine ? (e as Error).message : 'You are offline. Changes need a connection.', true);
      await client.invalidateQueries({ queryKey: KEY });
      return undefined;
    }
  }, [client, notify]);

  const save = useCallback(async (kind: Kind, item: { id: string }, message?: string) => {
    const saved = await attempt(() => api.put(kind, item));
    if (!saved) return false;
    merge([saved]);
    if (message) notify(message);
    return true;
  }, [api, attempt, merge, notify]);

  const remove = useCallback(async (kind: Kind, id: string, message?: string) => {
    const done = await attempt(async () => { await api.remove(kind, id); return true; });
    if (!done) return false;
    merge([], [`${PREFIXES[kind]}${id}`]);
    if (message) notify(message);
    return true;
  }, [api, attempt, merge, notify]);

  const importTransactions = useCallback(async (rows: Transaction[]) => {
    let created = 0;
    for (let i = 0; i < rows.length; i += IMPORT_BATCH) {
      const saved = await attempt(() => api.importTransactions(rows.slice(i, i + IMPORT_BATCH)));
      if (!saved) return undefined;
      merge(saved);
      created += saved.length;
    }
    return created;
  }, [api, attempt, merge]);

  const inBatches = useCallback(async <T,>(
    ids: string[], run: (index: number) => Promise<T>, apply: (done: { id: string; value: T }[]) => void,
    onProgress: (done: number) => void, verb: string,
  ) => {
    const failed: string[] = [];
    for (let i = 0; i < ids.length; i += EDIT_BATCH) {
      const batch = ids.slice(i, i + EDIT_BATCH);
      const pause = i + EDIT_BATCH < ids.length && new Promise(resolve => setTimeout(resolve, EDIT_BATCH_MS));
      const results = await Promise.allSettled(batch.map((_, n) => run(i + n)));
      apply(results.flatMap((r, n) => r.status === 'fulfilled' ? [{ id: batch[n], value: r.value }] : []));
      failed.push(...batch.filter((_, n) => results[n].status === 'rejected'));
      onProgress(i + batch.length);
      await pause;
    }
    if (failed.length) await client.invalidateQueries({ queryKey: KEY });
    const done = ids.length - failed.length;
    if (done) notify(`${verb} ${done} ${done === 1 ? 'entry' : 'entries'}`);
    if (failed.length) notify(`${failed.length} failed. Please try them again.`, true);
    return failed;
  }, [client, notify]);

  const saveTransactions = useCallback((rows: Transaction[], onProgress: (done: number) => void) => inBatches(
    rows.map(row => row.id), i => api.put('tx', rows[i]), done => merge(done.map(d => d.value)), onProgress, 'Updated',
  ), [api, inBatches, merge]);

  const deleteTransactions = useCallback((ids: string[], onProgress: (done: number) => void) => inBatches(
    ids, i => api.remove('tx', ids[i]), done => merge([], done.map(d => `${PREFIXES.tx}${d.id}`)), onProgress, 'Deleted',
  ), [api, inBatches, merge]);

  const setUp = useCallback(async (baseCurrency: string, timezone: string) => {
    if (!data.categories.length) {
      for (const [name, type, color] of DEFAULT_CATEGORIES) {
        if (!await save('category', { ...newItem(), name, type, color, archived: false } as Category)) return;
      }
    }
    await save('settings', { id: 'main', version: 0, baseCurrency, timezone, schemaVersion: 1 } as Settings);
  }, [data.categories.length, save]);

  const currentDate = today(data.settings?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone);

  return {
    api, isAdmin, data, query, toasts, today: currentDate, baseCurrency: data.settings?.baseCurrency ?? 'USD',
    notify, save, remove, importTransactions, saveTransactions, deleteTransactions, setUp, put: api.put, merge,
  };
}

function useRecurringPosting({ data, query, today: date, put, merge }: ReturnType<typeof useStoreValue>) {
  const running = useRef(false);
  useEffect(() => {
    const due = data.recurring.filter(r => r.active && r.nextDate <= date);
    if (!query.isFetchedAfterMount || query.isError || !due.length || running.current) return;
    running.current = true;
    (async () => {
      for (const rule of due) await postDue(rule, date, put, merge);
    })().catch(() => undefined).finally(() => { running.current = false; });
  }, [data.recurring, query.isFetchedAfterMount, query.isError, date, put, merge]);
}

async function postDue(rule: Recurring, date: string, put: Api['put'], merge: (items: RawItem[]) => void) {
  const { type, amount, currency, baseAmount, categoryId, cashbackRate, source, note } = rule;
  let next = rule.nextDate;
  for (let i = 0; next <= date && i < 60; i++) {
    const tx = { id: `r_${rule.id}_${next}`, version: 0, date: next, type, amount, currency, baseAmount, categoryId, cashbackRate, source, note };
    try { merge([await put('tx', tx)]); }
    catch (e) { if ((e as { status?: number }).status !== 409) throw e; }
    next = firstOccurrenceFrom(rule.startDate, rule.frequency, addDays(next, 1));
  }
  merge([await put('recurring', { ...rule, nextDate: next } as Recurring)]);
}

export type Store = ReturnType<typeof useStoreValue>;
const StoreContext = createContext<Store | null>(null);

export function StoreProvider({ api, children }: { api: Api; children: ReactNode }) {
  const store = useStoreValue(api);
  useRecurringPosting(store);
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const store = useContext(StoreContext);
  if (!store) throw new Error('StoreProvider is missing');
  return store;
}
