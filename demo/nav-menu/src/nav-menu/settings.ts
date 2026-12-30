import type { Field, Fields } from '@puckeditor/core'
import { hasSubmenu, itemsOf, MAX_DEPTH, type NavDevice, type NavItem } from './items'

/**
 * The settings of a menu, per device, and the CSS they turn into.
 *
 * Three ranges of window width, each with a look: a form and a way of showing submenus. The menu is one
 * list in the page whatever the forms; CSS picks the look per range, so nothing jumps when the
 * page loads. The widths are settings, so the rules cannot be in a stylesheet: every menu brings
 * its own, limited to its class name.
 *
 * Plain module: the Puck config is read on the server too.
 */

export const DEVICES = ['desktop', 'tablet', 'phone'] as const satisfies NavDevice[]

export const DEVICE_LABELS: Record<NavDevice, string> = {
  desktop: 'Desktop',
  tablet: 'Tablet',
  phone: 'Phone',
}

export type NavForm = 'row' | 'column' | 'sidebar' | 'burger' | 'drawer'
export type NavSub = 'hover' | 'click' | 'accordion' | 'open' | 'levels'

/**
 * The looks a device can have: a form and how its submenus show, in one choice. Stored as
 * `<form>-<submenus>`, e.g. "row-hover".
 */
export const LOOKS = {
  'row-hover': 'Row with dropdowns',
  'row-click': 'Row with dropdowns that open on click',
  'row-open': 'Row, submenus open below (columns)',
  'column-accordion': 'Column, submenus fold out',
  'column-open': 'Column, everything open',
  'sidebar-accordion': 'Sidebar, submenus fold out',
  'sidebar-open': 'Sidebar, everything open',
  'burger-accordion': 'Burger menu, submenus fold out',
  'burger-open': 'Burger menu, everything open',
  'burger-levels': 'Burger menu, submenus as levels',
  'drawer-accordion': 'Drawer, submenus fold out',
  'drawer-levels': 'Drawer, submenus as levels',
} as const

export type NavLookValue = keyof typeof LOOKS

export const NAV_DEFAULTS = {
  desktopMenu: 'row-hover' as NavLookValue,
  tabletMenu: 'burger-accordion' as NavLookValue,
  phoneMenu: 'drawer-levels' as NavLookValue,
  currentStyle: 'underline',
  // Logo, links and icons side by side need some 840px, so the header would wrap on a tablet.
  desktopFrom: 1024,
  tabletFrom: 768,
  hoverUnderline: true,
  underlineOffset: 8,
  menuMode: 'push',
  menuAlign: 'left',
  burgerSize: 28,
  burgerStroke: 2,
  menuGap: 12,
  linkPadding: 14,
  menuFontSize: 0,
  dividerWidth: 1,
  menuDuration: 200,
  drawerSide: 'right',
  drawerWidth: 320,
  subWidth: 220,
  subRadius: 4,
  subBlur: 0,
  subShadow: true,
  buttonRadius: 4,
}

export type NavSettings = typeof NAV_DEFAULTS

/**
 * The menu's own words, for screen readers and the way back. Each is a setting of the block, so a
 * header stored per language has them in that language; empty means these.
 */
export const TEXT_DEFAULTS = {
  navigation: 'Navigation',
  menu: 'Menu',
  close: 'Close menu',
  back: 'Back',
  submenu: 'Submenu',
  language: 'Language',
}

/**
 * The props of the block that are texts, at any depth (`label` is in the entries): what a tool that
 * carries texts from one language to another has to look at, and nothing else.
 */
export const NAV_TEXT_PROPS = [
  'label',
  'ariaLabel',
  'menuLabel',
  'closeLabel',
  'backLabel',
  'submenuLabel',
  'languageLabel',
] as const

/** Below these a number is not used: the button could not be seen. */
const SMALLEST: Record<string, number> = { burgerSize: 8, burgerStroke: 0.5 }

/**
 * What a setting is about: it is shown only while the menu has that. `burger` is the button and
 * the list it opens, below the bar or in a drawer; `panel` only the one below the bar.
 */
type Topic =
  'burger' | 'panel' | 'drawer' | 'dropdown' | 'button' | 'levels' | 'submenu' | 'languages'

/** A field about a topic, hidden by `resolveNavFields` while the menu has none of it. */
const about = (field: Field, topic?: Topic): Field =>
  ({ ...field, ...(topic ? { navTopic: topic } : {}) }) as unknown as Field

const detail = (field: Field, topic?: Topic) => about(field, topic)
const color = (field: Field, topic: Topic) => about(field, topic)

/**
 * No `min` above 0: Puck turns down every keystroke that leaves a smaller number, so with a minimum
 * of 8 nobody could type 40. An emptied field becomes 0.
 */
const px = (label: string, fallback: number): Field => ({
  type: 'number',
  label,
  min: 0,
  placeholder: String(fallback),
})

/** A text. Empty shows `fallback`. */
const words = (label: string, fallback: string): Field => ({ type: 'text', label, placeholder: fallback })

const yesNo = (label: string): Field => ({
  type: 'select',
  label,
  options: [
    { label: 'Yes', value: true },
    { label: 'No', value: false },
  ],
})

const select = (label: string, options: Record<string, string>): Field => ({
  type: 'select',
  label,
  options: Object.entries(options).map(([value, text]) => ({ label: text, value })),
})

/** The device's default first, so that a menu that never chose shows what it does. */
const lookField = (device: NavDevice): Field => {
  const first = NAV_DEFAULTS[`${device}Menu`]
  const looks = [first, ...(Object.keys(LOOKS) as NavLookValue[]).filter((look) => look !== first)]
  return select(DEVICE_LABELS[device], Object.fromEntries(looks.map((look) => [look, LOOKS[look]])))
}

/** A colour field: payload-puck's colour picker, with or without opacity. */
export type ColorField = (label: string, opacity: boolean) => Field

/**
 * The settings in the order of the sidebar. With a setting saved before it existed, the default
 * shows all the same: numbers as a placeholder, the others as the first option of a select.
 */
export const settingsFields = (colorField: ColorField): Record<string, Field> => ({
  desktopMenu: lookField('desktop'),
  tabletMenu: lookField('tablet'),
  phoneMenu: lookField('phone'),
  currentStyle: select('Current page', {
    underline: 'Underlined',
    bold: 'Bold',
    none: 'Not marked',
  }),

  menuBackground: color(
    colorField('Burger menu: background while open (with opacity)', true),
    'panel',
  ),
  drawerBackground: color(colorField('Drawer: background (empty: white)', true), 'drawer'),
  drawerTextColor: color(colorField('Drawer: text colour (empty: dark)', false), 'drawer'),
  drawerOverlay: color(
    colorField(
      'Drawer: colour over the page behind it (with opacity, empty: slightly dark)',
      true,
    ),
    'drawer',
  ),
  subBackground: color(
    colorField('Dropdown: background (with opacity, empty: white)', true),
    'dropdown',
  ),
  subTextColor: color(colorField('Dropdown: text colour (empty: dark)', false), 'dropdown'),
  buttonBackground: color(colorField('Button: background (empty: an outline only)', true), 'button'),
  buttonTextColor: color(colorField('Button: text colour (empty: as the links)', false), 'button'),

  desktopFrom: detail(px('Desktop from a window width of (px)', NAV_DEFAULTS.desktopFrom)),
  tabletFrom: detail(px('Tablet from a window width of (px)', NAV_DEFAULTS.tabletFrom)),
  hoverUnderline: detail(yesNo('Underline on hover')),
  underlineOffset: detail(px('Underline offset in px', NAV_DEFAULTS.underlineOffset)),
  menuMode: detail(
    select('Burger menu: the open menu', {
      push: 'Pushes the page down',
      overlay: 'Lies over the page',
    }),
    'panel',
  ),
  menuAlign: detail(
    select('Burger menu: alignment', { left: 'Left', center: 'Centred', right: 'Right' }),
    'burger',
  ),
  burgerSize: detail(
    px('Burger menu: icon size in px', NAV_DEFAULTS.burgerSize),
    'burger',
  ),
  burgerStroke: detail(
    px('Burger menu: icon stroke in px', NAV_DEFAULTS.burgerStroke),
    'burger',
  ),
  menuGap: detail(
    px('Burger menu: gap in the bar and to the menu in px', NAV_DEFAULTS.menuGap),
    'burger',
  ),
  linkPadding: detail(
    px('Burger menu: space above and below each link in px', NAV_DEFAULTS.linkPadding),
    'burger',
  ),
  menuFontSize: detail(
    px('Burger menu: font size in px (0: as in the bar)', NAV_DEFAULTS.menuFontSize),
    'burger',
  ),
  dividerWidth: detail(
    px('Burger menu: divider thickness in px (0: none)', NAV_DEFAULTS.dividerWidth),
    'burger',
  ),
  menuDuration: detail(
    px('Burger menu: animation length in ms (0: none)', NAV_DEFAULTS.menuDuration),
    'burger',
  ),
  drawerSide: detail(select('Drawer: comes from the', { right: 'Right', left: 'Left' }), 'drawer'),
  drawerWidth: detail(px('Drawer: width in px', NAV_DEFAULTS.drawerWidth), 'drawer'),
  subWidth: detail(px('Dropdown: minimum width in px', NAV_DEFAULTS.subWidth), 'dropdown'),
  subRadius: detail(px('Dropdown: corner radius in px', NAV_DEFAULTS.subRadius), 'dropdown'),
  subBlur: detail(
    px('Dropdown: blur the page behind in px (0: none)', NAV_DEFAULTS.subBlur),
    'dropdown',
  ),
  subShadow: detail(yesNo('Dropdown: shadow'), 'dropdown'),
  buttonRadius: detail(px('Button: corner radius in px', NAV_DEFAULTS.buttonRadius), 'button'),
  menuLabel: detail(words('Text: burger button, for screen readers', TEXT_DEFAULTS.menu), 'burger'),
  closeLabel: detail(
    words('Text: the drawer\'s close button, for screen readers', TEXT_DEFAULTS.close),
    'drawer',
  ),
  backLabel: detail(words('Text: the way back from a level', TEXT_DEFAULTS.back), 'levels'),
  submenuLabel: detail(
    words('Text: before a submenu\'s name, for screen readers', TEXT_DEFAULTS.submenu),
    'submenu',
  ),
  languageLabel: detail(
    words('Text: the language switch, for screen readers', TEXT_DEFAULTS.language),
    'languages',
  ),
})

/** The options of the settings, made once; colours are no option. */
let OPTIONS: Record<string, Field> | undefined

/** The settings as they apply: a missing or impossible value is the default. */
export const navSettings = (props: Record<string, unknown>): NavSettings => {
  const fields = (OPTIONS ??= settingsFields(() => ({ type: 'text' })))
  const result: Record<string, unknown> = {}
  for (const [key, fallback] of Object.entries(NAV_DEFAULTS)) {
    const value = props[key]
    const { options } = fields[key] as { options?: { value: unknown }[] }
    const valid = options
      ? options.some((option) => option.value === value)
      : typeof value === 'number' && value >= (SMALLEST[key] ?? 0)
    result[key] = valid ? value : fallback
  }
  return result as NavSettings
}

export const formOf = (settings: NavSettings, device: NavDevice): NavForm =>
  settings[`${device}Menu`].split('-')[0] as NavForm

export const subOf = (settings: NavSettings, device: NavDevice): NavSub =>
  settings[`${device}Menu`].split('-')[1] as NavSub

const isDropdown = (sub: NavSub) => sub === 'hover' || sub === 'click'

/** Whether an entry anywhere in the tree asks for this. */
const anyItem = (items: NavItem[], test: (item: NavItem) => boolean, depth = 1): boolean =>
  depth <= MAX_DEPTH &&
  items.some(
    (item) =>
      test(item) ||
      ('items' in item && Array.isArray(item.items) && anyItem(item.items, test, depth + 1)),
  )

/**
 * The fields as they apply to this menu: settings about a burger menu, dropdowns or buttons only
 * while the menu has one. A group left empty does not show.
 */
export const resolveNavFields = (props: Record<string, unknown>, fields: Fields): Fields => {
  const settings = navSettings(props)
  const items = itemsOf(props)
  const forms = DEVICES.map((device) => formOf(settings, device))
  const used: Record<Topic, boolean> = {
    burger: forms.includes('burger') || forms.includes('drawer'),
    panel: forms.includes('burger'),
    drawer: forms.includes('drawer'),
    dropdown: hasSubmenu(items) && DEVICES.some((device) => isDropdown(subOf(settings, device))),
    button: anyItem(items, (item) => Boolean(item.button)),
    levels: hasSubmenu(items) && DEVICES.some((device) => subOf(settings, device) === 'levels'),
    submenu: hasSubmenu(items),
    languages: anyItem(items, (item) => item.kind === 'languages'),
  }
  return Object.fromEntries(
    Object.entries(fields).filter(([, field]) => {
      const topic = (field as { navTopic?: Topic }).navTopic
      return !topic || used[topic]
    }),
  ) as Fields
}

/** Only what is a colour gets into the stylesheet. */
export const colorOr = (value: string | undefined, fallback: string): string =>
  value && /^(#[0-9a-f]{3,8}|rgba?\([\d., ]+\))$/i.test(value) ? value : fallback

/** The window widths of one device, as a media query. Empty where the range is. */
export const rangeOf = (settings: NavSettings, device: NavDevice): string | undefined => {
  const { desktopFrom, tabletFrom } = settings
  if (device === 'desktop') return `(width >= ${desktopFrom}px)`
  if (device === 'phone') return tabletFrom > 0 ? `(width < ${tabletFrom}px)` : undefined
  return tabletFrom < desktopFrom
    ? `(width >= ${tabletFrom}px) and (width < ${desktopFrom}px)`
    : undefined
}

/** The ranges of the devices that pass the test, as one media query list; empty for none. */
const rangesWhere = (settings: NavSettings, test: (device: NavDevice) => boolean): string =>
  DEVICES.filter(test)
    .map((device) => rangeOf(settings, device))
    .filter(Boolean)
    .join(', ')

const within = (query: string, rules: string): string =>
  query && rules ? `@media ${query}{${rules}}` : ''

/** The device whose range holds this width. */
export const deviceAt = (settings: NavSettings, width: number): NavDevice =>
  width >= settings.desktopFrom ? 'desktop' : width >= settings.tabletFrom ? 'tablet' : 'phone'


export type NavLook = {
  menuBackground?: string
  subBackground?: string
  subTextColor?: string
  buttonBackground?: string
  buttonTextColor?: string
  drawerBackground?: string
  drawerTextColor?: string
  drawerOverlay?: string
  /** Whether there are submenus, buttons or entries hidden on a device: else no rules for them. */
  submenus?: boolean
  buttons?: boolean
  hidden?: boolean
  /** And a language switch. */
  languages?: boolean
}

/**
 * The rules of one menu.
 *
 * The row is the element the menu sits in, such as a Flex block in the header (through
 * payload-puck's visibility wrapper, if the block has one). There the opened burger menu takes a
 * line of its own under the bar, for which the <nav> itself steps aside (`display: contents`).
 * `!important` only beats inline styles.
 *
 * `menuBackground` is painted on the whole header while the menu is open, and elsewhere on the row.
 * A header that lies on the page has no background of its own, and the links would be unreadable.
 *
 * Where a device has a drawer, the list sits in two wrappers (`.nav-panel` > `.nav-drawer`) that
 * step aside everywhere else, so the rules name `.nav-list` as a descendant.
 */
export const navCss = (name: string, settings: NavSettings, look: NavLook = {}): string => {
  const nav = `.${name}`
  const where = (test: (device: NavDevice) => boolean) => rangesWhere(settings, test)
  const form = (...wanted: NavForm[]) =>
    where((device) => wanted.includes(formOf(settings, device)))
  const sub = (test: (sub: NavSub) => boolean) => where((device) => test(subOf(settings, device)))
  const both = (forms: NavForm[], subs: NavSub[]) =>
    where(
      (device) =>
        forms.includes(formOf(settings, device)) && subs.includes(subOf(settings, device)),
    )
  const drawer = form('drawer')

  return (
    baseCss(nav, settings, look) +
    (drawer
      ? `${nav} .nav-panel{display:contents;color:inherit;}` +
        `${nav} .nav-drawer{display:contents;}${nav} .nav-close{display:none;}`
      : '') +
    within(form('row'), `${nav} .nav-list{flex-direction:row;align-items:center;}`) +
    within(form('column', 'sidebar'), `${nav} .nav-list{flex-direction:column;}`) +
    sidebarCss(nav, form('sidebar')) +
    stackedCss(nav, settings, look, form('burger', 'drawer')) +
    burgerCss(nav, settings, look, form('burger')) +
    drawerCss(nav, settings, look, drawer) +
    (look.submenus
      ? within(sub(isDropdown), droppedCss(nav, settings, look)) +
        within(
          sub((value) => value === 'hover'),
          `@media (hover:hover){${nav} .nav-item:hover>.nav-sub{${VISIBLE}}}`,
        ) +
        within(
          sub((value) => value === 'click'),
          `@media (scripting:none){${nav} .nav-item:hover>.nav-sub{${VISIBLE}}}`,
        ) +
        within(
          sub((value) => value === 'accordion'),
          foldedCss(nav, settings),
        ) +
        within(
          sub((value) => value === 'open'),
          openCss(nav),
        ) +
        levelsCss(
          nav,
          settings,
          sub((value) => value === 'levels'),
        ) +
        within(
          both(['row'], ['open']),
          `${nav} .nav-list>.nav-item>.nav-sub{padding-left:0;margin-top:8px;}`,
        ) +
        within(
          both(['burger', 'drawer'], ['accordion', 'levels']),
          `${nav} .nav-toggle{padding-block:${settings.linkPadding}px;}` +
            `${nav} .nav-row>.nav-toggle:only-child{flex:1;justify-content:space-between;}` +
            `${nav} .nav-row>a+.nav-toggle{padding-inline:12px;margin-right:-12px;}`,
        ) +
        // Without JavaScript nothing folds out: the submenus are simply there.
        within(
          sub((value) => value === 'accordion'),
          `@media (scripting:none){${nav} .nav-sub{display:block;}}`,
        )
      : '') +
    (look.languages
      ? languagesCss(nav, form('row'), form('column', 'sidebar', 'burger', 'drawer'))
      : '') +
    (look.hidden
      ? DEVICES.map((device) =>
          within(
            rangeOf(settings, device) ?? '',
            `${nav} [data-hide~="${device}"]{display:none!important;}`,
          ),
        ).join('')
      : '')
  )
}

const VISIBLE = 'visibility:visible;opacity:1;transform:none;'

const divider = (settings: NavSettings) =>
  `border-top:${settings.dividerWidth}px solid color-mix(in srgb,currentColor 20%,transparent);`

const baseCss = (nav: string, settings: NavSettings, look: NavLook): string => {
  const current =
    settings.currentStyle === 'underline'
      ? 'text-decoration-line:underline;'
      : settings.currentStyle === 'bold'
        ? 'font-weight:700;'
        : ''
  return (
    `${nav} .nav-list${look.submenus ? `,${nav} .nav-sub` : ''}{list-style:none;margin:0;padding:0;}` +
    `${nav} .nav-list{display:flex;flex-wrap:wrap;}` +
    `${nav}>.burger-button{display:none;}` +
    `${nav} a{text-underline-offset:${settings.underlineOffset}px;}` +
    (settings.hoverUnderline ? `${nav} a:hover{text-decoration-line:underline;}` : '') +
    (current ? `${nav} a[aria-current]{${current}}` : '') +
    (look.submenus
      ? `${nav} .nav-row{display:inline-flex;align-items:center;gap:4px;}` +
        `${nav} .nav-toggle{display:inline-flex;align-items:center;gap:4px;cursor:pointer;` +
        `text-transform:inherit;letter-spacing:inherit;text-align:inherit;` +
        `text-underline-offset:${settings.underlineOffset}px;}` +
        `${nav} .nav-toggle svg{transition:transform .15s;}` +
        `${nav} .nav-item[data-open]>.nav-row>.nav-toggle svg{transform:rotate(180deg);}` +
        (settings.hoverUnderline
          ? `${nav} .nav-toggle:hover{text-decoration-line:underline;}`
          : '') +
        (current ? `${nav} .nav-item[data-branch]>.nav-row>:first-child{${current}}` : '')
      : '') +
    (look.buttons
      ? // Twice the class, to beat the padding of the links in a submenu or the burger menu.
        `${nav} a.nav-link.nav-button{display:inline-block;padding:6px 14px;` +
        `border:1px solid ${colorOr(look.buttonBackground, 'currentColor')};` +
        `border-radius:${settings.buttonRadius}px;text-decoration-line:none;` +
        `background:${colorOr(look.buttonBackground, 'transparent')};` +
        (colorOr(look.buttonTextColor, '') ? `color:${look.buttonTextColor};` : '') +
        `}`
      : '') +
    (look.submenus
      ? `@media (prefers-reduced-motion:reduce){${nav} .nav-sub,${nav} .nav-toggle svg{transition:none;}}` +
        (settings.menuDuration ? FOLD_KEYFRAMES : '')
      : '')
  )
}

/** Submenus that drop down over the page; the third level flies out to the side. */
const droppedCss = (nav: string, settings: NavSettings, look: NavLook): string => {
  const top = `${nav} .nav-list>.nav-item`
  const last = `${top}:last-child:not(:first-child)`
  const gap = settings.underlineOffset + 6
  return (
    `${nav} .nav-item{position:relative;}` +
    `${nav} .nav-sub{position:absolute;z-index:60;` +
    `min-width:${settings.subWidth}px;max-width:calc(100vw - 2rem);width:max-content;` +
    `padding-block:8px;text-transform:none;border-radius:${settings.subRadius}px;` +
    `background:${colorOr(look.subBackground, '#ffffff')};` +
    `color:${colorOr(look.subTextColor, '#2d2d2a')};` +
    (settings.subShadow ? 'box-shadow:0 4px 16px rgba(0,0,0,.18);' : '') +
    (settings.subBlur ? `backdrop-filter:blur(${settings.subBlur}px);` : '') +
    `visibility:hidden;opacity:0;transform:translateY(-4px);` +
    `transition:opacity .15s,transform .15s,visibility .15s;}` +
    `${top}>.nav-sub{left:0;top:calc(100% + ${gap}px);}` +
    `${nav} .nav-sub .nav-sub{left:100%;top:-8px;}` +
    // Near the right edge it would leave the window.
    `${last}>.nav-sub{left:auto;right:0;}` +
    `${last} .nav-sub .nav-sub{left:auto;right:100%;}` +
    // Bridges the gap, or the menu would close on the way to it.
    `${top}>.nav-sub::before{content:"";position:absolute;inset:-${gap}px 0 100%;}` +
    `${nav} .nav-sub a{display:block;padding:8px 20px;}` +
    `${nav} .nav-sub .nav-row{display:flex;justify-content:space-between;}` +
    `${nav} .nav-sub .nav-row>a{flex:1;}` +
    `${nav} .nav-sub .nav-toggle{padding-inline:12px;}` +
    `${nav} .nav-sub .nav-toggle:only-child{flex:1;justify-content:space-between;padding:8px 12px 8px 20px;}` +
    `${nav} .nav-sub .nav-toggle svg,` +
    `${nav} .nav-sub .nav-item[data-open]>.nav-row>.nav-toggle svg{transform:rotate(-90deg);}` +
    `${nav} .nav-item[data-open]>.nav-sub{${VISIBLE}}`
  )
}

/** Submenus that fold out between the entries; one that opens fades in and drops into place. */
const foldedCss = (nav: string, settings: NavSettings): string =>
  `${nav} .nav-sub{display:none;padding-left:16px;}` +
  `${nav} .nav-item[data-open]>.nav-sub{display:block;}` +
  (settings.menuDuration
    ? `@media (prefers-reduced-motion:no-preference){` +
      `${nav} .nav-item[data-open]>.nav-sub{animation:nav-fold ${settings.menuDuration}ms ease-out;}}`
    : '') +
  `${nav} .nav-item>.nav-row{display:flex;align-items:center;justify-content:space-between;gap:8px;}` +
  `${nav} .nav-item>.nav-row>a{flex:1;}`

/**
 * How long the drawer takes to come and go. It travels further than anything else in the menu, so a
 * little longer than the other animations, or it would seem to jump.
 */
export const drawerTime = (settings: NavSettings): number => Math.round(settings.menuDuration * 1.5)

/** Shared by every menu that folds: a keyframe is global, and the same in all of them. */
const FOLD_KEYFRAMES = `@keyframes nav-fold{from{opacity:0;transform:translateY(-6px);}}`

/**
 * The drawer moving: in, the page behind darkens while the drawer, solid all the way, slides in
 * and comes to rest softly; out, the same backwards, while the component waits before it closes
 * (`data-leaving`). Only the dimming fades: a drawer fading as well would let the page show through
 * its links.
 */
const drawerMotion = (nav: string, settings: NavSettings, query: string, side: string): string => {
  const time = `${drawerTime(settings)}ms`
  const off = `translateX(${side === 'left' ? '-' : ''}100%)`
  const soft = 'cubic-bezier(.2,.8,.2,1)'
  return (
    `@keyframes nav-dim{from{background-color:transparent;}}` +
    `@keyframes nav-undim{to{background-color:transparent;}}` +
    `@keyframes nav-drawer-${side}{from{transform:${off};}}` +
    `@keyframes nav-drawer-${side}-out{to{transform:${off};}}` +
    `@media ${query}{@media (prefers-reduced-motion:no-preference){` +
    `${nav}[data-open] .nav-panel{animation:nav-dim ${time} ease-out;}` +
    `${nav}[data-open] .nav-drawer{animation:nav-drawer-${side} ${time} ${soft};}` +
    `${nav}[data-leaving] .nav-panel{animation:nav-undim ${time} ease-in forwards;}` +
    `${nav}[data-leaving] .nav-drawer{animation:nav-drawer-${side}-out ${time} cubic-bezier(.4,0,1,1) forwards;}}}`
  )
}

/**
 * The language switch, set off from the other entries: in a row by a line and some room before it,
 * in a list by room and a line above. Its languages stay side by side, divided by thin lines.
 */
const languagesCss = (nav: string, row: string, stacked: string): string => {
  const line = '1px solid color-mix(in srgb,currentColor 35%,transparent)'
  return (
    `${nav} .nav-langs{display:inline-flex;flex-wrap:wrap;align-items:center;}` +
    // Inline-block, so the underline of the current language stays under its label.
    `${nav} .nav-flag{display:inline-block;margin-right:.4em;font-size:1.1em;line-height:1;font-family:system-ui,'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji',sans-serif;}` +
    // Thrice the class: the links of a list in the burger menu or a drawer are blocks otherwise.
    `${nav} .nav-list .nav-langs>a{display:inline-block;padding-inline:.6em;}` +
    `${nav} .nav-list .nav-langs>a:first-child{padding-left:0;}` +
    `${nav} .nav-langs>a+a{border-left:${line};}` +
    within(
      row,
      `${nav} .nav-list>.nav-languages{margin-left:8px;padding-left:24px;border-left:${line};}`,
    ) +
    within(
      stacked,
      `${nav} .nav-list>.nav-languages{margin-top:16px;border-top:${line}!important;}`,
    )
  )
}

/** Submenus always there, below their entry; a group's name is only a heading. */
const openCss = (nav: string): string =>
  `${nav} .nav-sub{display:block;padding-left:16px;}` +
  `${nav} .nav-row>a+.nav-toggle{display:none;}` +
  `${nav} .nav-toggle{cursor:default;}` +
  `${nav} .nav-toggle svg{display:none;}`

/**
 * One level at a time: an open submenu takes the place of the list it is in, headed by a button
 * back. What is open is one path, as with dropdowns, so `:has` can hide everything beside it.
 */
const levelsCss = (nav: string, settings: NavSettings, query: string): string => {
  if (!query) return ''
  const open = `${nav} .nav-item[data-open]`
  return (
    `${nav} .nav-back{display:none;}` +
    `@media ${query}{` +
    `${nav} .nav-sub{display:none;padding-left:0;}` +
    `${nav} :is(.nav-list,.nav-sub):has(>.nav-item[data-open])>:not([data-open]){display:none;}` +
    `${open}{border-top:0!important;}` +
    `${open}>.nav-row{display:none;}` +
    `${open}>.nav-sub{display:block;}` +
    `${nav} .nav-item>.nav-row{display:flex;align-items:center;justify-content:space-between;gap:8px;}` +
    `${nav} .nav-item>.nav-row>a{flex:1;}` +
    `${nav} .nav-toggle svg,${open}>.nav-row>.nav-toggle svg{transform:rotate(-90deg);}` +
    `${nav} .nav-back{display:block;}` +
    `${nav} .nav-back-button{display:flex;align-items:center;gap:6px;cursor:pointer;` +
    `padding-block:${settings.linkPadding}px;text-transform:inherit;letter-spacing:inherit;}` +
    `${nav} .nav-back-button svg{transform:rotate(90deg);}` +
    `${nav} .nav-back-title{display:block;font-weight:700;padding-bottom:${settings.linkPadding}px;}` +
    (settings.dividerWidth ? `${nav} .nav-sub>*+.nav-item{${divider(settings)}}` : '') +
    `}` +
    (settings.menuDuration
      ? `@keyframes nav-level{from{opacity:0;transform:translateX(24px);}}` +
        `@media ${query}{@media (prefers-reduced-motion:no-preference){` +
        `${open}>.nav-sub{animation:nav-level ${settings.menuDuration}ms ease-out;}}}`
      : '') +
    // Without JavaScript there is no way back: every level is simply there.
    `@media ${query}{@media (scripting:none){` +
    `${nav} .nav-sub{display:block;padding-left:16px;}${nav} .nav-back{display:none;}}}`
  )
}

/**
 * A tree in a column of its own, such as the site's left bar: the entries take the whole width,
 * each level is drawn in by a line. Staying in view while the page scrolls is the bar's own setting.
 */
const sidebarCss = (nav: string, query: string): string =>
  within(
    query,
    `${nav} .nav-list{flex-wrap:nowrap;gap:0!important;}` +
      `${nav} .nav-list a{display:block;padding-block:6px;}` +
      `${nav} .nav-row{display:flex;width:100%;align-items:center;justify-content:space-between;}` +
      `${nav} .nav-row>a{flex:1;}` +
      `${nav} .nav-row>.nav-toggle:only-child{flex:1;justify-content:space-between;padding-block:6px;}` +
      `${nav} .nav-sub{margin-left:4px;padding-left:12px!important;` +
      `border-left:1px solid color-mix(in srgb,currentColor 20%,transparent);}`,
  )

/** The list as the burger button opens it, below the bar or in a drawer: links one below the other. */
const stackedCss = (nav: string, settings: NavSettings, look: NavLook, query: string): string =>
  within(
    query,
    `${nav}>.burger-button{display:flex;padding:8px;margin-right:-8px;cursor:pointer;}` +
      `${nav} .nav-list{flex-direction:column;gap:0!important;width:100%;text-align:${settings.menuAlign};` +
      (settings.menuFontSize ? `font-size:${settings.menuFontSize}px;` : '') +
      `}` +
      `${nav} .nav-list>.nav-item+.nav-item{${divider(settings)}}` +
      `${nav} .nav-list a{display:block;padding-block:${settings.linkPadding}px;}` +
      (look.buttons ? `${nav} .nav-list a.nav-link.nav-button{margin-block:8px;}` : ''),
  )

/** The element the menu sits in, also through payload-puck's visibility wrapper. */
const rowOf = (nav: string): string =>
  `:is(:has(>${nav}):not(.payload-puck-visibility),:has(>.payload-puck-visibility>${nav}))`

/** The menu the burger button opens below the bar. */
const burgerCss = (nav: string, settings: NavSettings, look: NavLook, query: string): string => {
  if (!query) return ''
  const row = rowOf(nav)
  const inRow = nav

  const background = colorOr(look.menuBackground, '')

  return (
    `@media ${query}{` +
    `${nav}:not([data-open]) .nav-list{display:none!important;}` +
    `${row}{flex-flow:row wrap;gap:${settings.menuGap}px;}` +
    `${inRow},${inRow}[data-open]>.burger-button{margin-left:auto;}` +
    `${inRow}[data-open]{display:contents;}` +
    `${inRow}[data-open] .nav-list{order:2;}` +
    (background
      ? `header:has(${nav}[data-open]),` +
        `${rowOf(`${nav}[data-open]`)}:not(header *){background-color:${background};}`
      : '') +
    `}` +
    (settings.menuDuration
      ? `@keyframes burger-open{from{opacity:0;transform:translateY(-8px);}}` +
        `@media ${query}{@media (prefers-reduced-motion:no-preference){` +
        `${nav}[data-open] .nav-list` +
        `{animation:burger-open ${settings.menuDuration}ms ease-out;}}}`
      : '') +
    // Without JavaScript the button does nothing, so the links are simply there.
    `@media ${query}{@media (scripting:none){` +
    `${nav}>.burger-button{display:none;}` +
    `${nav}:not([data-open]) .nav-list{display:flex!important;}` +
    `${inRow}{width:100%;}` +
    `}}`
  )
}

/**
 * The drawer: a panel over the whole window, dimming the page, with the menu sliding in from one
 * side. The component puts it in the browser's top layer, so a header with a blur or a transform
 * cannot hold it in. In the bar only the burger button is left, at the end of the row.
 */
const drawerCss = (nav: string, settings: NavSettings, look: NavLook, query: string): string => {
  if (!query) return ''
  const row = rowOf(nav)
  const inRow = nav
  const side = settings.drawerSide === 'left' ? 'left' : 'right'
  return (
    `@media ${query}{` +
    `${nav}:not([data-open]) .nav-panel{display:none!important;}` +
    `${nav}[data-open] .nav-panel{display:block;position:fixed;inset:0;z-index:1000;` +
    `width:auto;height:auto;max-width:none;max-height:none;margin:0;padding:0;border:0;overflow:hidden;` +
    `background:${colorOr(look.drawerOverlay, 'rgba(0,0,0,.4)')};}` +
    `${nav} .nav-drawer{display:flex;flex-direction:column;position:absolute;top:0;bottom:0;${side}:0;` +
    `box-sizing:border-box;width:min(${settings.drawerWidth || NAV_DEFAULTS.drawerWidth}px,calc(100% - 48px));` +
    `overflow-y:auto;overscroll-behavior:contain;padding:8px 24px 24px;` +
    `background:${colorOr(look.drawerBackground, '#ffffff')};` +
    `color:${colorOr(look.drawerTextColor, '#2d2d2a')};box-shadow:0 0 24px rgba(0,0,0,.2);}` +
    `${nav} .nav-close{display:flex;align-self:flex-end;padding:8px;margin-right:-8px;cursor:pointer;}` +
    `${row}{flex-flow:row wrap;align-items:center;gap:${settings.menuGap}px;}` +
    `${inRow}{margin-left:auto;}` +
    `}` +
    (settings.menuDuration ? drawerMotion(nav, settings, query, side) : '') +
    // Without JavaScript the button does nothing, so the links are simply there.
    `@media ${query}{@media (scripting:none){` +
    `${nav}>.burger-button,${nav} .nav-close{display:none;}` +
    // As specific as the rule that hides the closed panel, and later.
    `${nav}:not([data-open]) .nav-panel,${nav} .nav-drawer{display:contents!important;}` +
    `${inRow}{width:100%;}` +
    `}}`
  )
}
