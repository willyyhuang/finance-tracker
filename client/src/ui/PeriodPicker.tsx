import { useCallback, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { formatMonth } from '../lib/dates';
import { alignFor } from './TransactionPopover';
import { monthHeading } from './TransactionList';
import { useDismiss } from './useDismiss';

const MONTHS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));

const labelOf = (period: string) => !period ? 'All time' : period.length === 4 ? period : monthHeading(period);

export function PeriodPicker({ value, dates, onChange }: { value: string; dates: string[]; onChange: (period: string) => void }) {
  const [align, setAlign] = useState<string | null>(null);
  const [viewed, setViewed] = useState('');
  const container = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setAlign(null), []);
  useDismiss(container, align !== null, close);

  const months = new Set(dates.map(d => d.slice(0, 7)));
  const years = [...new Set([...months].map(m => m.slice(0, 4)))].sort().reverse();
  const year = viewed || value.slice(0, 4) || years[0] || '';
  const index = years.indexOf(year);

  function toggle(button: Element) {
    setViewed('');
    setAlign(align === null ? alignFor(button) : null);
  }

  function choose(period: string) {
    onChange(period);
    close();
  }

  return (
    <div className="period" ref={container}>
      <button type="button" className="period-button" aria-label={`Date filter: ${labelOf(value)}`} aria-haspopup="dialog"
        aria-expanded={align !== null} onClick={e => toggle(e.currentTarget)}>
        <Calendar size={15} /> {labelOf(value)}
      </button>
      {align !== null && (
        <div className={`period-card ${align}`} role="dialog" aria-label="Choose a date range">
          <div className="row between">
            <button type="button" className="icon-button" aria-label="Earlier year" disabled={index < 0 || index === years.length - 1}
              onClick={() => setViewed(years[index + 1])}><ChevronLeft size={17} /></button>
            <select className="compact" aria-label="Year" value={year} onChange={e => setViewed(e.target.value)}>
              {years.map(y => <option key={y}>{y}</option>)}
            </select>
            <button type="button" className="icon-button" aria-label="Later year" disabled={index <= 0}
              onClick={() => setViewed(years[index - 1])}><ChevronRight size={17} /></button>
          </div>
          <div className="period-months">
            {MONTHS.map(m => (
              <button type="button" key={m} disabled={!months.has(`${year}-${m}`)} aria-pressed={value === `${year}-${m}`}
                onClick={() => choose(`${year}-${m}`)}>{formatMonth(`2000-${m}`)}</button>
            ))}
          </div>
          <div className="row between">
            <button type="button" className="more" onClick={() => choose('')}>All time</button>
            <button type="button" className="more" disabled={!year} onClick={() => choose(year)}>All of {year}</button>
          </div>
        </div>
      )}
    </div>
  );
}
