import type { Payload } from 'payload'
import {
  flagOf,
  hasReferences,
  type NavLanguages,
  type NavPage,
  type NavPages,
  type NavReferences,
} from './items'

/**
 * Loads the pages the menus of a layout need, on the server.
 *
 * One query for all pages, then picked in memory: a site has some dozens of pages, and the sub-pages
 * of a page can only be found by comparing addresses anyway.
 */

/** The fields of a page the menu reads. */
export type NavPageDoc = {
  id: string | number
  title?: unknown
  slug?: unknown
  isHomepage?: unknown
  createdAt?: unknown
}

/** What only the site knows. */
export type NavPagesOptions = {
  /** The collection of the pages. Default: `pages`. */
  collection?: string
  /** The address of a page in a language, e.g. `/courses` or `/de/courses`. */
  pagePath: (page: NavPageDoc, locale?: string) => string
  /** Documents of the collection that are no page anybody can visit, such as a header. */
  hidden?: (page: NavPageDoc) => boolean
  /**
   * The flag of each language, for a languages entry with flags: an emoji or a country code, e.g.
   * `{ de: 'CH', en: 'US' }`. Without one, the region of the code (`de-CH`) or a common guess.
   */
  flags?: Record<string, string>
}

export type LoadOptions = {
  /** The language of the visit, when the site has several. */
  locale?: string
  /** The editor: drafts too, marked as not online. */
  drafts?: boolean
  /**
   * Who reads: the collection's read rules apply to them. Leave it out for a visitor, who sees what
   * the rules allow without signing in.
   */
  user?: unknown
  /**
   * Reads the published pages in place of the add-on's own query: payload-puck's `find`, which
   * applies the read rules of whoever the page is for and reports the collection for the cache.
   */
  read?: (query: { collection: string; select: typeof SELECT }) => Promise<{ docs: unknown[] }>
  /**
   * Reads the pages online in one language, for the languages entry: payload-puck's `find` with
   * `locale`. Without it, the add-on reads all languages at once with its own query.
   */
  readIn?: (locale: string, select: typeof SELECT) => Promise<{ docs: unknown[] }>
}

/** Every query with the collection's read rules, as the given user or as a visitor. */
const asReader = (user: unknown) => ({ overrideAccess: false, user: (user ?? null) as never })

export const SELECT = { title: true, slug: true, isHomepage: true, createdAt: true } as const

const slugOf = (page: NavPageDoc): string => (typeof page.slug === 'string' ? page.slug : '')

/**
 * The address one level up: `shows` for `shows/hamlet`. Pages at the top are below the homepage,
 * which has no parent itself.
 */
const parentSlugOf = (page: NavPageDoc): string | null => {
  if (page.isHomepage) return null
  const slug = slugOf(page)
  const at = slug.lastIndexOf('/')
  return at < 0 ? '' : slug.slice(0, at)
}

/**
 * The pages the references need, or all of them without references (the editor). `undefined` when
 * the layouts have no menu that refers to a page, so a page without one costs no query.
 */
export const loadNavPages = async (
  payload: Payload,
  refs: NavReferences | undefined,
  { collection = 'pages', pagePath, hidden }: NavPagesOptions,
  { locale, drafts = false, user, read }: LoadOptions = {},
): Promise<NavPages | undefined> => {
  if (refs && !hasReferences(refs)) return undefined

  const find = (draft: boolean) =>
    read && !draft
      ? read({ collection, select: SELECT })
      : payload.find({
          collection: collection as never,
          ...(draft ? { draft: true } : { where: { _status: { equals: 'published' } } }),
          select: SELECT as never,
          depth: 0,
          pagination: false,
          ...(locale ? { locale: locale as never } : {}),
          ...asReader(user),
        })

  const [published, latest] = await Promise.all([find(false), drafts ? find(true) : null])
  const docsOf = (result: { docs: unknown[] }) => result.docs as NavPageDoc[]
  const online = new Set(docsOf(published).map((doc) => String(doc.id)))
  const docs = docsOf(latest ?? published).filter((doc) => !hidden?.(doc))

  // The homepage also under '', the parent of the pages at the top.
  const idBySlug = new Map<string, string>()
  for (const doc of docs) {
    if (slugOf(doc)) idBySlug.set(slugOf(doc), String(doc.id))
    if (doc.isHomepage) idBySlug.set('', String(doc.id))
  }

  const childrenOf = new Map<string, string[]>()
  for (const doc of docs) {
    const parentSlug = parentSlugOf(doc)
    const parent = parentSlug === null ? undefined : idBySlug.get(parentSlug)
    if (parent) childrenOf.set(parent, [...(childrenOf.get(parent) ?? []), String(doc.id)])
  }

  const wanted = refs
    ? new Set([
        ...refs.pages,
        ...refs.parents,
        ...refs.parents.flatMap((parent) => childrenOf.get(parent) ?? []),
      ])
    : null
  const parents = refs ? new Set(refs.parents) : null

  const pages: NavPages = {}
  for (const doc of docs) {
    const id = String(doc.id)
    if (wanted && !wanted.has(id)) continue
    const page: NavPage = {
      title: typeof doc.title === 'string' && doc.title ? doc.title : slugOf(doc),
      path: pagePath(doc, locale),
      created: typeof doc.createdAt === 'string' ? doc.createdAt : '',
      online: online.has(id),
      ...(doc.isHomepage ? { home: true } : {}),
    }
    if (!parents || parents.has(id)) page.children = childrenOf.get(id) ?? []
    pages[id] = page
  }
  return pages
}

/** Payload's languages, as the add-on needs them. */
type Localization = {
  defaultLocale: string
  locales: { code: string; label?: unknown }[]
}

const localizationOf = (payload: Payload): Localization | undefined => {
  const localization = payload.config.localization as Localization | false | undefined
  return localization && localization.locales.length > 1 ? localization : undefined
}

/** A value in one language: a localized field read in all languages is `{ en: …, de: … }`. */
const inLocale = (value: unknown, locale: string, fallback: string): unknown =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? ((value as Record<string, unknown>)[locale] ?? (value as Record<string, unknown>)[fallback])
    : value

/** A language's name in that language, as Payload has it: a text, or one per language. */
const nameOf = ({ code, label }: Localization['locales'][number], current: string): string => {
  const name = inLocale(label, code, current)
  return typeof name === 'string' && name ? name : code.toUpperCase()
}

/** Every page's address in each language, from one read per language. */
const versionsByLanguage = async (
  localization: Localization,
  { pagePath, hidden }: NavPagesOptions,
  readIn: NonNullable<LoadOptions['readIn']>,
): Promise<{ pages: Record<string, string>[]; home?: Record<string, string> }> => {
  const codes = localization.locales.map(({ code }) => code)
  const results = await Promise.all(codes.map((code) => readIn(code, SELECT)))
  const byId = new Map<string, Record<string, string>>()
  let homeId: string | undefined
  results.forEach(({ docs }, index) => {
    const code = codes[index]
    for (const doc of docs as NavPageDoc[]) {
      if (hidden?.(doc)) continue
      const id = String(doc.id)
      byId.set(id, { ...byId.get(id), [code]: pagePath(doc, code) })
      if (doc.isHomepage) homeId = id
    }
  })
  const home = homeId === undefined ? undefined : byId.get(homeId)
  return { pages: [...byId.values()], ...(home ? { home } : {}) }
}

/**
 * Every page's address in each language it is online in, for a `languages` entry. `undefined`
 * when the site has one language.
 *
 * With `readIn`, one read per language, each returning the pages online in it. Without, one query
 * in all languages at once: a page is online in a language when it is published there (with
 * `localizeStatus` its status is one per language, otherwise one for all), and in the editor
 * every language counts.
 */
export const loadNavLanguages = async (
  payload: Payload,
  options: NavPagesOptions,
  { locale, drafts = false, user, readIn }: LoadOptions = {},
): Promise<NavLanguages | undefined> => {
  const { collection = 'pages', pagePath, hidden, flags } = options
  const localization = localizationOf(payload)
  if (!localization) return undefined
  const main = localization.defaultLocale
  const current = locale ?? main
  const locales = localization.locales.map((entry) => ({
    code: entry.code,
    label: nameOf(entry, current),
    ...(flagOf(entry.code, flags) ? { flag: flagOf(entry.code, flags) } : {}),
  }))

  if (readIn) {
    return { locales, current, ...(await versionsByLanguage(localization, options, readIn)) }
  }

  const { docs } = await payload.find({
    collection: collection as never,
    ...(drafts ? { draft: true } : {}),
    select: { ...SELECT, _status: true } as never,
    depth: 0,
    pagination: false,
    locale: 'all' as never,
    ...asReader(user),
  })

  const pages: Record<string, string>[] = []
  let home: Record<string, string> | undefined
  for (const doc of docs as (NavPageDoc & { _status?: unknown })[]) {
    const inMain = { ...doc, slug: inLocale(doc.slug, main, main) }
    if (hidden?.(inMain)) continue
    const versions: Record<string, string> = {}
    for (const { code } of localization.locales) {
      // No fallback here: a language the page has never been saved in is not online in it.
      if (!drafts && inLocale(doc._status, code, code) !== 'published') continue
      versions[code] = pagePath(
        { ...doc, slug: inLocale(doc.slug, code, main), title: inLocale(doc.title, code, main) },
        code,
      )
    }
    if (!Object.keys(versions).length) continue
    pages.push(versions)
    if (doc.isHomepage) home = versions
  }

  return {
    locales,
    current,
    pages,
    ...(home ? { home } : {}),
  }
}
