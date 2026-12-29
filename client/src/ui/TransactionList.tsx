import { Repeat } from 'lucide-react';
import { useStore } from '../data/store';
import { formatDay, formatMonth } from '../lib/dates';
import { formatMoney } from '../lib/money';
import type { Transaction } from '../lib/types';
import { Money } from './controls';

export function TransactionList({ transactions, onSelect }: {
  transactions: Transaction[]; onSelect?: (t: Transaction) => void;
}) {
  const { data, baseCurrency } = useStore();
  const categories = new Map(data.categories.map(c => [c.id, c]));
  return (
    <ul className="list">
      {transactions.map(t => {
        const category = categories.get(t.categoryId);
        return (
          <li key={t.id}>
            <button type="button" className="list-row" onClick={() => onSelect?.(t)} disabled={!onSelect}>
              <svg className="avatar" viewBox="0 0 36 36" aria-hidden="true">
                <circle cx="18" cy="18" r="18" fill={category?.color ?? '#94a3b8'} opacity="0.14" />
                <text x="18" y="23" textAnchor="middle" fill={category?.color ?? '#94a3b8'}>
                  {(category?.name ?? '?').slice(0, 1).toUpperCase()}
                </text>
              </svg>
              <span className="list-main">
                <span className="truncate">{t.source || category?.name || 'Unknown'}</span>
                <small className="truncate">
                  {category?.name} · {formatDay(t.date)}{t.note ? ` · ${t.note}` : ''}
                  {t.id.startsWith('r_') && <Repeat size={11} aria-label="Recurring" />}
                </small>
              </span>
              <span className="list-end">
                <Money type={t.type} minor={t.baseAmount} currency={baseCurrency} />
                {t.currency !== baseCurrency && <small>{formatMoney(t.amount, t.currency)}</small>}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export const monthHeading = (month: string) => `${formatMonth(month)} ${month.slice(0, 4)}`;
