import { Check, Repeat, TriangleAlert } from 'lucide-react';
import { useStore } from '../data/store';
import { formatDate, formatDay, formatMonth } from '../lib/dates';
import { formatMoney } from '../lib/money';
import { describeMissing } from '../lib/review';
import { cashbackOf } from '../lib/stats';
import type { Transaction } from '../lib/types';
import { Money } from './controls';

export function TransactionList({ transactions, onSelect, checked, fullDate }: {
  transactions: Transaction[]; onSelect?: (t: Transaction) => void; checked?: Set<string>; fullDate?: boolean;
}) {
  const { data, baseCurrency } = useStore();
  const categories = new Map(data.categories.map(c => [c.id, c]));
  return (
    <ul className="list">
      {transactions.map(t => {
        const category = categories.get(t.categoryId);
        return (
          <li key={t.id}>
            <button type="button" className="list-row" onClick={() => onSelect?.(t)} disabled={!onSelect}
              aria-pressed={checked ? checked.has(t.id) : undefined}>
              {checked && <span className="checkbox" aria-hidden="true">{checked.has(t.id) && <Check size={13} strokeWidth={3} />}</span>}
              <svg className="avatar" viewBox="0 0 36 36" aria-hidden="true">
                <circle cx="18" cy="18" r="18" fill={category?.color ?? '#94a3b8'} opacity="0.14" />
                <text x="18" y="23" textAnchor="middle" fill={category?.color ?? '#94a3b8'}>
                  {(category?.name ?? '?').slice(0, 1).toUpperCase()}
                </text>
              </svg>
              <span className="list-main">
                <span className="truncate">{t.source || category?.name || 'Unknown'}</span>
                {t.missing && <small className="flag"><TriangleAlert size={12} /> {describeMissing(t.missing)}</small>}
                <small className="truncate">
                  {category?.name} · {t.date ? (fullDate ? formatDate : formatDay)(t.date) : 'No date'}{t.note ? ` · ${t.note}` : ''}
                  {t.id.startsWith('r_') && <Repeat size={11} aria-label="Recurring" />}
                </small>
              </span>
              <span className="list-end">
                {t.baseAmount ? <Money type={t.type} minor={t.baseAmount} currency={baseCurrency} /> : <span className="money">—</span>}
                {t.currency !== baseCurrency && !!t.amount && <small>{formatMoney(t.amount, t.currency)}</small>}
                {!!cashbackOf(t) && <small className="positive">{formatMoney(cashbackOf(t), baseCurrency)} back</small>}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export const monthHeading = (month: string) => `${formatMonth(month)} ${month.slice(0, 4)}`;
