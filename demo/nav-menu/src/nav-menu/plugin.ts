import { addServerIntegration } from '@delmaredigital/payload-puck/integrations'
import type { Config, PayloadHandler } from 'payload'
import { NAV_LANGUAGES_ENDPOINT, NAV_PAGES_ENDPOINT } from './items'
import { loadNavLanguages, loadNavPages, type NavPagesOptions } from './load'
import { navMenuServer } from './server'

/**
 * The Payload side of the menu: its part for payload-puck's `resolvePuckData` (published page and
 * Preview), and two endpoints for the editor's canvas and page picker, with every page, drafts
 * included, and its addresses per language, as the signed-in user may read them.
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
        const how = {
          locale: localeOf(req.payload.config, req.searchParams?.get('locale')),
          drafts: true,
          user: req.user,
        }
        const result =
          load === loadNavPages
            ? await loadNavPages(req.payload, undefined, options, how)
            : await loadNavLanguages(req.payload, options, how)
        // `null` for the languages of a site with one.
        return Response.json(result ?? (load === loadNavPages ? {} : null))
      }

    return addServerIntegration(
      {
        ...config,
        endpoints: [
          ...(config.endpoints ?? []),
          { path: NAV_PAGES_ENDPOINT, method: 'get', handler: endpoint(loadNavPages) },
          { path: NAV_LANGUAGES_ENDPOINT, method: 'get', handler: endpoint(loadNavLanguages) },
        ],
      },
      navMenuServer(options),
    )
  }
