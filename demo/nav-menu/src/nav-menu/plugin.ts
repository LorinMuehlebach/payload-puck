import type { Config, PayloadHandler } from 'payload'
import { NAV_LANGUAGES_ENDPOINT, NAV_PAGES_ENDPOINT } from './items'
import { loadNavLanguages, loadNavPages, type NavPagesOptions } from './load'

/**
 * The Payload side of the menu: two endpoints for the editor, with every page and its addresses per
 * language. The sidebar's page picker and the canvas read them with drafts, as the signed-in user
 * may read them. The editor's Preview asks with `as=visitor`: published pages, with the read rules
 * a visitor has, so it shows what the public page will.
 */

/** A language the site has, or none. Anything else is ignored rather than passed to a query. */
const localeOf = (config: { localization?: unknown }, wanted: string | null | undefined) => {
  const localization = config.localization as { localeCodes?: string[] } | false | undefined
  return wanted && localization && localization.localeCodes?.includes(wanted) ? wanted : undefined
}

export const navMenuPlugin =
  (options: NavPagesOptions) =>
  (config: Config): Config => {
    const endpoint =
      (load: typeof loadNavPages | typeof loadNavLanguages): PayloadHandler =>
      async (req) => {
        if (!req.user) return Response.json({ error: 'Not signed in' }, { status: 401 })
        const visitor = req.searchParams?.get('as') === 'visitor'
        const how = {
          locale: localeOf(req.payload.config, req.searchParams?.get('locale')),
          drafts: !visitor,
          user: visitor ? null : req.user,
        }
        const result =
          load === loadNavPages
            ? await loadNavPages(req.payload, undefined, options, how)
            : await loadNavLanguages(req.payload, options, how)
        // `null` for the languages of a site with one.
        return Response.json(result ?? (load === loadNavPages ? {} : null))
      }

    return {
      ...config,
      endpoints: [
        ...(config.endpoints ?? []),
        { path: NAV_PAGES_ENDPOINT, method: 'get', handler: endpoint(loadNavPages) },
        { path: NAV_LANGUAGES_ENDPOINT, method: 'get', handler: endpoint(loadNavLanguages) },
      ],
    }
  }
