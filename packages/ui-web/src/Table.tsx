import type { HTMLAttributes, ReactElement, TdHTMLAttributes, ThHTMLAttributes } from 'react';

export function Table({ className = '', ...rest }: HTMLAttributes<HTMLTableElement>): ReactElement {
  return (
    <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-gray-800">
      <table className={`w-full border-collapse text-left text-sm ${className}`} {...rest} />
    </div>
  );
}

export function Thead({ className = '', ...rest }: HTMLAttributes<HTMLTableSectionElement>): ReactElement {
  return (
    <thead
      className={`bg-gray-50 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:bg-gray-900/60 dark:text-gray-400 ${className}`}
      {...rest}
    />
  );
}

export function Tbody({ className = '', ...rest }: HTMLAttributes<HTMLTableSectionElement>): ReactElement {
  return <tbody className={`divide-y divide-gray-100 bg-white dark:divide-gray-800 dark:bg-gray-900 ${className}`} {...rest} />;
}

export function Tr({
  className = '',
  clickable = false,
  ...rest
}: HTMLAttributes<HTMLTableRowElement> & { clickable?: boolean }): ReactElement {
  return (
    <tr
      className={`${clickable ? 'cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800/60' : ''} ${className}`}
      {...rest}
    />
  );
}

export function Th({ className = '', ...rest }: ThHTMLAttributes<HTMLTableCellElement>): ReactElement {
  return <th className={`px-4 py-3 font-semibold ${className}`} {...rest} />;
}

export function Td({ className = '', ...rest }: TdHTMLAttributes<HTMLTableCellElement>): ReactElement {
  return <td className={`px-4 py-3 text-gray-700 dark:text-gray-200 ${className}`} {...rest} />;
}
