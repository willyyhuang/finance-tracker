import { useEffect, useRef, useState } from 'react';
import { formatCompact, formatMoney } from '../lib/money';
import { groupTotals, newestFirst, sum } from '../lib/stats';
import type { Category, Transaction } from '../lib/types';
import { Donut } from './charts';
import { Dot } from './controls';
import { TransactionPopover, alignFor } from './TransactionPopover';

const SWITCH_DELAY_MS = 200;

interface Active { key: string; from: 'chart' | 'row'; align: string }

export function CategoryBreakdown({ transactions, categories, currency, label, rows, toggle }: {
  transactions: Transaction[]; categories: Map<string, Category>; currency: string; label: string;
  rows: ReturnType<typeof groupTotals>; toggle: React.ReactNode;
}) {
  const [active, setActive] = useState<Active | null>(null);
  const container = useRef<HTMLDivElement>(null);
  const timer = useRef<number>(undefined);
  const total = sum(transactions);
  const groups = groupTotals(transactions, t => t.categoryId);
  const colorOf = (key: string) => categories.get(key)?.color ?? '#94a3b8';
  const nameOf = (key: string) => categories.get(key)?.name ?? 'Unknown';

  const cancel = () => window.clearTimeout(timer.current);
  const close = () => { cancel(); setActive(null); };
  const open = (key: string, from: Active['from'], anchor: Element) => {
    cancel();
    setActive({ key, from, align: alignFor(anchor) });
  };
  const hoverSlice = (key: string, anchor: Element) => {
    cancel();
    if (!active) return open(key, 'chart', anchor);
    const align = alignFor(anchor);
    timer.current = window.setTimeout(() => setActive({ key, from: 'chart', align }), SWITCH_DELAY_MS);
  };

  useEffect(() => cancel, []);
  useEffect(() => {
    if (!active) return;
    const outside = (e: PointerEvent) => !container.current?.contains(e.target as Node) && close();
    const escape = (e: KeyboardEvent) => e.key === 'Escape' && close();
    addEventListener('pointerdown', outside);
    addEventListener('keydown', escape);
    return () => { removeEventListener('pointerdown', outside); removeEventListener('keydown', escape); };
  }, [active]);

  const popover = (key: string) => {
    const entries = transactions.filter(t => t.categoryId === key).sort(newestFirst);
    return <TransactionPopover title={nameOf(key)} align={active!.align} transactions={entries}
      summary={`${entries.length} · ${formatMoney(sum(entries), currency)}`} />;
  };

  return (
    <div className="breakdown" ref={container}
      onBlur={e => e.relatedTarget && !e.currentTarget.contains(e.relatedTarget) && close()}>
      <div className="donut-wrap" onMouseLeave={close}>
        <Donut label={label} total={formatCompact(total, currency)} active={active?.key}
          slices={groups.map(g => ({ key: g.key, value: g.total, color: colorOf(g.key) }))}
          onHover={hoverSlice} onLeave={cancel} onSelect={(key, anchor) => open(key, 'chart', anchor)} />
        {active?.from === 'chart' && popover(active.key)}
      </div>
      <ul className="keyed">
        {rows.map(g => (
          <li key={g.key} className="slice-row" onMouseLeave={close}>
            <button type="button" className="slice-button" aria-expanded={active?.key === g.key}
              onMouseEnter={e => open(g.key, 'row', e.currentTarget)} onFocus={e => open(g.key, 'row', e.currentTarget)}
              onClick={e => open(g.key, 'row', e.currentTarget)}>
              <Dot color={colorOf(g.key)} />
              <span className="truncate">{nameOf(g.key)}</span>
              <small>{Math.round((g.total / total) * 100)}%</small>
              <span className="money">{formatMoney(g.total, currency)}</span>
            </button>
            {active?.from === 'row' && active.key === g.key && popover(g.key)}
          </li>
        ))}
        {toggle && <li>{toggle}</li>}
      </ul>
    </div>
  );
}
