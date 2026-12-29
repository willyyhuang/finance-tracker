import type { Transaction } from '../lib/types';
import { TransactionList } from './TransactionList';

const MAX_ENTRIES = 50;

export function alignFor(anchor: Element) {
  const { left, width } = anchor.getBoundingClientRect();
  const position = (left + width / 2) / window.innerWidth;
  return position < 0.35 ? 'start' : position > 0.65 ? 'end' : 'center';
}

export function TransactionPopover({ title, summary, transactions, align }: {
  title: string; summary: string; transactions: Transaction[]; align: string;
}) {
  const hidden = transactions.length - MAX_ENTRIES;
  return (
    <div className={`popover ${align}`}>
      <div className="popover-card">
        <header className="row between">
          <strong className="truncate">{title}</strong>
          <small>{summary}</small>
        </header>
        <TransactionList transactions={transactions.slice(0, MAX_ENTRIES)} />
        {hidden > 0 && <small>{hidden} more on the Transactions page</small>}
      </div>
    </div>
  );
}
