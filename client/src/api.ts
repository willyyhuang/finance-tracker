import { fetchAuthSession } from 'aws-amplify/auth';
import type { Api, RawItem } from './lib/types';

export function createApi(apiUrl: string): Api {
  async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const token = (await fetchAuthSession()).tokens?.idToken?.toString();
    const res = await fetch(`${apiUrl}${path}`, {
      method,
      headers: { authorization: `Bearer ${token}`, ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error ?? `Request failed (${res.status})`), { status: res.status });
    return data as T;
  }
  return {
    list: () => request('GET', '/items'),
    isAdmin: async () => {
      const groups = (await fetchAuthSession()).tokens?.idToken?.payload['cognito:groups'];
      return Array.isArray(groups) && groups.includes('admins');
    },
    listUsers: () => request('GET', '/admin/users'),
    inviteUser: (email, resend) => request('POST', '/admin/users', { email, resend }),
    put: (kind, item) => request<RawItem>('PUT', `/items/${kind}/${item.id}`, item),
    remove: (kind, id) => request('DELETE', `/items/${kind}/${id}`),
    importTransactions: transactions => request('POST', '/import', { transactions }),
  };
}
