/**
 * The entries of a navigation, and what they turn into on the page.
 *
 * Plain module without imports: the server reads it to know which pages to load, the browser to
 * draw the menu. Nothing in here knows the site; see `../plugins/nav-menu.ts` for that part.
 */

/** Where the editor reads the pages from, below Payload's API route. See `plugin.ts`. */
export const NAV_PAGES_ENDPOINT = '/nav-menu/pages'

/** And the addresses of every page per language, for `languages` entries. */
export const NAV_LANGUAGES_ENDPOINT = '/nav-menu/languages'

/** How deep a menu goes: an entry, its submenu, and one more level. */
export const MAX_DEPTH = 3

/**
 * The hidden prop the pages of a menu travel in, filled on the server by `./server` for the public
 * page and the editor's Preview. The editor's canvas has none and reads them from the context.
 */
export const NAV_DATA_PROP = '_nav'

/** What a menu needs besides its own props. */
export type NavData = {
  pages: NavPages
  languages?: NavLanguages
  /** The address of the page being shown, for marking the current entry. */
  path?: string
}

/** A copy of the page data with `navData` in every menu, at any depth. */
export const withNavData = <T,>(data: T, navData: NavData, blockName = 'NavMenu'): T => {
  const visit = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(visit)
    if (!isObject(value)) return value
    const copy = Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, visit(inner)]))
    if (copy.type === blockName && isObject(copy.props))
      copy.props = { ...copy.props, [NAV_DATA_PROP]: navData }
    return copy
  }
  return visit(data) as T
}

export type NavDevice = 'phone' | 'tablet' | 'desktop'

type Common = {
  newTab?: boolean
  button?: boolean
  hideOn?: NavDevice[]
}

/** One page, by id. The address and, without a label of its own, the title come from the page. */
export type PageItem = Common & { kind: 'page'; page?: string; label?: string; items?: NavItem[] }

/** The pages one level below a page, each an entry of its own, in place of this one. */
export type ChildrenItem = Common & { kind: 'children'; page?: string; sort?: 'title' | 'created' }

/** Any address: another site, an anchor, mailto:, a path typed by hand. */
export type LinkItem = Common & { kind: 'link'; label?: string; href?: string; items?: NavItem[] }

/** No target of its own, only opens its entries. */
export type GroupItem = Common & { kind: 'group'; label?: string; items?: NavItem[] }

/**
 * The page being shown, in each language of the site in which it is online, each an entry of its
 * own in place of this one. Nothing when the page is online in fewer than two languages.
 */
export type LanguagesItem = Common & {
  kind: 'languages'
  /** "DE" or "Deutsch". */
  show?: 'code' | 'name'
  /** Leaves out the language of the visit; otherwise it is there, marked as the current one. */
  hideCurrent?: boolean
  /** A flag before each language, as the site maps languages to flags. */
  flags?: boolean
  /**
   * Side by side and set off from the other entries ("row", the default), or the current language
   * opening the others ("dropdown").
   */
  layout?: 'row' | 'dropdown'
}

export type NavItem = PageItem | ChildrenItem | LinkItem | GroupItem | LanguagesItem

export const ITEM_KINDS = ['page', 'children', 'link', 'group', 'languages'] as const

/** Kinds that stand for several entries, so they cannot open a submenu of their own. */
export const EXPANDING_KINDS: readonly string[] = ['children', 'languages']

/** A page as a menu sees it, in the language of the visit. */
export type NavPage = {
  title: string
  path: string
  /** When it was created, ISO 8601: the order of `children` entries that ask for it. */
  created: string
  /** False only in the editor, which lists drafts too. */
  online: boolean
  /** The homepage, at `/` or `/fr`: every page of its language lies below it. */
  home?: boolean
  /** Ids of the pages one level below. Only there for the pages a `children` entry names. */
  children?: string[]
}

/** The pages a layout's menus need, by id. */
export type NavPages = Record<string, NavPage>

/** A language of the site, with its name in that language, and the flag the site gives it. */
export type NavLanguage = { code: string; label: string; flag?: string }

/**
 * The country whose flag stands for a language when the site names none. A language is no country,
 * so this is only a guess: a site with Swiss German or American English says so in `flags`.
 */
const FLAG_COUNTRY: Record<string, string> = {
  en: 'GB', de: 'DE', fr: 'FR', it: 'IT', es: 'ES', pt: 'PT', nl: 'NL', da: 'DK', sv: 'SE',
  nb: 'NO', no: 'NO', fi: 'FI', pl: 'PL', cs: 'CZ', el: 'GR', ja: 'JP', zh: 'CN', ko: 'KR',
  uk: 'UA', ru: 'RU', tr: 'TR', ar: 'SA', he: 'IL', hu: 'HU', ro: 'RO',
}

/**
 * A language's code as the menu shows it: `EN` for `en-US`, unless another language of the site is
 * English too (`en-GB`); then the whole code, `EN-US`.
 */
export const codeLabel = (code: string, locales: { code: string }[]): string => {
  const language = code.split(/[-_]/)[0]
  const shared = locales.some((other) => other.code !== code && other.code.split(/[-_]/)[0] === language)
  return (shared ? code : language).toUpperCase()
}

/** A country code as a flag emoji, e.g. `CH` as 🇨🇭; nothing for anything else. */
export const flagEmoji = (country: string): string | undefined =>
  /^[a-z]{2}$/i.test(country)
    ? String.fromCodePoint(
        ...[...country.toUpperCase()].map((letter) => 0x1f1e6 + letter.charCodeAt(0) - 65),
      )
    : undefined

/**
 * The flag of a language: the site's own (an emoji, or a country code such as `CH`), the region
 * of the code (`de-CH`), or the guess above.
 */
export const flagOf = (code: string, flags: Record<string, string> = {}): string | undefined => {
  const own = flags[code]
  if (own) return flagEmoji(own) ?? own
  const [language, region] = code.split(/[-_]/)
  return flagEmoji(region ?? FLAG_COUNTRY[language.toLowerCase()] ?? '')
}

/** What a `languages` entry needs: only there when the site has several languages. */
export type NavLanguages = {
  /** The languages in the site's order. */
  locales: NavLanguage[]
  /** The language of the visit. */
  current: string
  /** Every page's address in each language it is online in, e.g. `{ en: '/shows', de: '/de/shows' }`. */
  pages: Record<string, string>[]
  /** The homepage's: it stands in for an address that is no page, such as a record's. */
  home?: Record<string, string>
}

/** An entry as it is drawn. */
export type ResolvedItem = {
  label: string
  href?: string
  newTab?: boolean
  button?: boolean
  hideOn?: NavDevice[]
  /** Its page is not online: only the editor shows such an entry, dimmed. */
  offline?: boolean
  /** The language of the entry's target, for a language entry. */
  lang?: string
  /** The flag before a language entry's label; screen readers skip it. */
  flag?: string
  /** Current only on exactly its own address: a language. */
  exact?: boolean
  /** The language switch: its links side by side (`languages`), or a submenu of them. */
  languageSwitch?: 'row' | 'dropdown'
  languages?: ResolvedItem[]
  /** The homepage, in any language: never marked as current, or it would be on every page. */
  home?: boolean
  items: ResolvedItem[]
}

/** The pages the menus of these layouts refer to. */
export type NavReferences = {
  /** Pages that are entries. */
  pages: string[]
  /** Pages whose sub-pages are entries. */
  parents: string[]
  /** Whether a menu shows the page in other languages, which needs every page's addresses. */
  languages?: boolean
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const isKnown = (value: unknown): value is NavItem =>
  isObject(value) && ITEM_KINDS.includes(value.kind as (typeof ITEM_KINDS)[number])

/** The entries of a block's props. Anything that is no entry of a known kind is left out. */
export const itemsOf = (props: Record<string, unknown>): NavItem[] =>
  Array.isArray(props.items) ? props.items.filter(isKnown) : []

const subItems = (item: NavItem): NavItem[] =>
  'items' in item && Array.isArray(item.items) ? item.items.filter(isKnown) : []

/** Whether any entry opens more entries. */
export const hasSubmenu = (items: NavItem[]): boolean =>
  items.some((item) => subItems(item).length > 0)

/**
 * The page references of the menus anywhere in these layouts: in the content, in zones and in the
 * slots of other blocks. Found by the block's name, wherever the block sits.
 */
export const navReferences = (layouts: unknown[], blockName = 'NavMenu'): NavReferences => {
  const pages = new Set<string>()
  const parents = new Set<string>()
  let languages = false

  const collectItems = (items: NavItem[], depth: number) => {
    if (depth > MAX_DEPTH) return
    for (const item of items) {
      if (item.kind === 'page' && item.page) pages.add(String(item.page))
      if (item.kind === 'children' && item.page) parents.add(String(item.page))
      if (item.kind === 'languages') languages = true
      collectItems(subItems(item), depth + 1)
    }
  }

  const visit = (value: unknown) => {
    if (Array.isArray(value)) {
      value.forEach(visit)
      return
    }
    if (!isObject(value)) return
    if (value.type === blockName && isObject(value.props)) collectItems(itemsOf(value.props), 1)
    Object.values(value).forEach(visit)
  }

  layouts.forEach(visit)
  return { pages: [...pages], parents: [...parents], ...(languages ? { languages } : {}) }
}

export const hasReferences = ({ pages, parents }: NavReferences): boolean =>
  pages.length > 0 || parents.length > 0

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

const common = (item: NavItem): Partial<ResolvedItem> => ({
  ...(item.newTab ? { newTab: true } : {}),
  ...(item.button ? { button: true } : {}),
  ...(item.hideOn?.length ? { hideOn: item.hideOn } : {}),
})

const label = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')

/** Where the entries are drawn: what a `languages` entry needs. */
export type ResolvePlace = {
  languages?: NavLanguages
  /** The address of the page being shown, as in `NavLanguages.pages`. */
  pathname?: string
}

/** The addresses of the page at `pathname` in its languages; the homepage's for any other address. */
const versionsOf = (
  { pages, home }: NavLanguages,
  pathname = '',
): Record<string, string> | undefined =>
  pages.find((page) => Object.values(page).includes(pathname)) ?? home

/**
 * The entries as they are drawn.
 *
 * A page that is missing from `pages` is left out: deleted, or not online in this language. In the
 * editor `pages` has the drafts too, marked as not online, and they come out marked as well.
 * A group whose entries all fell away goes with them. Deeper than `MAX_DEPTH` nothing is drawn.
 */
export const resolveItems = (
  items: NavItem[],
  pages: NavPages,
  place: ResolvePlace = {},
  depth = 1,
): ResolvedItem[] => {
  if (depth > MAX_DEPTH) return []

  return items.flatMap((item): ResolvedItem[] => {
    const below = () => resolveItems(subItems(item), pages, place, depth + 1)

    switch (item.kind) {
      case 'page': {
        const page = item.page ? pages[String(item.page)] : undefined
        if (!page) return []
        return [
          {
            label: label(item.label) || page.title,
            href: page.path,
            ...common(item),
            ...(page.online ? {} : { offline: true }),
            ...(page.home ? { home: true } : {}),
            items: below(),
          },
        ]
      }

      case 'children': {
        const parent = item.page ? pages[String(item.page)] : undefined
        const children = (parent?.children ?? [])
          .map((id) => pages[id])
          .filter((page): page is NavPage => Boolean(page))
        const sorted =
          item.sort === 'created'
            ? children.sort((a, b) => a.created.localeCompare(b.created))
            : children.sort((a, b) => collator.compare(a.title, b.title))
        // A row of buttons was never meant: only tab and devices carry over.
        return sorted.map((page) => ({
          label: page.title,
          href: page.path,
          ...common({ ...item, button: false }),
          ...(page.online ? {} : { offline: true }),
          items: [],
        }))
      }

      case 'link': {
        const href = label(item.href)
        const items = below()
        const text = label(item.label) || href
        if (!text || (!href && !items.length)) return []
        return [{ label: text, ...(href ? { href } : {}), ...common(item), items }]
      }

      case 'group': {
        const items = below()
        if (!label(item.label) || !items.length) return []
        return [{ label: label(item.label), ...common(item), items }]
      }

      case 'languages': {
        const { languages } = place
        if (!languages || languages.locales.length < 2) return []
        const versions = versionsOf(languages, place.pathname) ?? {}
        const nameOf = ({ code, label: name }: NavLanguage) =>
          item.show === 'name' ? name : codeLabel(code, languages.locales)
        const flagFor = ({ flag }: NavLanguage) => (item.flags && flag ? { flag } : {})
        // Nothing to switch to when the page is online in one language only.
        const online = languages.locales.filter(({ code }) => versions[code])
        if (online.length < 2) return []
        const links = online
          .filter(({ code }) => !(item.hideCurrent && code === languages.current))
          .map((locale) => ({
            label: nameOf(locale),
            ...flagFor(locale),
            href: versions[locale.code],
            lang: locale.code,
            exact: true,
            items: [],
          }))
        if (!links.length) return []
        const switchItem = common({ ...item, button: false })
        if (item.layout === 'dropdown') {
          const current = languages.locales.find(({ code }) => code === languages.current)
          return [
            {
              label: current ? nameOf(current) : codeLabel(languages.current, languages.locales),
              ...(current ? flagFor(current) : {}),
              ...switchItem,
              languageSwitch: 'dropdown',
              items: links,
            },
          ]
        }
        return [{ label: '', ...switchItem, languageSwitch: 'row', languages: links, items: [] }]
      }
    }
  })
}

/** What a menu shows of a page. A change to anything else leaves every menu as it was. */
const MENU_FIELDS = ['title', 'slug', '_status', 'isHomepage']

/**
 * Whether saving or deleting a page can change a menu that refers to it. Without the earlier
 * state it was created or deleted, which always can.
 */
export const changesMenus = (
  doc: Record<string, unknown>,
  previousDoc?: Record<string, unknown>,
): boolean => !previousDoc || MENU_FIELDS.some((field) => doc[field] !== previousDoc[field])

/**
 * Whether menus with these references may show a page differently after it changed. A page named
 * in an entry, of course; and as soon as there are sub-pages in a menu, any page, since it may be
 * one of them now or have been one before; with a `languages` entry, any page too. Finding out exactly would cost queries in every save,
 * for a change that is rare.
 */
export const refersTo = (refs: NavReferences, page: { id?: unknown }): boolean =>
  refs.parents.length > 0 || Boolean(refs.languages) || refs.pages.includes(String(page.id))
