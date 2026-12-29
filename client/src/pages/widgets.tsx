import { FC, useState } from 'react';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { useStore } from '../data/store';
import { Period, addDays, addMonths, daysInMonth, formatDay, formatMonth, monthsBetween, periodSpan, rangeSpan, shiftPeriod } from '../lib/dates';
import { formatCompact, formatMoney } from '../lib/money';
import { byMonth, cumulativeByDay, groupTotals, newestFirst, ofType, sum, totals, within } from '../lib/stats';
import type { EntryType, Range, Widget } from '../lib/types';
import { Chart, Donut, Progress } from '../ui/charts';
import { Dot, Empty } from '../ui/controls';
import { TransactionForm } from '../ui/TransactionForm';
import { TransactionList } from '../ui/TransactionList';

interface Props { widget: Widget; period: Period }

const MAX_ROWS = 50;

function useScoped({ widget, period }: Props, fallback: Range = 'period') {
  const store = useStore();
  const span = rangeSpan(widget.config.range ?? fallback, period);
  return { ...store, span, scoped: within(store.data.transactions, span) };
}

function useTrend(props: Props) {
  const { data, span, scoped, baseCurrency } = useScoped(props, 'last12');
  const first = span.from === '0000-01-01'
    ? data.transactions.reduce((min, t) => t.date < min ? t.date : min, periodSpan(props.period).from) : span.from;
  const last = span.to === '9999-12-31' ? periodSpan(props.period).to : span.to;
  const months = monthsBetween({ from: first, to: last });
  return { months, rows: byMonth(scoped, months), labels: months.map(formatMonth), baseCurrency, scoped };
}

function useExpand<T>(items: T[], initial: number) {
  const [expanded, setExpanded] = useState(false);
  const toggle = items.length > initial && (
    <button type="button" className="more" onClick={() => setExpanded(!expanded)}>
      {expanded ? 'Show less' : `Show more (${Math.min(items.length, MAX_ROWS) - initial})`}
    </button>
  );
  return { shown: items.slice(0, expanded ? MAX_ROWS : initial), toggle };
}

function Summary({ period }: Props) {
  const { data, baseCurrency } = useStore();
  const now = totals(within(data.transactions, periodSpan(period)));
  const before = totals(within(data.transactions, periodSpan(shiftPeriod(period, -1))));
  const cards = [
    { label: 'Income', value: now.income, was: before.income, goodWhenUp: true },
    { label: 'Expenses', value: now.expense, was: before.expense, goodWhenUp: false },
    { label: 'Net', value: now.net, was: before.net, goodWhenUp: true },
  ];
  return (
    <div className="stats">
      {cards.map(c => {
        const change = c.was ? (c.value - c.was) / Math.abs(c.was) : null;
        const up = (change ?? 0) >= 0;
        const flat = change !== null && Math.abs(change) < 0.005;
        return (
          <div className="stat" key={c.label}>
            <span>{c.label}</span>
            <strong>{formatMoney(c.value, baseCurrency)}</strong>
            {flat && <small>Same as last {period.unit}</small>}
            {change !== null && !flat && (
              <small className={up === c.goodWhenUp ? 'positive' : 'negative'}>
                {up ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
                {Math.abs(change * 100).toFixed(0)}% vs last {period.unit}
              </small>
            )}
          </div>
        );
      })}
      <div className="stat">
        <span>Saving rate</span>
        <strong>{now.savingRate === null ? '—' : `${(now.savingRate * 100).toFixed(0)}%`}</strong>
        {before.savingRate !== null && <small>Last {period.unit} {(before.savingRate * 100).toFixed(0)}%</small>}
      </div>
    </div>
  );
}

function IncomeExpense(props: Props) {
  const { rows, labels, baseCurrency } = useTrend(props);
  return <Chart type="bar" labels={labels} currency={baseCurrency} series={[
    { name: 'Income', className: 'series-income', values: rows.map(r => r.income) },
    { name: 'Expenses', className: 'series-expense', values: rows.map(r => r.expense) },
  ]} />;
}

function SavingRate(props: Props) {
  const { rows, labels } = useTrend(props);
  return <Chart type="line" labels={labels} format={v => `${Math.round(v)}%`} series={[
    { name: 'Saving rate', className: 'series-accent', values: rows.map(r => Math.max(-100, (r.savingRate ?? 0) * 100)) },
  ]} />;
}

function Breakdown(props: Props) {
  const { data, scoped, baseCurrency } = useScoped(props);
  const type: EntryType = props.widget.config.type ?? 'expense';
  const categories = new Map(data.categories.map(c => [c.id, c]));
  const rows = ofType(scoped, type);
  const groups = groupTotals(rows, t => t.categoryId);
  const total = sum(rows);
  const { shown, toggle } = useExpand(groups, 7);
  if (!total) return <Empty title={`No ${type === 'income' ? 'income' : 'expenses'} in this range`} />;
  return (
    <div className="breakdown">
      <Donut label={type === 'income' ? 'earned' : 'spent'} total={formatCompact(total, baseCurrency)}
        slices={groups.map(g => ({ key: g.key, value: g.total, color: categories.get(g.key)?.color ?? '#94a3b8' }))} />
      <ul className="keyed">
        {shown.map(g => (
          <li key={g.key}>
            <Dot color={categories.get(g.key)?.color} />
            <span className="truncate">{categories.get(g.key)?.name ?? 'Unknown'}</span>
            <small>{Math.round((g.total / total) * 100)}%</small>
            <span className="money">{formatMoney(g.total, baseCurrency)}</span>
          </li>
        ))}
        {toggle && <li>{toggle}</li>}
      </ul>
    </div>
  );
}

function CategoryTrend(props: Props) {
  const { months, labels, scoped, baseCurrency } = useTrend(props);
  const { data } = useStore();
  const [selected, setSelected] = useState('');
  const type = props.widget.config.type ?? 'expense';
  const options = data.categories.filter(c => c.type === type);
  const top = groupTotals(ofType(scoped, type), t => t.categoryId)[0]?.key;
  const id = selected || top || options[0]?.id;
  return (
    <>
      <select className="compact" aria-label="Category" value={id ?? ''} onChange={e => setSelected(e.target.value)}>
        {options.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      <Chart type="bar" labels={labels} currency={baseCurrency} series={[{
        name: options.find(c => c.id === id)?.name ?? '', className: 'series-accent',
        values: months.map(m => sum(scoped.filter(t => t.categoryId === id && t.date.startsWith(m)))),
      }]} />
    </>
  );
}

function Ranked({ rows }: { rows: { key: string; label: string; detail: string; value: number }[] }) {
  const { baseCurrency } = useStore();
  const { shown, toggle } = useExpand(rows, 6);
  if (!rows.length) return <Empty title="Nothing in this range" />;
  const max = Math.max(...rows.map(r => r.value));
  return (
    <ul className="ranked">
      {shown.map(r => (
        <li key={r.key}>
          <div className="row between">
            <span className="truncate">{r.label} <small>{r.detail}</small></span>
            <span className="money">{formatMoney(r.value, baseCurrency)}</span>
          </div>
          <Progress ratio={r.value / max} />
        </li>
      ))}
      {toggle && <li>{toggle}</li>}
    </ul>
  );
}

function TopMerchants(props: Props) {
  const { scoped } = useScoped(props);
  const groups = groupTotals(ofType(scoped, 'expense').filter(t => t.source), t => t.source!.trim());
  const total = groups.reduce((s, g) => s + g.total, 0);
  return <Ranked rows={groups.map(g => ({
    key: g.key, label: g.key, value: g.total,
    detail: `×${g.count} · ${Math.round((g.total / total) * 100)}%`,
  }))} />;
}

function Biggest(props: Props) {
  const { scoped, data } = useScoped(props);
  const names = new Map(data.categories.map(c => [c.id, c.name]));
  const rows = ofType(scoped, 'expense').sort((a, b) => b.baseAmount - a.baseAmount);
  return <Ranked rows={rows.map(t => ({
    key: t.id, label: t.source || names.get(t.categoryId) || 'Unknown', detail: formatDay(t.date), value: t.baseAmount,
  }))} />;
}

function ForeignSpending(props: Props) {
  const { scoped, baseCurrency } = useScoped(props);
  const foreign = ofType(scoped, 'expense').filter(t => t.currency !== baseCurrency);
  return <Ranked rows={groupTotals(foreign, t => t.currency).map(g => ({
    key: g.key, label: g.key, value: g.total,
    detail: formatMoney(foreign.filter(t => t.currency === g.key).reduce((s, t) => s + t.amount, 0), g.key),
  }))} />;
}

function Pace({ period }: Props) {
  const { data, today, baseCurrency } = useStore();
  const month = period.unit === 'month' ? period.anchor.slice(0, 7) : today.slice(0, 7);
  const previous = addMonths(`${month}-01`, -1).slice(0, 7);
  const days = Math.max(daysInMonth(month), daysInMonth(previous));
  const expenses = ofType(data.transactions, 'expense');
  const elapsed = month === today.slice(0, 7) ? +today.slice(8) : daysInMonth(month);
  return <Chart type="line" currency={baseCurrency} labels={Array.from({ length: days }, (_, i) => String(i + 1))} series={[
    { name: formatMonth(month), className: 'series-accent', values: cumulativeByDay(expenses, month, elapsed) },
    { name: formatMonth(previous), className: 'series-muted', values: cumulativeByDay(expenses, previous, daysInMonth(previous)) },
  ]} />;
}

function YearOverYear({ period }: Props) {
  const { data, baseCurrency } = useStore();
  const year = +period.anchor.slice(0, 4);
  const values = (y: number) => byMonth(data.transactions, Array.from({ length: 12 }, (_, i) => `${y}-${String(i + 1).padStart(2, '0')}`))
    .map(r => r.expense);
  return <Chart type="bar" currency={baseCurrency}
    labels={Array.from({ length: 12 }, (_, i) => formatMonth(`2000-${String(i + 1).padStart(2, '0')}`))}
    series={[
      { name: `${year - 1}`, className: 'series-muted', values: values(year - 1) },
      { name: `${year}`, className: 'series-accent', values: values(year) },
    ]} />;
}

function Calendar({ period }: Props) {
  const { data, today, baseCurrency } = useStore();
  const month = period.unit === 'month' ? period.anchor.slice(0, 7) : today.slice(0, 7);
  const expenses = ofType(data.transactions, 'expense');
  const days = Array.from({ length: daysInMonth(month) }, (_, i) => addDays(`${month}-01`, i));
  const amounts = days.map(d => sum(expenses.filter(t => t.date === d)));
  const max = Math.max(1, ...amounts);
  const offset = new Date(`${month}-01T00:00:00Z`).getUTCDay();
  return (
    <svg className="calendar" viewBox={`0 0 280 ${20 + Math.ceil((offset + days.length) / 7) * 34}`} role="img" aria-label="Spending by day">
      {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <text key={i} className="weekday" x={i * 40 + 20} y={12}>{d}</text>)}
      {days.map((day, i) => {
        const cell = offset + i;
        const x = (cell % 7) * 40 + 2;
        const y = 20 + Math.floor(cell / 7) * 34;
        const heat = amounts[i] / max;
        return (
          <g key={day} className={heat > 0.55 ? 'hot' : undefined}>
            <title>{`${formatDay(day)}: ${formatMoney(amounts[i], baseCurrency)}`}</title>
            <rect className="base" x={x} y={y} width={36} height={30} rx={7} />
            {!!amounts[i] && <rect className="heat" x={x} y={y} width={36} height={30} rx={7} opacity={0.15 + heat * 0.85} />}
            <text x={x + 18} y={y + 19}>{i + 1}</text>
          </g>
        );
      })}
    </svg>
  );
}

function Budgets({ period }: Props) {
  const { data, today, baseCurrency } = useStore();
  const month = period.unit === 'month' ? period.anchor : today;
  const spent = within(ofType(data.transactions, 'expense'), periodSpan({ unit: 'month', anchor: month }));
  const rows = data.budgets.flatMap(b => {
    const category = data.categories.find(c => c.id === b.id && !c.archived);
    return category ? [{ budget: b, category, used: sum(spent.filter(t => t.categoryId === b.id)) }] : [];
  }).sort((a, b) => b.used / b.budget.amount - a.used / a.budget.amount);
  if (!rows.length) return <Empty title="No budgets yet"><a href="#/categories">Set monthly limits</a></Empty>;
  return (
    <ul className="ranked">
      {rows.map(({ budget, category, used }) => (
        <li key={budget.id}>
          <div className="row between">
            <span className="truncate"><Dot color={category.color} /> {category.name}</span>
            <span className="money">{formatMoney(used, baseCurrency)} <small>of {formatMoney(budget.amount, baseCurrency)}</small></span>
          </div>
          <Progress ratio={used / budget.amount} color={category.color} />
        </li>
      ))}
    </ul>
  );
}

function Upcoming() {
  const { data, baseCurrency } = useStore();
  const rows = data.recurring.filter(r => r.active).sort((a, b) => a.nextDate.localeCompare(b.nextDate));
  const { shown, toggle } = useExpand(rows, 6);
  if (!rows.length) return <Empty title="No recurring entries"><a href="#/recurring">Add one</a></Empty>;
  return (
    <ul className="keyed">
      {shown.map(r => {
        const category = data.categories.find(c => c.id === r.categoryId);
        return (
          <li key={r.id}>
            <Dot color={category?.color} />
            <span className="truncate">{r.source || category?.name}</span>
            <small>{formatDay(r.nextDate)}</small>
            <span className={r.type === 'income' ? 'money positive' : 'money'}>{formatMoney(r.baseAmount, baseCurrency)}</span>
          </li>
        );
      })}
      {toggle && <li>{toggle}</li>}
    </ul>
  );
}

function Recent() {
  const { data } = useStore();
  const { shown, toggle } = useExpand([...data.transactions].sort(newestFirst), 6);
  if (!data.transactions.length) return <Empty title="No transactions yet" />;
  return <><TransactionList transactions={shown} />{toggle}</>;
}

const QuickAdd = () => <TransactionForm keepOpen />;

export interface WidgetDef { title: string; component: FC<Props>; ranged?: boolean; typed?: boolean; bare?: boolean }

export const WIDGETS: Record<string, WidgetDef> = {
  summary: { title: 'Summary', component: Summary, bare: true },
  incomeExpense: { title: 'Income vs. expenses', component: IncomeExpense, ranged: true },
  breakdown: { title: 'Categories', component: Breakdown, ranged: true, typed: true },
  savingRate: { title: 'Saving rate', component: SavingRate, ranged: true },
  recent: { title: 'Recent transactions', component: Recent },
  quickAdd: { title: 'Quick add', component: QuickAdd },
  categoryTrend: { title: 'Category over time', component: CategoryTrend, ranged: true, typed: true },
  topMerchants: { title: 'Top merchants', component: TopMerchants, ranged: true },
  pace: { title: 'Month-to-date pace', component: Pace },
  yearOverYear: { title: 'Year over year', component: YearOverYear },
  biggest: { title: 'Biggest purchases', component: Biggest, ranged: true },
  calendar: { title: 'Spending calendar', component: Calendar },
  foreign: { title: 'Foreign spending', component: ForeignSpending, ranged: true },
  budgets: { title: 'Budgets', component: Budgets },
  recurring: { title: 'Upcoming recurring', component: Upcoming },
};

export const DEFAULT_WIDGETS: Widget[] = [
  ['summary', 'full'], ['incomeExpense', 'full'], ['breakdown', 'half'], ['savingRate', 'half'],
  ['recent', 'half'], ['quickAdd', 'half'],
].map(([type, size]) => ({ id: type, type, size: size as Widget['size'], config: {} }));
