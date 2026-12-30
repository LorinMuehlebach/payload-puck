import config from '@payload-config'
import { PageRenderer } from '@delmaredigital/payload-puck/render'
import type { Data } from '@puckeditor/core'
import { notFound } from 'next/navigation'
import { getPayload, type Where } from 'payload'
import { resolveNavMenus } from '../../../nav-menu'
import { renderConfig } from '../../../render-config'
import { HEADER_SLUG, NAV_PAGES, splitPath } from '../../../site'

// Published pages as a visitor sees them. The header names other pages, so a change to one of
// them shows here after the next request.
export const dynamic = 'force-dynamic'

type Params = Promise<{ slug?: string[] }>

export default async function Page({ params }: { params: Params }) {
  const payload = await getPayload({ config })
  const { locale, slug } = splitPath((await params).slug)
  if (slug === HEADER_SLUG) notFound()

  // As a visitor: the collection's read rules, published pages only.
  const find = (where: Where) =>
    payload
      .find({
        collection: 'pages',
        where: { and: [where, { _status: { equals: 'published' } }] },
        locale,
        overrideAccess: false,
        user: null,
        limit: 1,
      })
      .then(({ docs }) => docs[0])

  const [page, header] = await Promise.all([
    find(slug ? { slug: { equals: slug } } : { isHomepage: { equals: true } }),
    find({ slug: { equals: HEADER_SLUG } }),
  ])
  if (!page?.puckData) notFound()

  // The menus get the pages they name, published only, before anything is rendered.
  const path = NAV_PAGES.pagePath(page as never, locale)
  const resolve = (data: unknown) =>
    resolveNavMenus(data as Data, { payload, locale, path, ...NAV_PAGES })
  const [pageData, headerData] = await Promise.all([
    resolve(page.puckData),
    header?.puckData ? resolve(header.puckData) : undefined,
  ])

  return (
    <div lang={locale}>
      {headerData && (
        <header className="site-header">
          <PageRenderer data={headerData} config={renderConfig} />
        </header>
      )}
      <main>
        <PageRenderer data={pageData} config={renderConfig} />
      </main>
    </div>
  )
}
