import { useState } from 'react';
import { ArrowDown, ArrowUp, Check, ChevronLeft, ChevronRight, Plus, SlidersHorizontal, TriangleAlert, X } from 'lucide-react';
import { useStore } from '../data/store';
import { Period, formatPeriod, shiftPeriod } from '../lib/dates';
import { ulid } from '../lib/id';
import { COLUMNS, MEDIUM_UNITS, WIDE_UNITS, fillRows } from '../lib/layout';
import type { Dashboard as Layout, Range, Widget, WidgetSize } from '../lib/types';
import { Dot, PageHeader, Segmented, TYPE_OPTIONS } from '../ui/controls';
import { FeedbackPopover } from '../ui/Feedback';
import { DEFAULT_WIDGETS, WIDGETS } from './widgets';

const RANGES: [Range, string][] = [
  ['period', 'Selected period'], ['year', 'Selected year'], ['last6', 'Last 6 months'],
  ['last12', 'Last 12 months'], ['all', 'All time'],
];
const SIZES: [WidgetSize, string][] = [['quarter', '¼'], ['half', '½'], ['full', 'Full']];
const DEFAULT_RANGES: Record<string, Range> = {
  incomeExpense: 'last12', savingRate: 'last12', categoryTrend: 'last12', cashback: 'year', spotlight: 'all',
};
const MAX_PICKED = 20;

export function Dashboard() {
  const { data, today, save } = useStore();
  const [unit, setUnit] = useState<Period['unit']>('month');
  const [anchor, setAnchor] = useState(today);
  const [draft, setDraft] = useState<Widget[] | null>(null);
  const [saving, setSaving] = useState(false);
  const period = { unit, anchor };
  const editing = draft !== null;
  const widgets = (draft ?? data.dashboard?.widgets ?? DEFAULT_WIDGETS)
    .map(w => SIZES.some(([size]) => size === w.size) ? w : { ...w, size: 'half' as const });

  const visible = widgets.filter(w => Object.hasOwn(WIDGETS, w.type));
  const wide = fillRows(visible.map(w => WIDE_UNITS[w.size]));
  const medium = fillRows(visible.map(w => MEDIUM_UNITS[w.size]));

  const expenseCategories = data.categories.filter(c => c.type === 'expense').sort((a, b) => a.name.localeCompare(b.name));
  const toggleCategory = (widget: Widget, id: string) => {
    const current = expenseCategories.map(c => c.id).filter(c => widget.config.categoryIds?.includes(c));
    const categoryIds = current.includes(id) ? current.filter(c => c !== id) : [...current, id].slice(0, MAX_PICKED);
    update(widget.id, { config: { ...widget.config, categoryIds } });
  };

  const update = (id: string, patch: Partial<Widget>) => setDraft(widgets.map(w => w.id === id ? { ...w, ...patch } : w));
  const move = (index: number, step: number) => {
    const next = [...widgets];
    [next[index], next[index + step]] = [next[index + step], next[index]];
    setDraft(next);
  };

  async function finish() {
    setSaving(true);
    const layout = { id: 'main', version: data.dashboard?.version ?? 0, createdAt: data.dashboard?.createdAt, widgets } as Layout;
    if (await save('dashboard', layout, 'Dashboard saved')) setDraft(null);
    setSaving(false);
  }

  return (
    <>
      <PageHeader title="Overview" className="overview">
        <div className="stepper">
          <span>{formatPeriod(period)}</span>
          <button className="icon-button" aria-label="Previous" onClick={() => setAnchor(shiftPeriod(period, -1).anchor)}><ChevronLeft size={18} /></button>
          <button className="button" aria-label="Today" onClick={() => {setAnchor(today)}}>Today</button>
          <button className="icon-button" aria-label="Next" onClick={() => setAnchor(shiftPeriod(period, 1).anchor)}><ChevronRight size={18} /></button>
        </div>
        <Segmented label="Period" value={unit} options={[['month', 'Month'], ['year', 'Year']]} onChange={setUnit} />
        {editing
          ? <>
              <button className="button" onClick={() => setDraft(null)}>Cancel</button>
              <button className="button primary" onClick={finish} disabled={saving}><Check size={16} /> Done</button>
            </>
          : <div className="header-tools">
              <FeedbackPopover />
              <button className="icon-button bordered" aria-label="Customize dashboard" title="Customize dashboard" onClick={() => setDraft(widgets)}>
                <SlidersHorizontal size={17} />
              </button>
            </div>}
      </PageHeader>

      {!!data.incomplete.length && (
        <a className="notice" href="#/transactions">
          <TriangleAlert size={15} /> {data.incomplete.length} {data.incomplete.length === 1 ? 'entry needs' : 'entries need'} fixing and {data.incomplete.length === 1 ? 'is' : 'are'} left out of totals
        </a>
      )}

      {editing && (
        <div className="add-bar">
          {Object.entries(WIDGETS).map(([type, def]) => (
            <button key={type} className="chip" onClick={() => setDraft([...widgets, { id: ulid(), type, size: type === 'summary' ? 'full' : 'half', config: {} }])}>
              <Plus size={13} /> {def.title}
            </button>
          ))}
          <button className="chip" onClick={() => setDraft(DEFAULT_WIDGETS)}>Reset layout</button>
        </div>
      )}

      <div className="dashboard">
        {widgets.map((widget, index) => {
          const def = Object.hasOwn(WIDGETS, widget.type) ? WIDGETS[widget.type] : undefined;
          if (!def) return null;
          const Body = def.component;
          const position = visible.indexOf(widget);
          const bare = def.bare && wide[position] === COLUMNS;
          return (
            <section key={widget.id} className={`widget span-${wide[position]} md-span-${medium[position]} ${bare ? 'bare' : 'card'} ${editing ? 'editing' : ''}`}>
              {(!bare || editing) && (
                <header className="row between">
                  <h2 className="truncate">{def.heading?.(widget, data.categories) || def.title}</h2>
                  {editing && (
                    <div className="row tight">
                      <button className="icon-button" aria-label="Move up" disabled={index === 0} onClick={() => move(index, -1)}><ArrowUp size={15} /></button>
                      <button className="icon-button" aria-label="Move down" disabled={index === widgets.length - 1} onClick={() => move(index, 1)}><ArrowDown size={15} /></button>
                      <button className="icon-button" aria-label="Remove" onClick={() => setDraft(widgets.filter(w => w.id !== widget.id))}><X size={15} /></button>
                    </div>
                  )}
                </header>
              )}
              {editing && (
                <div className="row">
                  <Segmented label="Width" value={widget.size} options={SIZES} onChange={size => update(widget.id, { size })} />
                  {def.ranged && (
                    <select className="compact" aria-label="Range" value={widget.config.range ?? DEFAULT_RANGES[widget.type] ?? 'period'}
                      onChange={e => update(widget.id, { config: { ...widget.config, range: e.target.value as Range } })}>
                      {RANGES.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
                    </select>
                  )}
                  {def.typed && (
                    <Segmented label="Type" value={widget.config.type ?? 'expense'} options={TYPE_OPTIONS}
                      onChange={type => update(widget.id, { config: { ...widget.config, type } })} />
                  )}
                </div>
              )}
              {editing && def.categorized && (
                <div className="picker" role="group" aria-label="Categories to show">
                  {expenseCategories.map(c => (
                    <button type="button" key={c.id} className="chip" aria-pressed={!!widget.config.categoryIds?.includes(c.id)}
                      onClick={() => toggleCategory(widget, c.id)}>
                      <Dot color={c.color} /> {c.name}
                    </button>
                  ))}
                </div>
              )}
              <div className="widget-body" inert={editing}><Body widget={widget} period={period} /></div>
            </section>
          );
        })}
      </div>
    </>
  );
}
