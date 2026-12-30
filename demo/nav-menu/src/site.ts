import type { NavPagesOptions } from './nav-menu'

/** The languages, the first one without a prefix in the address. */
export const LOCALES = ['en', 'de'] as const
export type Locale = (typeof LOCALES)[number]
export const DEFAULT_LOCALE: Locale = 'en'

/** The header is a page too, edited in the same editor, but nobody visits it at an address. */
export const HEADER_SLUG = 'site-header'

/** `/de/shows` → `de` and `shows`; `/shows` → `en` and `shows`. */
export const splitPath = (segments: string[] = []): { locale: Locale; slug: string } => {
  const [first, ...rest] = segments
  return (LOCALES as readonly string[]).includes(first ?? '') && first !== DEFAULT_LOCALE
    ? { locale: first as Locale, slug: rest.join('/') }
    : { locale: DEFAULT_LOCALE, slug: segments.join('/') }
}

/** What the menu needs to know about this site's pages: their address, and which to leave out. */
export const NAV_PAGES: NavPagesOptions = {
  collection: 'pages',
  pagePath: (page, locale) => {
    const prefix = locale && locale !== DEFAULT_LOCALE ? `/${locale}` : ''
    return page.isHomepage ? prefix || '/' : `${prefix}/${String(page.slug ?? '')}`
  },
  hidden: (page) => page.slug === HEADER_SLUG,
  // The flags of the languages entry. A code with a country picks its flag by itself (`en-US` 🇺🇸,
  // `en-GB` 🇬🇧, `de-CH` 🇨🇭); a plain `en` or `de` needs a country, or gets a common guess.
  flags: { en: 'GB', de: 'DE' },
}
