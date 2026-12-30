import type {
  AssetLoan,
  AuthUser,
  FinanceEntry,
  FoodProgram,
  PortalSnapshot,
  Publication,
  RtAccountSummary,
} from '../types';
import { staticApi } from './staticStore';

export interface AuthStatusResponse {
  needsSetup: boolean;
  envConfigured: boolean;
  hasRtAccounts: boolean;
  user: AuthUser | null;
}

const STATIC_MODE_ENV = import.meta.env.VITE_STATIC_MODE === 'true';
let useStaticFallback = STATIC_MODE_ENV;

async function requestJson<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null,
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error('BACKEND_UNAVAILABLE');
  }

  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Permintaan gagal (${res.status})`);
  }
  return data;
}

async function withFallback<T>(
  remoteCall: () => Promise<T>,
  staticCall: () => Promise<T>,
): Promise<T> {
  if (useStaticFallback) {
    return staticCall();
  }
  try {
    return await remoteCall();
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (
      msg === 'BACKEND_UNAVAILABLE' ||
      err instanceof TypeError // network failure when served statically without Express
    ) {
      useStaticFallback = true;
      return staticCall();
    }
    throw err;
  }
}

export const api = {
  isStaticMode: () => useStaticFallback,

  getPortal: () =>
    withFallback(
      () => requestJson<PortalSnapshot>('/api/portal'),
      () => staticApi.getPortal(),
    ),

  getAuthStatus: (token?: string | null) =>
    withFallback(
      () => requestJson<AuthStatusResponse>('/api/auth/status', {}, token),
      () => staticApi.getAuthStatus(token),
    ),

  setupAdminRw: (payload: { username: string; password: string; displayName?: string }) =>
    withFallback(
      () =>
        requestJson<{ token: string; user: AuthUser }>('/api/auth/setup', {
          method: 'POST',
          body: JSON.stringify(payload),
        }),
      () => staticApi.setupAdminRw(payload),
    ),

  login: (payload: { username: string; password: string }) =>
    withFallback(
      () =>
        requestJson<{ token: string; user: AuthUser }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify(payload),
        }),
      () => staticApi.login(payload),
    ),

  logout: (token?: string | null) =>
    withFallback(
      () => requestJson<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }, token),
      () => staticApi.logout(token),
    ),

  getRtAccounts: (token: string) =>
    withFallback(
      () => requestJson<{ accounts: RtAccountSummary[] }>('/api/admin/rt-accounts', {}, token),
      () => staticApi.getRtAccounts(token),
    ),

  createRtAccount: (
    payload: { username: string; password: string; rtLabel: string },
    token: string,
  ) =>
    withFallback(
      () =>
        requestJson<{ account: RtAccountSummary; updated?: boolean }>(
          '/api/admin/rt-accounts',
          { method: 'POST', body: JSON.stringify(payload) },
          token,
        ),
      () => staticApi.createRtAccount(payload, token),
    ),

  saveRtAccountsBatch: (
    accounts: Array<{ username: string; password: string; rtLabel: string }>,
    token: string,
  ) =>
    withFallback(
      () =>
        requestJson<{ accounts: RtAccountSummary[]; savedCount: number }>(
          '/api/admin/rt-accounts/batch',
          { method: 'PUT', body: JSON.stringify({ accounts }) },
          token,
        ),
      () => staticApi.saveRtAccountsBatch(accounts, token),
    ),

  deleteRtAccount: (id: string, token: string) =>
    withFallback(
      () =>
        requestJson<{ ok: boolean }>(`/api/admin/rt-accounts/${id}`, { method: 'DELETE' }, token),
      () => staticApi.deleteRtAccount(id, token),
    ),

  createPublication: (payload: Partial<Publication>, token: string) =>
    withFallback(
      () =>
        requestJson<{ publication: Publication }>(
          '/api/publications',
          { method: 'POST', body: JSON.stringify(payload) },
          token,
        ),
      () => staticApi.createPublication(payload, token),
    ),

  updatePublication: (id: string, payload: Partial<Publication>, token: string) =>
    withFallback(
      () =>
        requestJson<{ publication: Publication }>(
          `/api/publications/${id}`,
          { method: 'PUT', body: JSON.stringify(payload) },
          token,
        ),
      () => staticApi.updatePublication(id, payload, token),
    ),

  deletePublication: (id: string, token: string) =>
    withFallback(
      () => requestJson<{ ok: boolean }>(`/api/publications/${id}`, { method: 'DELETE' }, token),
      () => staticApi.deletePublication(id, token),
    ),

  createFinanceEntry: (payload: Partial<FinanceEntry>, token: string) =>
    withFallback(
      () =>
        requestJson<{ entry: FinanceEntry }>(
          '/api/finance',
          { method: 'POST', body: JSON.stringify(payload) },
          token,
        ),
      () => staticApi.createFinanceEntry(payload, token),
    ),

  updateFinanceEntry: (id: string, payload: Partial<FinanceEntry>, token: string) =>
    withFallback(
      () =>
        requestJson<{ entry: FinanceEntry }>(
          `/api/finance/${id}`,
          { method: 'PUT', body: JSON.stringify(payload) },
          token,
        ),
      () => staticApi.updateFinanceEntry(id, payload, token),
    ),

  deleteFinanceEntry: (id: string, token: string) =>
    withFallback(
      () => requestJson<{ ok: boolean }>(`/api/finance/${id}`, { method: 'DELETE' }, token),
      () => staticApi.deleteFinanceEntry(id, token),
    ),

  createLoan: (
    payload: {
      applicantName: string;
      block: string;
      rt: string;
      purpose: string;
      itemType: string;
      itemCustom?: string;
      quantity: number;
      borrowDate: string;
      returnDate: string;
      donationAmount: number;
    },
    token: string,
  ) =>
    withFallback(
      () =>
        requestJson<{ loan: AssetLoan; financeEntry: FinanceEntry | null }>(
          '/api/loans',
          { method: 'POST', body: JSON.stringify(payload) },
          token,
        ),
      () => staticApi.createLoan(payload, token),
    ),

  approveLoan: (id: string, token: string) =>
    withFallback(
      () =>
        requestJson<{ loan: AssetLoan; financeEntry: FinanceEntry | null }>(
          `/api/loans/${id}/approve`,
          { method: 'PATCH' },
          token,
        ),
      () => staticApi.approveLoan(id, token),
    ),

  rejectLoan: (id: string, token: string) =>
    withFallback(
      () =>
        requestJson<{ loan: AssetLoan }>(`/api/loans/${id}/reject`, { method: 'PATCH' }, token),
      () => staticApi.rejectLoan(id, token),
    ),

  deleteLoan: (id: string, token: string) =>
    withFallback(
      () => requestJson<{ ok: boolean }>(`/api/loans/${id}`, { method: 'DELETE' }, token),
      () => staticApi.deleteLoan(id, token),
    ),

  updateFoodProgram: (payload: Omit<FoodProgram, 'updatedAt'>, token: string) =>
    withFallback(
      () =>
        requestJson<{ foodProgram: FoodProgram }>(
          '/api/food-program',
          { method: 'PATCH', body: JSON.stringify(payload) },
          token,
        ),
      () => staticApi.updateFoodProgram(payload, token),
    ),
};
