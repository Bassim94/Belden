import en from './dictionaries/en.json';
import ar from './dictionaries/ar.json';

export type SupportedLocale = 'en' | 'ar';

export const RTL_LOCALES: ReadonlySet<SupportedLocale> = new Set(['ar']);

export function isRtl(locale: SupportedLocale): boolean {
  return RTL_LOCALES.has(locale);
}

export const dictionaries: Record<SupportedLocale, typeof en> = { en, ar };

/**
 * Minimal dot-path translator shared by every web/mobile client, e.g. t('auth.signIn', 'ar').
 * Falls back to the key itself if missing, and to English if the Arabic string is absent —
 * this keeps the UI from ever rendering a blank label.
 */
export function t(key: string, locale: SupportedLocale = 'en'): string {
  const resolve = (dict: Record<string, unknown>): string | undefined =>
    key.split('.').reduce<unknown>((acc, part) => {
      if (acc && typeof acc === 'object' && part in (acc as Record<string, unknown>)) {
        return (acc as Record<string, unknown>)[part];
      }
      return undefined;
    }, dict) as string | undefined;

  return resolve(dictionaries[locale]) ?? resolve(dictionaries.en) ?? key;
}
