import type { PuckServerIntegration } from '@delmaredigital/payload-puck/integrations'
import { navReferences, withNavData, type NavData } from './items'
import { loadNavLanguages, loadNavPages, SELECT, type NavPageDoc, type NavPagesOptions } from './load'

/**
 * The menu's part on the server, for payload-puck's `resolvePuckData`: it puts the pages a page's
 * menus name into those menus' props, for the published page and for the editor's Preview alike.
 * Every page is read with payload-puck's `find`, so as whoever the page is for: a visitor gets
 * published pages only, and the languages entry links each page in the languages it is published
 * in. `find` also tells the cache which collection the page depends on.
 */
export const navMenuServer = (options: NavPagesOptions): PuckServerIntegration => ({
  // The name of the editor's part: Preview then asks the server instead of loading in the browser.
  name: 'nav-menu',
  blocks: ['NavMenu'],
  async resolve(data, { payload, find, page, locale }) {
    const { collection = 'pages', pagePath, hidden } = options
    const refs = navReferences([data])
    const read = ({ select }: { select: typeof SELECT }) =>
      find({ collection: collection as never, select, pagination: false, limit: 0 })
    // The pages online in one language, for the languages entry.
    const readIn = (other: string, select: typeof SELECT) =>
      find({ collection: collection as never, select, pagination: false, limit: 0, locale: other })
    const [pages, languages, current] = await Promise.all([
      loadNavPages(payload, refs, options, { locale, read }),
      refs.languages ? loadNavLanguages(payload, options, { locale, readIn }) : undefined,
      // The page being shown, for marking its entry: only where a visitor can see it.
      page?.collection === collection
        ? find({ collection: collection as never, where: { id: { equals: page.id } }, select: SELECT, limit: 1 })
        : undefined,
    ])
    const shown = current?.docs[0] as NavPageDoc | undefined
    const navData: NavData = {
      pages: pages ?? {},
      ...(languages ? { languages } : {}),
      path: shown && !hidden?.(shown) ? pagePath(shown, locale) : undefined,
    }
    return withNavData(data, navData)
  },
})
