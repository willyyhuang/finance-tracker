import { FormEvent, useEffect, useMemo, useState } from 'react';
import { QueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { del, get, set } from 'idb-keyval';
import { Fingerprint, Wallet } from 'lucide-react';
import {
  associateWebAuthnCredential, confirmSignIn, getCurrentUser,
  listWebAuthnCredentials, signIn, signOut, updatePassword,
} from 'aws-amplify/auth';
import { createApi } from './api';
import { StoreProvider } from './data/store';
import { Shell } from './Shell';
import { Field } from './ui/controls';

type State = 'loading' | 'signedOut' | 'needsPasskey' | 'ready';
const randomPassword = () => `${crypto.randomUUID()}Aa1!`;
const WEEK = 7 * 24 * 60 * 60 * 1000;
const cacheKey = (userId: string) => `finance-cache-${userId}`;

export default function App({ apiUrl }: { apiUrl: string }) {
  const [state, setState] = useState<State>('loading');
  const [userId, setUserId] = useState('');
  const [email, setEmail] = useState(() => localStorage.getItem('email') ?? '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function refresh() {
    let user;
    try { user = await getCurrentUser(); } catch { return setState('signedOut'); }
    setUserId(user.userId);
    if (!navigator.onLine && localStorage.getItem('passkey') === user.userId) return setState('ready');
    const { credentials } = await listWebAuthnCredentials();
    if (credentials.length) localStorage.setItem('passkey', user.userId);
    setState(credentials.length ? 'ready' : 'needsPasskey');
  }
  useEffect(() => { refresh().catch(e => { setError(e.message); setState('signedOut'); }); }, []);

  async function run(action: () => Promise<void>) {
    setError('');
    setBusy(true);
    try { await action(); localStorage.setItem('email', email); await refresh(); }
    catch (e) { setError((e as Error).message); }
    setBusy(false);
  }

  const passkeySignIn = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      const r = await signIn({ username: email, options: { authFlowType: 'USER_AUTH', preferredChallenge: 'WEB_AUTHN' } });
      if (!r.isSignedIn) throw new Error('No passkey for this account yet. Use first-time setup.');
    });
  };

  // One-time setup: password in, passkey out
  const firstSignIn = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      let current = password;
      let r = await signIn({ username: email, password: current });
      if (r.nextStep.signInStep === 'CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED') {
        current = randomPassword();
        r = await confirmSignIn({ challengeResponse: current });
      }
      if (!r.isSignedIn) throw new Error('Sign-in could not be completed');
      setPassword(current);
    });
  };

  const createPasskey = () => run(async () => {
    await associateWebAuthnCredential();
    if (password) await updatePassword({ oldPassword: password, newPassword: randomPassword() });
    setPassword('');
  });

  const leave = () => run(async () => {
    await del(cacheKey(userId));
    await signOut();
  });

  // after a password sign-in (setup or recovery), always register a passkey first
  if (state === 'ready' && !password) return <Workspace key={userId} apiUrl={apiUrl} userId={userId} onSignOut={leave} />;
  if (state === 'loading') return <main className="center-screen"><div className="spinner" role="status" aria-label="Loading" /></main>;
  return (
    <main className="center-screen">
      <div className="card stack auth">
        <span className="logo large"><Wallet size={24} /></span>
        <h1>Finance Tracker</h1>
        {state === 'signedOut' ? <>
          <form className="stack" onSubmit={passkeySignIn}>
            <Field label="Email"><input type="email" autoComplete="username webauthn" value={email} onChange={e => setEmail(e.target.value)} required /></Field>
            <button className="button primary" disabled={busy}><Fingerprint size={17} /> Sign in with passkey</button>
          </form>
          <details>
            <summary>First-time setup</summary>
            <form className="stack" onSubmit={firstSignIn}>
              <Field label="Temporary password"><input type="password" value={password} onChange={e => setPassword(e.target.value)} required /></Field>
              <button className="button" disabled={busy || !email}>Continue</button>
            </form>
          </details>
        </> : <>
          <p className="muted">Create a passkey to sign in from now on.</p>
          <button className="button primary" onClick={createPasskey} disabled={busy}><Fingerprint size={17} /> Create passkey</button>
        </>}
        {error && <p role="alert" className="error-text">{error}</p>}
      </div>
    </main>
  );
}

function Workspace({ apiUrl, userId, onSignOut }: { apiUrl: string; userId: string; onSignOut: () => void }) {
  const api = useMemo(() => createApi(apiUrl), [apiUrl]);
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { gcTime: WEEK, staleTime: 30_000, retry: 1 } } }));
  const [persister] = useState(() => createAsyncStoragePersister({
    key: cacheKey(userId),
    storage: { getItem: k => get<string>(k).then(v => v ?? null), setItem: set, removeItem: del },
  }));
  return (
    <PersistQueryClientProvider client={client} persistOptions={{ persister, maxAge: WEEK, buster: 'v1' }}>
      <StoreProvider api={api}><Shell onSignOut={onSignOut} /></StoreProvider>
    </PersistQueryClientProvider>
  );
}
