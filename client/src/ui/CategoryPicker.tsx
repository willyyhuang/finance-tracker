import { KeyboardEvent, useEffect, useId, useRef, useState } from 'react';
import { Check, Plus } from 'lucide-react';
import { newItem, useStore } from '../data/store';
import type { Category, EntryType } from '../lib/types';
import { Dot, PALETTE } from './controls';

export function CategoryPicker({ type, value, categories, onChange, placeholder = 'Type to create' }: {
  type: EntryType; value: string; categories: Category[]; onChange: (id: string) => void; placeholder?: string;
}) {
  const { data, save } = useStore();
  const [query, setQuery] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const selected = categories.find(c => c.id === value);
  const name = (query ?? '').trim();
  const needle = name.toLowerCase();
  const matches = categories.filter(c => c.name.toLowerCase().includes(needle));
  const existing = data.categories.find(c => c.type === type && c.name.toLowerCase() === needle);
  const canCreate = !!name && (!existing || existing.archived);
  const count = matches.length + (canCreate ? 1 : 0);

  useEffect(() => { input.current?.setCustomValidity(name ? 'Choose or create a category' : ''); }, [name]);
  useEffect(() => { setQuery(null); }, [type]);

  function close(id?: string) {
    if (id) onChange(id);
    setQuery(null);
    setOpen(false);
  }

  async function create() {
    setBusy(true);
    const item = existing
      ? { ...existing, archived: false }
      : { ...newItem(), name, type, color: PALETTE[data.categories.length % PALETTE.length], archived: false };
    if (await save('category', item as Category)) close(item.id);
    setBusy(false);
  }

  const choose = (index: number) => index < matches.length ? close(matches[index].id) : canCreate && !busy && create();

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setOpen(true);
      if (open && count) setActive((active + (e.key === 'ArrowDown' ? 1 : count - 1)) % count);
    } else if (e.key === 'Enter' && open) {
      e.preventDefault();
      choose(active);
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  }

  function onBlur() {
    setOpen(false);
    if (!name) setQuery(null);
    else if (existing && !existing.archived) close(existing.id);
  }

  return (
    <div className="field combo">
      <span>Category</span>
      <input ref={input} role="combobox" aria-label="Category" aria-expanded={open} aria-controls={listId}
        aria-activedescendant={open && count ? `${listId}-${active}` : undefined} autoComplete="off" maxLength={60}
        placeholder={selected?.name ?? placeholder} value={query ?? selected?.name ?? ''}
        onFocus={e => { e.target.select(); setOpen(true); setActive(0); }}
        onClick={() => setOpen(true)} onBlur={onBlur} onKeyDown={onKeyDown}
        onChange={e => { setQuery(e.target.value); setOpen(true); setActive(0); }} />
      {open && (
        <ul className="combo-list" id={listId} role="listbox" onMouseDown={e => e.preventDefault()}>
          {matches.map((c, i) => (
            <li key={c.id} id={`${listId}-${i}`} role="option" aria-selected={c.id === value}
              className={i === active ? 'active' : undefined} onClick={() => choose(i)}>
              <Dot color={c.color} /><span className="truncate">{c.name}</span>{c.id === value && <Check size={14} />}
            </li>
          ))}
          {canCreate && (
            <li id={`${listId}-${matches.length}`} role="option" aria-selected={false}
              className={active === matches.length ? 'create active' : 'create'} onClick={() => choose(matches.length)}>
              <Plus size={14} /><span className="truncate">{existing ? 'Restore' : 'Create'} “{existing?.name ?? name}”</span>
            </li>
          )}
          {!count && <li className="hint">Type a name to create one</li>}
        </ul>
      )}
    </div>
  );
}
