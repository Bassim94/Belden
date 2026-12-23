'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { AppShell } from '@belden/ui-web';
import { SYSTEM_ROLE_DISPLAY_NAMES, type SystemRoleKey } from '@belden/shared-types';
import { useLocale } from '@/lib/locale-provider';
import { apiClient, clearAccessToken, getStoredAccessToken } from '@/lib/api';

interface Principal {
  userId: string;
  fullName: string | null;
  email: string | null;
  roles: Array<{ roleKey: string }>;
}

const NAV_ITEMS = [
  { label: 'Dashboard', href: '/dashboard' },
  { label: 'Pending Approvals', href: '/pending-approvals' },
];

/**
 * Every authenticated property-manager-web page renders inside this shell: it owns the
 * "redirect to /login if no token" guard and the signed-in-as header, mirroring admin-web's
 * and provider-web's ConsoleShell.
 */
export function ConsoleShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { locale, setLocale } = useLocale();
  const [principal, setPrincipal] = useState<Principal | null>(null);

  useEffect(() => {
    if (!getStoredAccessToken()) {
      router.push('/login');
      return;
    }
    apiClient
      .get<Principal>('/auth/me')
      .then(setPrincipal)
      .catch(() => {
        clearAccessToken();
        router.push('/login');
      });
  }, [router]);

  const signOut = (): void => {
    clearAccessToken();
    router.push('/login');
  };

  const roleKey = principal?.roles[0]?.roleKey as SystemRoleKey | undefined;
  const roleLabel = roleKey ? SYSTEM_ROLE_DISPLAY_NAMES[roleKey]?.[locale] : undefined;

  return (
    <AppShell
      appName="Belden — Property Manager Portal"
      navItems={NAV_ITEMS.map((item) => ({ ...item, active: pathname?.startsWith(item.href) ?? false }))}
      userName={principal?.fullName ?? principal?.email ?? undefined}
      userRoleLabel={roleLabel}
      onSignOut={signOut}
      headerExtra={
        <button
          type="button"
          onClick={() => setLocale(locale === 'en' ? 'ar' : 'en')}
          className="rounded-md border border-gray-300 px-2 py-1 text-xs text-gray-600 hover:bg-gray-100 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
        >
          {locale === 'en' ? 'العربية' : 'English'}
        </button>
      }
    >
      {children}
    </AppShell>
  );
}
