import { FormEvent, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Send, UserPlus } from 'lucide-react';
import { useStore } from '../data/store';
import { formatDate } from '../lib/dates';
import type { User } from '../lib/types';
import { Empty, PageHeader } from '../ui/controls';

const statusOf = (user: User) => {
  if (!user.enabled) return { label: 'Disabled', className: 'badge' };
  if (user.status === 'CONFIRMED') return { label: 'Active', className: 'badge ok' };
  return { label: 'Invited', className: 'badge pending' };
};

export function AdminPage() {
  const { api, notify } = useStore();
  const users = useQuery({ queryKey: ['users'], queryFn: api.listUsers, gcTime: 0 });
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);

  async function invite(address: string, resend = false) {
    setBusy(true);
    try {
      await api.inviteUser(address, resend);
      notify(`Invite sent to ${address}`);
      if (!resend) setEmail('');
      await users.refetch();
    } catch (e) {
      notify((e as Error).message, true);
    }
    setBusy(false);
  }

  const submit = (e: FormEvent) => { e.preventDefault(); invite(email.trim()); };
  const sorted = [...users.data ?? []].sort((a, b) => a.email.localeCompare(b.email));

  return (
    <>
      <PageHeader title="Admin" />
      <form className="invite" onSubmit={submit}>
        <input type="email" required maxLength={128} placeholder="friend@example.com" aria-label="Email to invite"
          value={email} onChange={e => setEmail(e.target.value)} />
        <button className="button primary" disabled={busy}><UserPlus size={16} /> Invite</button>
      </form>
      <p className="summary-line">They get an email with a temporary password. Their data is private to them.</p>
      <div className="card flush">
        {users.isPending && <Empty title="Loading…" />}
        {users.isError && (
          <Empty title={(users.error as Error).message}>
            <button type="button" className="button" onClick={() => users.refetch()}>Retry</button>
          </Empty>
        )}
        <ul className="list">
          {sorted.map(user => {
            const status = statusOf(user);
            return (
              <li key={user.email} className="user-row">
                <span className="list-main">
                  <span className="truncate">{user.email}</span>
                  {user.createdAt && <small>Added {formatDate(user.createdAt.slice(0, 10))}</small>}
                </span>
                {user.status === 'FORCE_CHANGE_PASSWORD' && user.enabled && (
                  <button type="button" className="icon-button" disabled={busy} title="Resend invite"
                    aria-label={`Resend invite to ${user.email}`} onClick={() => invite(user.email, true)}>
                    <Send size={15} />
                  </button>
                )}
                <span className={status.className}>{status.label}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </>
  );
}
