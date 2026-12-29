import { ReactNode, useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { currencies, formatMoney } from '../lib/money';
import type { EntryType } from '../lib/types';

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} className="modal" onClose={onClose} onMouseDown={e => e.target === ref.current && onClose()} aria-label={title}>
      <div className="modal-body">
        <header className="row between">
          <h2>{title}</h2>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}</label>;
}

export function Segmented<T extends string>({ value, options, onChange, label }: {
  value: T; options: [T, string][]; onChange: (value: T) => void; label: string;
}) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map(([key, text]) => (
        <button type="button" key={key} aria-pressed={key === value} onClick={() => onChange(key)}>{text}</button>
      ))}
    </div>
  );
}

export const PALETTE = ['#6366f1', '#8b5cf6', '#ec4899', '#ef4444', '#f2994a', '#eab308', '#22a06b', '#14b8a6', '#0ea5e9', '#94a3b8'];

export const TYPE_OPTIONS: [EntryType, string][] = [['expense', 'Expense'], ['income', 'Income']];

export function CurrencySelect({ value, onChange, disabled }: {
  value: string; onChange: (value: string) => void; disabled?: boolean;
}) {
  return (
    <select value={value} onChange={e => onChange(e.target.value)} disabled={disabled} aria-label="Currency">
      {currencies.map(c => <option key={c}>{c}</option>)}
    </select>
  );
}

export function Dot({ color }: { color?: string }) {
  return <svg className="dot" viewBox="0 0 8 8" aria-hidden="true"><circle cx="4" cy="4" r="4" fill={color ?? '#94a3b8'} /></svg>;
}

export function Money({ type, minor, currency }: { type?: EntryType; minor: number; currency: string }) {
  return (
    <span className={type === 'income' ? 'money positive' : 'money'}>
      {type === 'income' ? '+' : ''}{formatMoney(minor, currency)}
    </span>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="empty"><strong>{title}</strong>{children}</div>;
}

export function PageHeader({ title, children, className = '' }: { title: string; children?: ReactNode; className?: string }) {
  return <header className={`page-header ${className}`}><h1>{title}</h1><div className="row">{children}</div></header>;
}
