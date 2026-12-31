export type EntryType = 'income' | 'expense';
export type Frequency = 'weekly' | 'biweekly' | 'monthly' | 'yearly';
export type WidgetSize = 'quarter' | 'half' | 'full';
export type MissingField = 'date' | 'amount' | 'baseAmount' | 'currency' | 'category';
export type DateFormat = 'auto' | 'mdy' | 'dmy' | 'iso' | 'mdy-num' | 'dmy-num';
export type Range = 'period' | 'last6' | 'last12' | 'year' | 'all';

export interface Meta { id: string; version: number; createdAt?: string; updatedAt?: string }

export interface Entry {
  type: EntryType;
  amount: number;
  currency: string;
  baseAmount: number;
  categoryId: string;
  cashbackRate?: number;
  source?: string;
  note?: string;
}

export interface Transaction extends Entry, Meta { date: string; missing?: MissingField[] }
export interface Category extends Meta { name: string; type: EntryType; color: string; archived: boolean }
export interface Recurring extends Entry, Meta { frequency: Frequency; startDate: string; nextDate: string; active: boolean }
export interface Goal extends Meta { name: string; target: number; saved: number; targetDate: string }
export interface Budget extends Meta { amount: number }
export interface Settings extends Meta { baseCurrency: string; timezone: string; schemaVersion: 1; dateFormat?: DateFormat; distinctMerchants?: string[] }
export interface Widget { id: string; type: string; size: WidgetSize; config: { range?: Range; type?: EntryType; categoryIds?: string[] } }
export interface Dashboard extends Meta { widgets: Widget[] }

export interface Data {
  transactions: Transaction[];
  incomplete: Transaction[];
  categories: Category[];
  recurring: Recurring[];
  budgets: Budget[];
  goals: Goal[];
  settings?: Settings;
  dashboard?: Dashboard;
}

export type Kind = 'tx' | 'category' | 'recurring' | 'budget' | 'goal' | 'settings' | 'dashboard';
export type RawItem = Meta & { SK: string } & Record<string, unknown>;

export interface User { email: string; status: string; enabled: boolean; createdAt?: string }

export interface Api {
  isAdmin(): Promise<boolean>;
  listUsers(): Promise<User[]>;
  inviteUser(email: string, resend?: boolean): Promise<void>;
  list(): Promise<RawItem[]>;
  put(kind: Kind, item: { id: string }): Promise<RawItem>;
  remove(kind: Kind, id: string): Promise<void>;
  importTransactions(rows: Transaction[]): Promise<RawItem[]>;
}
