import type { Metadata } from 'next';
import { LocaleProvider } from '@/lib/locale-provider';
import './globals.css';

export const metadata: Metadata = {
  title: 'Belden — Property Manager Portal',
  description: 'Belden property manager portal',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" dir="ltr">
      <body>
        <LocaleProvider>{children}</LocaleProvider>
      </body>
    </html>
  );
}
