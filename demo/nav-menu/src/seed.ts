/**
 * Fills demo.db with a small theatre site in English and German, like the shows of the Collection
 * List example: a sign-in (admin@admin.com / admin), a header page with the main menu, a few pages
 * per section, and a page that shows the other looks.
 *
 *   pnpm seed    (deletes and rebuilds everything)
 *
 * Not every page is in both languages, and one show is only a draft: the menus leave out what is
 * not online in the language of the visit.
 */

import config from '@payload-config'
import { baseConfig } from '@delmaredigital/payload-puck/config'
import { getPayload } from 'payload'
import type { NavItem } from './nav-menu/items'
import { NAV_DEFAULTS, type NavLookValue } from './nav-menu/settings'
import { HEADER_SLUG } from './site'

const payload = await getPayload({ config })

for (const collection of ['pages', 'users'] as const) {
  await payload.delete({ collection, where: { id: { exists: true } } })
}
await payload.create({
  collection: 'users',
  data: { email: 'admin@admin.com', password: 'admin' },
})

/** The site's English, as Payload knows it; `en` below is its short name in this script. */
const ENGLISH = 'en-US'

type Lang = 'en' | 'de'
type Texts = { en: string; de?: string }

let next = 0
const block = (type: string, props: Record<string, unknown> = {}) => ({
  type,
  props: {
    ...(baseConfig.components[type]?.defaultProps ?? {}),
    id: `${type}-${++next}`,
    ...props,
  },
})

const pageData = (title: string, text: string, extra: unknown[] = []) => ({
  root: { props: { title } },
  content: [
    block('Section', {
      content: [
        block('Heading', { text: title, level: 'h1' }),
        block('Text', { content: text }),
        ...extra,
      ],
    }),
  ],
  zones: {},
})

/**
 * A page in English, and in German when it has a German title. `draft`: saved, but online in no
 * language. `extra` adds blocks below the text.
 */
const page = async (
  slug: string,
  titles: Texts,
  texts: Texts,
  {
    home = false,
    draft = false,
    extra,
  }: { home?: boolean; draft?: boolean; extra?: (lang: Lang) => unknown[] } = {},
) => {
  const status = draft ? 'draft' : 'published'
  const doc = await payload.create({
    collection: 'pages',
    locale: ENGLISH,
    draft,
    data: {
      title: titles.en,
      slug,
      isHomepage: home,
      puckData: pageData(titles.en, texts.en, extra?.('en')),
      _status: status,
    } as never,
  })
  if (titles.de) {
    await payload.update({
      collection: 'pages',
      id: doc.id,
      locale: 'de',
      draft,
      data: {
        title: titles.de,
        puckData: pageData(titles.de, texts.de ?? texts.en, extra?.('de')),
        _status: status,
      } as never,
    })
  }
  return String(doc.id)
}

const show = (slug: string, titles: Texts, stage: Texts, options: { draft?: boolean } = {}) =>
  page(
    `shows/${slug}`,
    titles,
    {
      en: `${titles.en}, on the ${stage.en}. Rename this page or change its slug, and the menu follows: its entry points to the page, not to an address.`,
      de: `${titles.de ?? titles.en}, auf der ${stage.de}. Wird die Seite umbenannt oder bekommt sie eine andere Adresse, folgt das Menü: Sein Eintrag zeigt auf die Seite, nicht auf eine Adresse.`,
    },
    options,
  )

const home = await page(
  'home',
  { en: 'Home', de: 'Startseite' },
  {
    en: 'A small theatre site to try the navigation menu on. The menu above is stored once, in the header page, and takes its entries from the pages of the site.',
    de: 'Eine kleine Theater-Website, um das Navigationsmenü auszuprobieren. Das Menü oben ist einmal gespeichert, in der Kopfzeilen-Seite, und nimmt seine Einträge aus den Seiten der Website.',
  },
  { home: true },
)
const shows = await page(
  'shows',
  { en: 'Shows', de: 'Spielplan' },
  {
    en: 'What is on this season.',
    de: 'Was diese Saison läuft.',
  },
)
const hamlet = await show('hamlet', { en: 'Hamlet', de: 'Hamlet' }, { en: 'Main Stage', de: 'Grossen Bühne' })
const macbeth = await show('macbeth', { en: 'Macbeth', de: 'Macbeth' }, { en: 'Studio', de: 'Studiobühne' })
const tempest = await show('the-tempest', { en: 'The Tempest', de: 'Der Sturm' }, { en: 'Main Stage', de: 'Grossen Bühne' })
// Only in English: the German menu leaves it out.
const twelfthNight = await show('twelfth-night', { en: 'Twelfth Night' }, { en: 'Studio', de: 'Studiobühne' })
// A draft: listed in the editor, marked as not online, but on no public page.
const kingLear = await show('king-lear', { en: 'King Lear (draft)', de: 'König Lear (Entwurf)' }, { en: 'Main Stage', de: 'Grossen Bühne' }, { draft: true })

const stages = await page(
  'stages',
  { en: 'Stages', de: 'Bühnen' },
  { en: 'Two stages under one roof.', de: 'Zwei Bühnen unter einem Dach.' },
)
const mainStage = await page(
  'stages/main-stage',
  { en: 'Main Stage', de: 'Grosse Bühne' },
  { en: '600 seats, for the big productions.', de: '600 Plätze, für die grossen Produktionen.' },
)
const studio = await page(
  'stages/studio',
  { en: 'Studio', de: 'Studiobühne' },
  { en: '90 seats, close to the actors.', de: '90 Plätze, nah bei den Schauspielern.' },
)
const tickets = await page(
  'tickets',
  { en: 'Tickets', de: 'Tickets' },
  { en: 'Tickets at the box office and online.', de: 'Tickets an der Kasse und online.' },
)
const gettingHere = await page(
  'getting-here',
  { en: 'Getting here', de: 'Anreise' },
  { en: 'By tram, bike or on foot.', de: 'Mit dem Tram, dem Velo oder zu Fuss.' },
)
const about = await page(
  'about',
  { en: 'About us', de: 'Über uns' },
  { en: 'Who we are.', de: 'Wer wir sind.' },
)

/** Set once the looks page exists: its own menus leave it out. */
let looksPage = ''

/** The labels of the entries that are not pages; pages bring their own title per language. */
const words: Record<Lang, Record<string, string>> = {
  en: { name: 'Riverside Theatre', visit: 'More', map: 'Map', aria: 'Main navigation', menu: 'Menu', close: 'Close menu', back: 'Back', submenu: 'Submenu', language: 'Language' },
  de: { name: 'Theater am Fluss', visit: 'Mehr', map: 'Karte', aria: 'Hauptnavigation', menu: 'Menü', close: 'Menü schliessen', back: 'Zurück', submenu: 'Untermenü', language: 'Sprache' },
}

const mainItems = (w: Record<string, string>): NavItem[] => [
  // Pages picked one by one, each with its own entries below it. Twelfth Night is only in English
  // and King Lear only a draft: the menus leave out what is not online in the language of the visit.
  {
    kind: 'page',
    page: shows,
    items: [hamlet, macbeth, tempest, twelfthNight, kingLear].map((id): NavItem => ({ kind: 'page', page: id })),
  },
  {
    kind: 'page',
    page: stages,
    items: [mainStage, studio].map((id): NavItem => ({ kind: 'page', page: id })),
  },
  // A group is only a label; it can hold pages, links and further levels.
  {
    kind: 'group',
    label: w.visit,
    items: [
      { kind: 'page', page: gettingHere, items: [{ kind: 'link', label: w.map, href: 'https://www.openstreetmap.org', newTab: true }] },
      { kind: 'page', page: about },
      ...(looksPage ? [{ kind: 'page', page: looksPage } as NavItem] : []),
    ],
  },
  { kind: 'page', page: tickets, button: true },
  { kind: 'languages', show: 'code', layout: 'dropdown', flags: true },
]

const headerData = (lang: Lang) => {
  const w = words[lang]
  return {
    root: { props: { title: 'Header' } },
    content: [
      block('Flex', {
        direction: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 24,
        customPadding: { top: 12, right: 24, bottom: 12, left: 24, unit: 'px' },
        content: [
          block('Heading', { text: w.name, level: 'h4' }),
          block('NavMenu', {
            ...NAV_DEFAULTS,
            gap: '28px',
            items: mainItems(w),
            ariaLabel: w.aria,
            menuLabel: w.menu,
            closeLabel: w.close,
            backLabel: w.back,
            submenuLabel: w.submenu,
            languageLabel: w.language,
          }),
        ],
      }),
    ],
    zones: {},
  }
}

const everywhere = (look: NavLookValue) => ({ desktopMenu: look, tabletMenu: look, phoneMenu: look })

// A page with the other looks, each the same on every device.
const looks = (lang: Lang): unknown[] => {
  const w = words[lang]
  const tree = mainItems(w).filter((item) => item.kind !== 'languages')
  const example = (heading: string, look: NavLookValue) => [
    block('Heading', { text: heading, level: 'h3' }),
    block('NavMenu', { ...NAV_DEFAULTS, ...everywhere(look), gap: '28px', items: tree, ariaLabel: heading }),
  ]
  const de = lang === 'de'
  return [
    block('Columns', {
      count: 2,
      distribution: '1:3',
      column1: [
        block('NavMenu', {
          ...NAV_DEFAULTS,
          ...everywhere('sidebar-accordion'),
          gap: '28px',
          ariaLabel: de ? 'Seitenleiste' : 'Sidebar',
          items: [
            { kind: 'page', page: shows, items: [hamlet, macbeth, tempest].map((id): NavItem => ({ kind: 'page', page: id })) },
            { kind: 'page', page: stages, items: [mainStage, studio].map((id): NavItem => ({ kind: 'page', page: id })) },
            { kind: 'page', page: tickets },
          ],
        }),
      ],
      column2: [
        block('Text', {
          content: de
            ? 'Ein Menü kann auch in einer Seite stehen. Links: die Seitenleiste mit aufklappbaren Untermenüs. Darunter weitere Darstellungen, jede auf Desktop, Tablet und Handy gleich. In der Kopfzeile hat jedes Gerät seine eigene: Fenster schmaler machen.'
            : 'A menu can sit in a page too. On the left: the sidebar, with submenus that fold out. Below: more looks, each the same on desktop, tablet and phone. In the header each device has its own: make the window narrower.',
        }),
      ],
    }),
    ...example(de ? 'Leiste, Untermenüs offen darunter' : 'Row, submenus open below', 'row-open'),
    ...example(de ? 'Leiste, Dropdowns öffnen per Klick' : 'Row, dropdowns that open on click', 'row-click'),
    ...example(de ? 'Untereinander, alles offen (z. B. Fusszeile)' : 'Column, everything open (e.g. a footer)', 'column-open'),
    ...example(de ? 'Burger-Menü, Untermenüs als Ebenen' : 'Burger menu, submenus as levels', 'burger-levels'),
    ...example(de ? 'Schublade, Untermenüs aufklappbar' : 'Drawer, submenus fold out', 'drawer-accordion'),
  ]
}
looksPage = await page(
  'looks',
  { en: 'Menu looks', de: 'Menü-Darstellungen' },
  {
    en: 'The same entries in the other looks a menu can have.',
    de: 'Dieselben Einträge in den anderen Darstellungen, die ein Menü haben kann.',
  },
  { extra: looks },
)


// The header: one page, one menu, shown above every page. Saved in both languages for its texts.
const header = await payload.create({
  collection: 'pages',
  locale: ENGLISH,
  data: { title: 'Header', slug: HEADER_SLUG, puckData: headerData('en'), _status: 'published' } as never,
})
await payload.update({
  collection: 'pages',
  id: header.id,
  locale: 'de',
  data: { title: 'Kopfzeile', puckData: headerData('de'), _status: 'published' } as never,
})

payload.logger.info(`Seeded: home ${home}. Sign in at /admin as admin@admin.com / admin`)
process.exit(0)
