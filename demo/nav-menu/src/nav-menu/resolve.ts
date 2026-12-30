import type { Payload } from 'payload'
import { navReferences, withNavData, type NavData } from './items'
import { loadNavLanguages, loadNavPages, type NavPagesOptions } from './load'

/**
 * The server's part: puts the pages the menus of a page name into those menus' props, before the
 * page is rendered. Published pages only and with the collection's read rules, so a draft never
 * reaches the public page or its cache. A page without a menu that names a page costs no query.
 */
export type ResolveNavMenusOptions = NavPagesOptions & {
  payload: Payload
  /** The language of the visit, when the site has several. */
  locale?: string
  /** The address of the page, for marking the current entry. */
  path?: string
  /** Who reads; leave it out for a visitor. */
  user?: unknown
}

export const resolveNavMenus = async <T,>(
  data: T,
  { payload, locale, path, user, ...options }: ResolveNavMenusOptions,
): Promise<T> => {
  const refs = navReferences([data])
  const [pages, languages] = await Promise.all([
    loadNavPages(payload, refs, options, { locale, user }),
    refs.languages ? loadNavLanguages(payload, options, { locale, user }) : undefined,
  ])
  const navData: NavData = { pages: pages ?? {}, ...(languages ? { languages } : {}), path }
  return withNavData(data, navData)
}
