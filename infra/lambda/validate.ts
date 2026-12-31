type Check = (v: unknown, body?: any) => boolean;

const str = (max: number): Check => v => typeof v === 'string' && v.length <= max;
const optional = (check: Check): Check => v => v === undefined || check(v);
const oneOf = (...values: unknown[]): Check => v => values.includes(v);
const matches = (re: RegExp): Check => v => typeof v === 'string' && re.test(v);
const cents: Check = v => Number.isSafeInteger(v) && (v as number) > 0;
const percent: Check = v => typeof v === 'number' && v > 0 && v <= 100;
const savedCents: Check = v => Number.isSafeInteger(v) && (v as number) >= 0;
const bool: Check = v => typeof v === 'boolean';
const date: Check = v => matches(/^\d{4}-\d{2}-\d{2}$/)(v) && !Number.isNaN(Date.parse(v as string))
  && new Date(v as string).toISOString().startsWith(v as string);
const currency = matches(/^[A-Z]{3}$/);
const type = oneOf('income', 'expense');
export const isId = matches(/^[A-Za-z0-9_-]{1,80}$/);

const MISSING = ['date', 'amount', 'baseAmount', 'currency', 'category'];
const missing: Check = v => Array.isArray(v) && v.length <= MISSING.length && v.every(f => MISSING.includes(f));
const orMissing = (name: string, check: Check, placeholder: unknown): Check => (v, body) =>
  Array.isArray(body?.missing) && body.missing.includes(name) ? v === placeholder : check(v);

const widget: Check = v => {
  const w = v as Record<string, unknown>;
  return !!w && typeof w === 'object' && isId(w.id) && str(40)(w.type) && oneOf('quarter', 'half', 'full')(w.size)
    && typeof w.config === 'object' && JSON.stringify(w.config).length <= 2000;
};

const entry = {
  type, amount: cents, currency, baseAmount: cents,
  categoryId: isId, cashbackRate: optional(percent), source: optional(str(200)), note: optional(str(2000)),
};

export const schemas = {
  tx: {
    prefix: 'TX#', deletable: true,
    fields: {
      ...entry,
      date: orMissing('date', date, ''),
      amount: orMissing('amount', cents, 0),
      baseAmount: orMissing('baseAmount', cents, 0),
      missing: optional(missing),
    },
  },
  category: {
    prefix: 'CAT#', deletable: true,
    fields: { name: str(60), type, color: matches(/^#[0-9a-fA-F]{6}$/), archived: bool },
  },
  recurring: {
    prefix: 'REC#', deletable: true,
    fields: { ...entry, frequency: oneOf('weekly', 'biweekly', 'monthly', 'yearly'), startDate: date, nextDate: date, active: bool },
  },
  goal: { prefix: 'GOAL#', deletable: true, fields: { name: str(60), target: cents, saved: savedCents, targetDate: date } },
  budget: { prefix: 'BUD#', deletable: true, fields: { amount: cents } },
  settings: {
    prefix: 'SETTINGS', deletable: false,
    fields: {
      baseCurrency: currency, timezone: str(60), schemaVersion: oneOf(1), dateFormat: optional(oneOf('auto', 'mdy', 'dmy', 'iso', 'mdy-num', 'dmy-num')),
      distinctMerchants: optional(v => Array.isArray(v) && v.length <= 200 && v.every(str(2000))),
    },
  },
  dashboard: {
    prefix: 'DASHBOARD', deletable: false,
    fields: { widgets: ((v: unknown) => Array.isArray(v) && v.length <= 40 && v.every(widget)) as Check },
  },
} satisfies Record<string, { prefix: string; deletable: boolean; fields: Record<string, Check> }>;

export type Kind = keyof typeof schemas;
export const isKind = (k: unknown): k is Kind => typeof k === 'string' && Object.hasOwn(schemas, k);
export const isSingleton = (kind: Kind) => kind === 'settings' || kind === 'dashboard';

export function pick(kind: Kind, body: unknown): Record<string, unknown> | undefined {
  if (!body || typeof body !== 'object') return;
  const item: Record<string, unknown> = {};
  for (const [name, check] of Object.entries(schemas[kind].fields)) {
    const value = (body as Record<string, unknown>)[name];
    if (!(check as Check)(value, body)) return;
    item[name] = value;
  }
  return item;
}
