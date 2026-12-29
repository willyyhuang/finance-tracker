import { useEffect, useState } from 'react';
import { ArrowLeftRight, LayoutDashboard, Plus, Repeat, Settings as SettingsIcon, Shapes, Users, Wallet, WifiOff } from 'lucide-react';
import { useStore } from './data/store';
import { AdminPage } from './pages/AdminPage';
import { Categories } from './pages/Categories';
import { Dashboard } from './pages/Dashboard';
import { RecurringPage } from './pages/RecurringPage';
import { SettingsPage, TimezoneSelect } from './pages/SettingsPage';
import { Transactions } from './pages/Transactions';
import { CurrencySelect, Field, Modal } from './ui/controls';
import { TransactionForm } from './ui/TransactionForm';

const PAGES = [
  { path: '', label: 'Overview', icon: LayoutDashboard },
  { path: 'transactions', label: 'Transactions', icon: ArrowLeftRight },
  { path: 'recurring', label: 'Recurring', icon: Repeat },
  { path: 'categories', label: 'Categories', icon: Shapes },
  { path: 'settings', label: 'Settings', icon: SettingsIcon },
];

const ADMIN_PAGE = { path: 'admin', label: 'Admin', icon: Users };

const currentPath = () => location.hash.replace(/^#\/?/, '');

function useHashPath() {
  const [path, setPath] = useState(currentPath);
  useEffect(() => {
    const onChange = () => { setPath(currentPath()); window.scrollTo(0, 0); };
    addEventListener('hashchange', onChange);
    return () => removeEventListener('hashchange', onChange);
  }, []);
  return path;
}

function useOnline() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    addEventListener('online', update);
    addEventListener('offline', update);
    return () => { removeEventListener('online', update); removeEventListener('offline', update); };
  }, []);
  return online;
}

function useAddShortcut(open: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).closest('input, select, textarea, dialog');
      if (e.key.toLowerCase() !== 'n' || typing || e.metaKey || e.ctrlKey || e.altKey) return;
      e.preventDefault();
      open();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [open]);
}

const openFromUrl = () => new URLSearchParams(location.search).has('add');
const openDialog = (set: (v: boolean) => void) => () => set(true);

export function Shell({ onSignOut }: { onSignOut: () => void }) {
  const { data, query, toasts, isAdmin } = useStore();
  const pages = isAdmin ? [...PAGES, ADMIN_PAGE] : PAGES;
  const [path, search = ''] = useHashPath().split('?');
  const online = useOnline();
  const [adding, setAdding] = useState(openFromUrl);
  const [open] = useState(() => openDialog(setAdding));
  useAddShortcut(open);

  const close = () => {
    setAdding(false);
    if (openFromUrl()) history.replaceState(null, '', location.pathname + location.hash);
  };

  if (!query.data) {
    return (
      <main className="center-screen">
        {query.isError
          ? <><p role="alert">{(query.error as Error).message}</p><button className="button" onClick={() => query.refetch()}>Retry</button></>
          : <div className="spinner" role="status" aria-label="Loading" />}
      </main>
    );
  }

  return (
    <>
      {!data.settings ? <Onboarding /> : (
        <div className="layout">
          <nav className="sidebar" aria-label="Main">
            <div className="brand"><span className="logo"><Wallet size={17} /></span> Finance</div>
            <button className="button primary add" onClick={open}><Plus size={16} /> Add <kbd>N</kbd></button>
            {pages.map(({ path: p, label, icon: Icon }) => (
              <a key={p} href={`#/${p}`} aria-current={p === path ? 'page' : undefined}><Icon size={18} /><span>{label}</span></a>
            ))}
          </nav>
          <main className="content">
            {!online && <p className="offline"><WifiOff size={15} /> Offline. Showing saved data.</p>}
            {path === 'transactions' ? <Transactions key={search} initialCategory={new URLSearchParams(search).get('category') ?? ''} />
              : path === 'recurring' ? <RecurringPage />
                : path === 'categories' ? <Categories />
                  : path === 'admin' && isAdmin ? <AdminPage />
                  : path === 'settings' ? <SettingsPage onSignOut={onSignOut} />
                    : <Dashboard />}
          </main>
          <button className="fab" onClick={open} aria-label="Add transaction"><Plus size={24} /></button>
          {adding && <Modal title="New transaction" onClose={close}><TransactionForm onDone={close} /></Modal>}
        </div>
      )}
      <div className="toasts" aria-live="polite">
        {toasts.map(t => <div key={t.id} className={t.isError ? 'toast error' : 'toast'}>{t.text}</div>)}
      </div>
    </>
  );
}

function Onboarding() {
  const { setUp } = useStore();
  const [currency, setCurrency] = useState('CAD');
  const [timezone, setTimezone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
  const [busy, setBusy] = useState(false);
  return (
    <main className="center-screen">
      <form className="card stack auth" onSubmit={async e => { e.preventDefault(); setBusy(true); await setUp(currency, timezone); setBusy(false); }}>
        <span className="logo large"><Wallet size={24} /></span>
        <h1>Welcome</h1>
        <p className="muted">Totals are shown in your base currency. It locks after your first transaction.</p>
        <Field label="Base currency"><CurrencySelect value={currency} onChange={setCurrency} /></Field>
        <Field label="Time zone"><TimezoneSelect value={timezone} onChange={setTimezone} /></Field>
        <button className="button primary" disabled={busy}>{busy ? 'Setting up…' : 'Get started'}</button>
      </form>
    </main>
  );
}
