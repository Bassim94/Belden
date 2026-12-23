import type { ReactElement, ReactNode } from 'react';

export interface AppShellNavItem {
  label: string;
  href: string;
  active?: boolean;
}

export interface AppShellProps {
  appName: string;
  navItems: AppShellNavItem[];
  userName?: string | null;
  userRoleLabel?: string | null;
  onSignOut?: () => void;
  headerExtra?: ReactNode;
  children: ReactNode;
}

/**
 * Shared console layout: a left nav + a top bar showing who's signed in, used by every staff-
 * facing web app (admin-web, provider-web, property-manager-web) so they share one look rather
 * than each hand-rolling its own page chrome. Nav links are plain <a> (this package has no
 * Next.js dependency) — a full page nav between a handful of top-level sections in an internal
 * console is an acceptable trade for keeping this package framework-agnostic.
 */
export function AppShell({
  appName,
  navItems,
  userName,
  userRoleLabel,
  onSignOut,
  headerExtra,
  children,
}: AppShellProps): ReactElement {
  return (
    <div className="flex min-h-screen bg-gray-50 dark:bg-gray-950">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-gray-200 bg-white px-4 py-6 dark:border-gray-800 dark:bg-gray-900 sm:flex">
        <div className="mb-8 px-2 text-base font-semibold leading-tight text-gray-900 dark:text-gray-50">
          {appName}
        </div>
        <nav className="flex flex-1 flex-col gap-1">
          {navItems.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className={`rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                item.active
                  ? 'bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-200'
                  : 'text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800'
              }`}
            >
              {item.label}
            </a>
          ))}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-gray-200 bg-white px-6 py-3 dark:border-gray-800 dark:bg-gray-900">
          <span className="text-base font-semibold text-gray-900 dark:text-gray-50 sm:hidden">{appName}</span>
          <div className="flex flex-1 items-center justify-end gap-3">
            {headerExtra}
            {(userName || userRoleLabel) && (
              <div className="text-right text-sm leading-tight">
                {userName && <p className="font-medium text-gray-900 dark:text-gray-50">{userName}</p>}
                {userRoleLabel && <p className="text-xs text-gray-500 dark:text-gray-400">{userRoleLabel}</p>}
              </div>
            )}
            {onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                className="text-sm font-medium text-brand-600 hover:underline dark:text-brand-400"
              >
                Sign out
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 overflow-y-auto px-6 py-8">
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
