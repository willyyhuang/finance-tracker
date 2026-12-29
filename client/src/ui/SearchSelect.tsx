import { KeyboardEvent, useId, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { Dot } from './controls';

interface Option { id: string; label: string; color?: string; hint?: string }

export function SearchSelect({ label, allLabel, options, value, onChange }: {
  label: string; allLabel: string; options: Option[]; value: string; onChange: (id: string) => void;
}) {
  const [query, setQuery] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();
  const selected = options.find(o => o.id === value);
  const needle = (query ?? '').trim().toLowerCase();
  const matches: Option[] = [
    ...(needle ? [] : [{ id: '', label: allLabel }]),
    ...options.filter(o => o.label.toLowerCase().includes(needle)),
  ];

  function close() {
    setQuery(null);
    setOpen(false);
  }

  function choose(option?: Option) {
    if (option) onChange(option.id);
    close();
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setOpen(true);
      if (open && matches.length) setActive((active + (e.key === 'ArrowDown' ? 1 : matches.length - 1)) % matches.length);
    } else if (e.key === 'Enter' && open) {
      e.preventDefault();
      choose(matches[active]);
    } else if (e.key === 'Escape') close();
  }

  return (
    <div className="combo search-select">
      <input role="combobox" aria-label={label} aria-expanded={open} aria-controls={listId} autoComplete="off"
        aria-activedescendant={open && matches[active] ? `${listId}-${active}` : undefined}
        value={query ?? selected?.label ?? allLabel}
        onFocus={e => { e.target.select(); setOpen(true); setActive(0); }}
        onClick={() => setOpen(true)} onBlur={close} onKeyDown={onKeyDown}
        onChange={e => { setQuery(e.target.value); setOpen(true); setActive(0); }} />
      <ChevronDown size={15} aria-hidden="true" />
      {open && (
        <ul className="combo-list" id={listId} role="listbox" onMouseDown={e => e.preventDefault()}>
          {matches.map((o, i) => (
            <li key={o.id} id={`${listId}-${i}`} role="option" aria-selected={o.id === value}
              className={i === active ? 'active' : undefined} onClick={() => choose(o)}>
              {o.color && <Dot color={o.color} />}
              <span className="truncate">{o.label}</span>
              {o.hint && <small>{o.hint}</small>}
              {o.id === value && <Check size={14} />}
            </li>
          ))}
          {!matches.length && <li className="hint">No matches</li>}
        </ul>
      )}
    </div>
  );
}
