import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { sqliteAdapter } from '@payloadcms/db-sqlite'
import { createPuckPlugin } from '@delmaredigital/payload-puck/plugin'
import { buildConfig, type CollectionConfig, type Config, type Field } from 'payload'
import { navMenuPlugin } from './nav-menu'
import { NAV_PAGES } from './site'

const dirname = path.dirname(fileURLToPath(import.meta.url))

/**
 * Pages in English and German: title and layout per language, each language published on
 * its own. payload-puck makes the `pages` collection without localized fields, so this marks them.
 */
const localizePages = (config: Config): Config => ({
  ...config,
  experimental: { ...config.experimental, localizeStatus: true },
  collections: (config.collections ?? []).map((collection): CollectionConfig => {
    if (collection.slug !== 'pages') return collection
    const versions = typeof collection.versions === 'object' ? collection.versions : {}
    const drafts = typeof versions.drafts === 'object' ? versions.drafts : {}
    return {
      ...collection,
      fields: collection.fields.map((field) =>
        'name' in field && ['title', 'puckData'].includes(field.name)
          ? ({ ...field, localized: true } as Field)
          : field,
      ),
      versions: { ...versions, drafts: { ...drafts, localizeStatus: true } },
    }
  }),
})

export default buildConfig({
  secret: process.env.PAYLOAD_SECRET || 'nav-menu-demo-secret-not-for-production',
  telemetry: false,
  db: sqliteAdapter({
    client: { url: process.env.DATABASE_URL || `file:${path.resolve(dirname, '../demo.db')}` },
  }),
  localization: {
    locales: [
      { code: 'en-US', label: 'English' },
      { code: 'de', label: 'Deutsch' },
    ],
    defaultLocale: 'en-US',
    fallback: true,
  },
  admin: {
    user: 'users',
    importMap: { baseDir: path.resolve(dirname) },
    components: { providers: ['/EditorProvider#EditorProvider'] },
  },
  collections: [
    { slug: 'users', auth: true, fields: [] },
    // payload-puck's pages pick their search-engine image from here.
    {
      slug: 'media',
      upload: { staticDir: path.resolve(dirname, '../media') },
      access: { read: () => true },
      fields: [{ name: 'alt', type: 'text' }],
    },
  ],
  plugins: [
    createPuckPlugin({
      pagesCollection: 'pages',
      // The config pages render with, so `resolvePuckData` and Preview can fill in the menus.
      renderConfig: () => import('./render-config').then((m) => m.renderConfig),
      access: {
        read: ({ req }) => (req.user ? true : { _status: { equals: 'published' } }),
        create: ({ req }) => Boolean(req.user),
        update: ({ req }) => Boolean(req.user),
        delete: ({ req }) => Boolean(req.user),
      },
      // "View page" opens the address in the language being edited, as the menu links it.
      previewUrl:
        (page: { isHomepage?: unknown }, { locale }) =>
        (slug: string) =>
          NAV_PAGES.pagePath({ id: '', slug, isHomepage: page?.isHomepage }, locale),
    }),
    localizePages,
    navMenuPlugin(NAV_PAGES),
  ],
  typescript: { outputFile: path.resolve(dirname, 'payload-types.ts') },
})
