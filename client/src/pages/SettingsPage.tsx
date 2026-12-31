import { useState } from 'react';
import { Download, LogOut } from 'lucide-react';
import { useStore } from '../data/store';
import { exportCsv } from '../lib/csv';
import { dateExample } from '../lib/dates';
import type { DateFormat, Settings } from '../lib/types';
import { CurrencySelect, Field, PageHeader } from '../ui/controls';
import { FeedbackLink } from '../ui/Feedback';
import { download } from '../ui/download';

const DATE_FORMATS: [DateFormat, string][] = [
  ['auto', 'Automatic'], ['mdy', 'Month day, year'], ['dmy', 'Day month year'],
  ['iso', 'Year-month-day'], ['mdy-num', 'MM/DD/YYYY'], ['dmy-num', 'DD/MM/YYYY'],
];

export const timezones: string[] = Intl.supportedValuesOf('timeZone');

export function TimezoneSelect({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <select value={value} onChange={e => onChange(e.target.value)}>
      {[...new Set([value, ...timezones])].map(z => <option key={z}>{z}</option>)}
    </select>
  );
}

export function SettingsPage({ onSignOut }: { onSignOut: () => void }) {
  const { data, save, today } = useStore();
  const settings = data.settings!;
  const [baseCurrency, setBaseCurrency] = useState(settings.baseCurrency);
  const [timezone, setTimezone] = useState(settings.timezone);
  const [dateFormat, setDateFormat] = useState<DateFormat>(settings.dateFormat ?? 'auto');
  const all = [...data.transactions, ...data.incomplete];
  const locked = all.length > 0;
  const changed = baseCurrency !== settings.baseCurrency || timezone !== settings.timezone
    || dateFormat !== (settings.dateFormat ?? 'auto');
  return (
    <>
      <PageHeader title="Settings" />
      <section className="card stack narrow">
        <h2>Preferences</h2>
        <Field label="Base currency"><CurrencySelect value={baseCurrency} onChange={setBaseCurrency} disabled={locked} /></Field>
        {locked && <p className="muted">Locked because transactions exist.</p>}
        <Field label="Time zone"><TimezoneSelect value={timezone} onChange={setTimezone} /></Field>
        <Field label="Date format">
          <select value={dateFormat} onChange={e => setDateFormat(e.target.value as DateFormat)}>
            {DATE_FORMATS.map(([value, name]) => <option key={value} value={value}>{name} ({dateExample(value, today)})</option>)}
          </select>
        </Field>
        <button className="button primary" disabled={!changed}
          onClick={() => save('settings', { ...settings, baseCurrency, timezone, dateFormat } as Settings, 'Saved')}>Save</button>
      </section>
      <section className="card stack narrow">
        <h2>Your data</h2>
        <div className="row">
          <button className="button" onClick={() => download(`transactions-${today}.csv`, exportCsv(all, data.categories, settings.baseCurrency), 'text/csv')}>
            <Download size={16} /> Transactions (CSV)
          </button>
          <button className="button" onClick={() => download(`finance-backup-${today}.json`, JSON.stringify(data, null, 2), 'application/json')}>
            <Download size={16} /> Everything (JSON)
          </button>
        </div>
      </section>
      <section className="card stack narrow">
        <h2>Feedback</h2>
        <p className="muted">Have a feature request or found a bug? <FeedbackLink /></p>
      </section>
      <section className="card stack narrow">
        <h2>Account</h2>
        <button className="button" onClick={onSignOut}><LogOut size={16} /> Sign out</button>
      </section>
    </>
  );
}
