import { BeldenApiClient } from '@belden/api-client';

const ACCESS_TOKEN_KEY = 'belden.provider.accessToken';

export function getStoredAccessToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(ACCESS_TOKEN_KEY);
}

export function storeAccessToken(token: string): void {
  window.localStorage.setItem(ACCESS_TOKEN_KEY, token);
}

export function clearAccessToken(): void {
  window.localStorage.removeItem(ACCESS_TOKEN_KEY);
}

export const apiClient = new BeldenApiClient({
  baseUrl: process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:3000/api/v1',
  getAccessToken: () => getStoredAccessToken(),
  onUnauthorized: () => {
    clearAccessToken();
    if (typeof window !== 'undefined') window.location.href = '/login';
  },
});
