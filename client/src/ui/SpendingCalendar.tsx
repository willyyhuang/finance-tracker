import { KeyboardEvent, useState } from 'react';
import { useStore } from '../data/store';
import { addDays, daysInMonth, formatDay } from '../lib/dates';
import { formatCompact, formatMoney } from '../lib/money';
import { newestFirst, ofType, sum } from '../lib/stats';
import { TransactionPopover, alignFor } from './TransactionPopover';

const HEAT_LEVELS = 5;

export function SpendingCalendar({ month }: { month: string }) {
  const { data, baseCurrency } = useStore();
  const [active, setActive] = useState<{ date: string; align: string } | null>(null);
  const open = (date: string, cell: Element) => setActive({ date, align: alignFor(cell) });
  const days = Array.from({ length: daysInMonth(month) }, (_, i) => {
    const date = addDays(`${month}-01`, i);
    const entries = data.transactions.filter(t => t.date === date).sort(newestFirst);
    return { date, entries, spent: sum(ofType(entries, 'expense')) };
  });
  const max = Math.max(1, ...days.map(d => d.spent));
  const offset = new Date(`${month}-01T00:00:00Z`).getUTCDay();

  const onKeyDown = (e: KeyboardEvent) => e.key === 'Escape' && setActive(null);

  return (
    <div className="calendar" onKeyDown={onKeyDown}>
      {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <span key={i} className="weekday">{d}</span>)}
      {Array.from({ length: offset }, (_, i) => <span key={`pad${i}`} />)}
      {days.map(({ date, entries, spent }, i) => (
        <div key={date} className="day" onMouseEnter={e => open(date, e.currentTarget)} onMouseLeave={() => setActive(null)}
          onBlur={e => !e.currentTarget.contains(e.relatedTarget) && setActive(null)}>
          <button type="button" className={spent ? `day-cell heat-${Math.ceil((spent / max) * HEAT_LEVELS)}` : 'day-cell'}
            aria-label={`${formatDay(date)}: ${formatMoney(spent, baseCurrency)} spent, ${entries.length} transactions`}
            aria-expanded={active?.date === date} onFocus={e => open(date, e.currentTarget)} onClick={e => open(date, e.currentTarget)}>
            {i + 1}
            {!!entries.length && <i />}
          </button>
          {active?.date === date && !!entries.length && (
            <TransactionPopover title={formatDay(date)} summary={`${formatCompact(spent, baseCurrency)} spent`}
              transactions={entries} align={active.align} />
          )}
        </div>
      ))}
    </div>
  );
}
