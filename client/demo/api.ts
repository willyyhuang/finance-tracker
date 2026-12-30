import { addDays, addMonths, today } from '../src/lib/dates';
import { ulid } from '../src/lib/id';
import type { Api, Kind, RawItem, User } from '../src/lib/types';

const PREFIXES: Record<Kind, string> = {
  tx: 'TX#', category: 'CAT#', recurring: 'REC#', budget: 'BUD#', goal: 'GOAL#', settings: 'SETTINGS', dashboard: 'DASHBOARD',
};
const items = new Map<string, RawItem>();
const sortKey = (kind: Kind, id: string) => kind === 'settings' || kind === 'dashboard' ? PREFIXES[kind] : `${PREFIXES[kind]}${id}`;

function store(kind: Kind, item: { id: string; version?: number }) {
  const saved = { ...JSON.parse(JSON.stringify(item)), SK: sortKey(kind, item.id), version: (item.version ?? 0) + 1 } as RawItem;
  items.set(saved.SK, saved);
  return saved;
}

function seed() {
  const now = today(Intl.DateTimeFormat().resolvedOptions().timeZone);
  store('settings', { id: 'main', baseCurrency: 'CAD', timezone: 'America/Toronto', schemaVersion: 1 } as never);
  const categories = [
    ['groceries', 'Groceries', 'expense', '#22a06b'], ['dining', 'Dining', 'expense', '#f2994a'], ['housing', 'Housing', 'expense', '#6366f1'],
    ['transport', 'Transport', 'expense', '#0ea5e9'], ['fun', 'Entertainment', 'expense', '#8b5cf6'], ['salary', 'Salary', 'income', '#10b981'],
  ];
  for (const [id, name, type, color] of categories) store('category', { id, name, type, color, archived: false } as never);

  const entry = (date: string, categoryId: string, source: string, amount: number) => store('tx', {
    id: ulid(), date, categoryId, source, amount, baseAmount: amount, currency: 'CAD',
    type: categoryId === 'salary' ? 'income' : 'expense',
    ...(categoryId === 'dining' && { cashbackRate: 4 }),
  } as never);
  for (let month = 0; month < 14; month++) {
    const first = addMonths(`${now.slice(0, 7)}-01`, -month);
    const day = (n: number) => addDays(first, n - 1);
    const rows: [number, string, string, number][] = [
      [1, 'housing', 'Rent', 165000], [1, 'salary', 'Northwind Studio', 290000], [15, 'salary', 'Northwind Studio', 290000],
      [3, 'groceries', 'Green Market', 9800], [10, 'groceries', 'Corner Grocer', 7400], [19, 'groceries', 'Green Market', 8600],
      [5, 'dining', 'Cafe Luna', 1850], [12, 'dining', 'Ramen House', 4200], [24, 'dining', 'Cafe Luna', 2100],
      [8, 'transport', 'Transit Pass', 15600], [17, 'fun', 'Cinema', 3200],
    ];
    for (const [n, categoryId, source, amount] of rows) {
      if (day(n) <= now) entry(day(n), categoryId, source, amount + (categoryId === 'housing' || categoryId === 'salary' ? 0 : month * 37));
    }
  }
  store('budget', { id: 'groceries', amount: 45000 } as never);
  store('budget', { id: 'dining', amount: 12000 } as never);
  const next = addMonths(`${now.slice(0, 7)}-01`, 1);
  store('recurring', {
    id: 'rent', type: 'expense', categoryId: 'housing', source: 'Rent', amount: 165000, baseAmount: 165000, currency: 'CAD',
    frequency: 'monthly', startDate: next, nextDate: next, active: true,
  } as never);
  store('goal', { id: 'trip', name: 'Japan trip', target: 500000, saved: 180000, targetDate: addMonths(now, 8) } as never);
}

seed();

const users: User[] = [{ email: 'you@example.com', status: 'CONFIRMED', enabled: true }];

export const demoApi: Api = {
  list: async () => [...items.values()],
  put: async (kind, item) => store(kind, item),
  remove: async (kind, id) => { items.delete(sortKey(kind, id)); },
  importTransactions: async rows => rows.map(row => store('tx', row)),
  isAdmin: async () => true,
  listUsers: async () => [...users],
  inviteUser: async (email, resend) => { if (!resend) users.push({ email, status: 'FORCE_CHANGE_PASSWORD', enabled: true }); },
};
