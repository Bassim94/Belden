import type { HTMLAttributes, ReactElement } from 'react';

export function Card({ className = '', ...rest }: HTMLAttributes<HTMLDivElement>): ReactElement {
  return (
    <div
      className={`rounded-xl border border-gray-200 bg-white shadow-sm dark:border-gray-800 dark:bg-gray-900 ${className}`}
      {...rest}
    />
  );
}
