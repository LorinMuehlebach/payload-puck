'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useNavEditedPath, useNavLanguages, useNavPages } from './context'
import {
  itemsOf,
  NAV_DATA_PROP,
  resolveItems,
  type NavData,
  type NavDevice,
  type ResolvedItem,
} from './items'
import {
  DEVICES,
  deviceAt,
  drawerTime,
  formOf,
  navCss,
  navSettings,
  subOf,
  TEXT_DEFAULTS,
  type NavSettings,
} from './settings'

/**
 * The menu as it is drawn: one list of links, with lists inside for the submenus.
 *
 * Every form is in the same markup, and CSS picks one by the width of the window, so nothing jumps
 * when the page loads and the links are there for search engines. Only what a click changes needs
 * to know the device: whether a submenu drops down, which closes the others, or folds out.
 */

/** Puck's handle on the block in the editor; nothing on the site. */
export type NavPuck = { isEditing?: boolean; dragRef?: (element: Element | null) => void }

/**
 * A colour from payload-puck's colour picker (`{ hex, opacity }`) as CSS. Its own copy: the field
 * helpers are client code, and the block renders on the server too.
 */
const colorCss = (value: unknown): string | undefined => {
  const { hex, opacity = 100 } = (value ?? {}) as { hex?: unknown; opacity?: unknown }
  if (typeof hex !== 'string' || !/^#[0-9a-f]{6}$/i.test(hex)) return undefined
  const alpha = typeof opacity === 'number' ? Math.min(Math.max(opacity, 0), 100) / 100 : 1
  if (alpha === 1) return hex
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16))
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

type Props = Record<string, unknown>

export const TEXTS = {
  ...TEXT_DEFAULTS,
  offline: 'Not online',
}

const str = (value: unknown, fallback = ''): string =>
  typeof value === 'string' ? value : fallback

/** Puck's handle on the block, for its outermost element. Only set in the editor. */

/**
 * A <style> with rules made while rendering. Parts come from what editors enter, and the browser
 * ends a <style> at the first `</style`; in CSS `<\/` means the same as `</`.
 */
const Css = ({ children }: { children: string }) => (
  <style dangerouslySetInnerHTML={{ __html: children.replace(/<\//g, '<\\/') }} />
)

/** A new tab where the entry asks for one; dimmed where its page is not online (editor only). */
const entryProps = (item: ResolvedItem) => ({
  ...(item.newTab ? { target: '_blank', rel: 'noopener noreferrer' } : {}),
  ...(item.offline ? { style: { opacity: 0.5 }, title: TEXTS.offline } : {}),
  // A language entry: read out in its own language, and says where it leads.
  ...(item.lang ? { lang: item.lang, hrefLang: item.lang } : {}),
})

/**
 * The device whose range the window is in, once it is known. The window is the one the menu sits
 * in: in the editor that is the canvas, whose width is the device being looked at.
 */
const useDevice = (
  element: React.RefObject<HTMLElement | null>,
  settings: NavSettings,
): NavDevice | undefined => {
  const [device, setDevice] = useState<NavDevice>()
  const { desktopFrom, tabletFrom } = settings
  useEffect(() => {
    const view = element.current?.ownerDocument.defaultView
    if (!view) return
    const update = () =>
      setDevice(deviceAt({ desktopFrom, tabletFrom } as NavSettings, view.innerWidth))
    update()
    view.addEventListener('resize', update)
    return () => view.removeEventListener('resize', update)
  }, [element, desktopFrom, tabletFrom])
  return device
}

/** What grows when the burger menu opens: the header, elsewhere the row around the menu. */
const barOf = (nav: HTMLElement | null): HTMLElement | null => {
  const header = nav?.closest<HTMLElement>('header')
  if (header) return header
  const parent = nav?.parentElement
  return parent?.classList.contains('payload-puck-visibility')
    ? parent.parentElement
    : (parent ?? null)
}

/**
 * Everything on the page but the menu, made inert while the drawer is open: the siblings of every
 * element the menu lies in. Gives back a way to undo it, leaving alone what was inert before.
 */
const makeRestInert = (element: HTMLElement): (() => void) => {
  const touched: Element[] = []
  const body = element.ownerDocument.body
  for (let inner: Element = element; inner !== body && inner.parentElement;) {
    const outer: HTMLElement = inner.parentElement
    for (const sibling of Array.from(outer.children))
      if (sibling !== inner && !sibling.hasAttribute('inert')) {
        sibling.setAttribute('inert', '')
        touched.push(sibling)
      }
    inner = outer
  }
  return () => touched.forEach((sibling) => sibling.removeAttribute('inert'))
}

/** The browser's top layer, where no header's blur or transform holds the drawer in. */
const popover = (element: HTMLElement | null, show: boolean) => {
  if (!element || typeof element.showPopover !== 'function') return
  const open = element.matches(':popover-open')
  if (show && !open) element.showPopover()
  if (!show && open) element.hidePopover()
}

const Cross = () => (
  <svg
    viewBox="0 0 24 24"
    width="24"
    height="24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <path d="M5 5l14 14M19 5L5 19" />
  </svg>
)

const Chevron = () => (
  <svg
    viewBox="0 0 24 24"
    width="1em"
    height="1em"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="m6 9 6 6 6-6" />
  </svg>
)

/** A label, after its flag if it has one: the flag is decoration, the label says it. */
const withFlag = (item: ResolvedItem): ReactNode =>
  item.flag ? (
    // One element: a toggle spreads its children apart, the label from its arrow.
    <span className="nav-label">
      <span className="nav-flag" aria-hidden="true">
        {item.flag}
      </span>
      {item.label}
    </span>
  ) : (
    item.label
  )

/** Whether any entry anywhere asks for this. */
const anywhere = (items: ResolvedItem[], test: (item: ResolvedItem) => boolean): boolean =>
  items.some((item) => test(item) || anywhere(item.items, test))

/**
 * `props` without Puck's own `puck`, which holds functions: on the site the block renders on the
 * server and hands only data to this client component. `puck` comes along in the editor.
 */
export const NavMenu = ({ props, puck = {} }: { props: Props; puck?: NavPuck }) => {
  // On the site and in the Preview the data comes with the props; on the canvas from the editor.
  const given = props[NAV_DATA_PROP] as NavData | undefined
  const editorPages = useNavPages()
  const editorLanguages = useNavLanguages()
  const editedPath = useNavEditedPath()
  const browserPath = usePathname()
  const pathname = given?.path ?? editedPath ?? browserPath
  const items = resolveItems(itemsOf(props), given?.pages ?? editorPages, {
    languages: given?.languages ?? editorLanguages,
    pathname,
  })
  const settings = navSettings(props)
  /** A text of the menu: the block's own, in the language of its page, or the default. */
  const own = (key: string, fallback: string) => str(props[key]).trim() || fallback
  const listId = useId()
  const name = `nav-${(str(props.id) || listId).replace(/[^a-zA-Z0-9_-]/g, '-')}`
  const nav = useRef<HTMLElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  /** Whether focus goes back to the burger button when the drawer closes: not after a link. */
  const returnFocus = useRef(false)
  /** What to focus once the next render is on the screen. */
  const focusNext = useRef<(() => void) | null>(null)
  const barHeight = useRef(0)
  const editing = Boolean(puck.isEditing)

  const device = useDevice(nav, settings)
  const form = device ? formOf(settings, device) : undefined
  const sub = device ? subOf(settings, device) : undefined
  const dropdown = sub === 'hover' || sub === 'click'
  // One path open at a time, as with dropdowns: each level takes the place of the one above.
  const onePath = dropdown || sub === 'levels'
  const forms = DEVICES.map((name) => formOf(settings, name))
  const hasDrawer = forms.includes('drawer')
  const hasBurger = hasDrawer || forms.includes('burger')
  const hasLevels = DEVICES.some((name) => subOf(settings, name) === 'levels')
  const overlay = settings.menuMode === 'overlay'

  /*
   * Open on one page and one device only. The header outlives a change of page, and the menu must
   * not; and a drawer left open on a phone is no row on a desktop.
   */
  const [openOn, setOpenOn] = useState<{ path: string; device?: NavDevice } | null>(null)
  /** The drawer on its way out: still open, while it slides away. */
  const [leaving, setLeaving] = useState(false)
  const leave = useRef<ReturnType<typeof setTimeout>>(undefined)
  const open = hasBurger && openOn?.path === pathname && openOn.device === device
  const drawerOpen = open && form === 'drawer'

  /*
   * Which submenus a click has opened or closed, on this page and device only, by the path of their
   * entry ("1", "1.0"). Where they fold out, the one with the current page is open from the start.
   */
  const [clicked, setClicked] = useState<{
    on: string
    device?: NavDevice
    open: Record<string, boolean>
  }>()

  /** Opens or closes the burger menu; each time it opens at the top level. */
  const toggle = () => {
    barHeight.current = barOf(nav.current)?.offsetHeight ?? 0
    returnFocus.current = true
    setOpenOn(open ? null : { path: pathname, device })
    setClicked(undefined)
  }

  const closeMenu = () => {
    returnFocus.current = true
    const view = nav.current?.ownerDocument.defaultView
    const still = view?.matchMedia('(prefers-reduced-motion: reduce)').matches
    const done = () => {
      setLeaving(false)
      setOpenOn(null)
      setClicked(undefined)
    }
    // The drawer slides away first; anything else closes at once.
    if (drawerOpen && settings.menuDuration && !still) {
      if (leave.current) return
      setLeaving(true)
      leave.current = setTimeout(() => {
        leave.current = undefined
        done()
      }, drawerTime(settings))
    } else done()
  }

  useEffect(() => () => clearTimeout(leave.current), [])

  /*
   * Over the page: the header grows as it does otherwise, and gives back below what it has grown,
   * so the page stays where it was. That way the menu has the header's own background.
   */
  useLayoutEffect(() => {
    const bar = barOf(nav.current)
    if (!open || !overlay || form !== 'burger' || !bar) return

    const { position, zIndex, marginBottom } = bar.style
    const observer = new ResizeObserver(() => {
      bar.style.marginBottom = `${barHeight.current - bar.offsetHeight}px`
    })
    Object.assign(bar.style, {
      position: 'relative',
      zIndex: '50',
      marginBottom: `${barHeight.current - bar.offsetHeight}px`,
    })
    observer.observe(bar)
    return () => {
      observer.disconnect()
      Object.assign(bar.style, { position, zIndex, marginBottom })
    }
  }, [open, overlay, form])

  /*
   * The drawer is a modal dialog: it lies over the page in the top layer, the page behind can be
   * neither reached nor scrolled, and focus starts on its close button and comes back to the burger.
   */
  useLayoutEffect(() => {
    const element = nav.current
    if (!drawerOpen || !element) return
    popover(panel.current, true)
    const restore = makeRestInert(element)
    const root = element.ownerDocument.documentElement
    const { overflow } = root.style
    root.style.overflow = 'hidden'
    returnFocus.current = false
    // Without `preventScroll` the browser scrolls the panel to the button while the drawer is still
    // off screen: the drawer jumps in, and the slide then pushes it back.
    panel.current?.querySelector<HTMLElement>('.nav-close')?.focus({ preventScroll: true })
    return () => {
      popover(panel.current, false)
      restore()
      root.style.overflow = overflow
      if (returnFocus.current) button.current?.focus()
    }
  }, [drawerOpen])

  useEffect(() => {
    const next = focusNext.current
    focusNext.current = null
    next?.()
  })

  const ref = useCallback(
    (element: HTMLElement | null) => {
      nav.current = element
      puck.dragRef?.(element)
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [puck.dragRef],
  )

  /*
   * A detail page counts as its section, so /courses/beginners still marks "Courses": that is what
   * a reader following the menu expects, and it is what aria-current="page" is for. The homepage
   * would be every page's section, so it only marks itself, and a language is the page itself.
   */
  const isCurrent = ({ href, home, exact }: ResolvedItem) =>
    Boolean(href) &&
    (pathname === href || (!exact && !home && href !== '/' && pathname.startsWith(`${href}/`)))

  // The language switch is no part of the site's tree: it neither opens nor marks itself here.
  const isBranch = (item: ResolvedItem): boolean =>
    !item.languageSwitch && item.items.some((child) => isCurrent(child) || isBranch(child))

  const choice = clicked?.on === pathname && clicked.device === device ? clicked.open : {}
  const isOpen = (key: string, item: ResolvedItem) =>
    sub === 'open' || (choice[key] ?? (sub === 'accordion' && isBranch(item)))

  const toggleItem = (key: string, item: ResolvedItem) => {
    if (sub === 'open') return
    const next = !isOpen(key, item)
    if (onePath) {
      // One open at a time: what stays open are the ones this lies in.
      const around = Object.fromEntries(
        Object.entries(choice).filter(([other, value]) => value && key.startsWith(`${other}.`)),
      )
      setClicked({ on: pathname, device, open: next ? { ...around, [key]: true } : around })
    } else {
      setClicked({ on: pathname, device, open: { ...choice, [key]: next } })
    }
  }
  const anyOpen = dropdown && Object.values(choice).some(Boolean)

  // A dropdown closes when somebody turns to something else.
  useEffect(() => {
    if (!anyOpen) return
    const close = (event: Event) => {
      if (!nav.current?.contains(event.target as Node)) setClicked(undefined)
    }
    const document = nav.current?.ownerDocument
    document?.addEventListener('pointerdown', close)
    document?.addEventListener('focusin', close)
    return () => {
      document?.removeEventListener('pointerdown', close)
      document?.removeEventListener('focusin', close)
    }
  }, [anyOpen])

  const submenuIdOf = (key: string) => `${listId}-${key.replace(/\./g, '-')}`

  /** A level of its own: in, focus goes to its way back; out, to the entry that led there. */
  const enterLevel = (key: string, item: ResolvedItem) => {
    const entering = !isOpen(key, item)
    toggleItem(key, item)
    const submenu = nav.current?.ownerDocument.getElementById(submenuIdOf(key))
    focusNext.current = () =>
      (entering
        ? submenu?.querySelector<HTMLElement>(':scope>.nav-back>.nav-back-button')
        : submenu?.parentElement?.querySelector<HTMLElement>(':scope>.nav-row>.nav-toggle')
      )?.focus({ preventScroll: true })
  }

  // After a link, focus belongs to the new page.
  const closeAll = () => {
    returnFocus.current = false
    clearTimeout(leave.current)
    leave.current = undefined
    setLeaving(false)
    setOpenOn(null)
    setClicked(undefined)
  }

  const color = (key: string) => colorCss(props[key])
  const css = navCss(name, settings, {
    menuBackground: color('menuBackground'),
    subBackground: color('subBackground'),
    subTextColor: color('subTextColor'),
    buttonBackground: color('buttonBackground'),
    buttonTextColor: color('buttonTextColor'),
    drawerBackground: color('drawerBackground'),
    drawerTextColor: color('drawerTextColor'),
    drawerOverlay: color('drawerOverlay'),
    submenus: anywhere(items, (item) => item.items.length > 0),
    buttons: anywhere(items, (item) => Boolean(item.button && item.href)),
    hidden: anywhere(items, (item) => Boolean(item.hideOn?.length)),
    languages: items.some((item) => Boolean(item.languageSwitch)),
  })

  const entries = (list: ResolvedItem[], parent: string, level: number): ReactNode =>
    list.map((item, index) => {
      const key = parent ? `${parent}.${index}` : String(index)
      const hide = item.hideOn?.length ? item.hideOn.join(' ') : undefined
      const linkTo = (entry: ResolvedItem) => (
        <Link
          key={entry.href}
          href={entry.href!}
          className={entry.button ? 'nav-link nav-button' : 'nav-link'}
          aria-current={isCurrent(entry) ? 'page' : undefined}
          onClick={closeAll}
          {...entryProps(entry)}
        >
          {withFlag(entry)}
        </Link>
      )
      const link = item.href ? linkTo(item) : null
      const className = item.languageSwitch ? 'nav-item nav-languages' : 'nav-item'
      const languageLabel = own('languageLabel', TEXTS.language)

      // The languages side by side, one entry set off from the others.
      if (item.languages)
        return (
          <li key={key} className={className} data-hide={hide}>
            <span className="nav-langs" role="group" aria-label={languageLabel}>
              {item.languages.map(linkTo)}
            </span>
          </li>
        )

      if (!item.items.length)
        return (
          <li key={key} className={className} data-hide={hide}>
            {link}
          </li>
        )

      const submenuId = submenuIdOf(key)
      const expanded = isOpen(key, item)
      return (
        <li
          key={key}
          className={className}
          data-open={expanded || undefined}
          data-branch={isBranch(item) || undefined}
          data-hide={hide}
          // With a mouse a dropdown is open as long as the pointer is there, clicked or not.
          onPointerLeave={
            level > 1
              ? undefined
              : (event) => {
                  if (event.pointerType === 'mouse' && anyOpen && !open && sub === 'hover')
                    setClicked(undefined)
                }
          }
        >
          <span className="nav-row">
            {link}
            <button
              type="button"
              className="nav-toggle"
              aria-expanded={expanded}
              aria-controls={submenuId}
              aria-label={
                item.href
                  ? `${own('submenuLabel', TEXTS.submenu)} ${item.label}`
                  : item.languageSwitch
                    ? `${languageLabel}: ${item.label}`
                    : undefined
              }
              // On the canvas a click selects the block.
              onClick={
                editing
                  ? undefined
                  : () => (sub === 'levels' ? enterLevel(key, item) : toggleItem(key, item))
              }
            >
              {item.href ? null : withFlag(item)}
              <Chevron />
            </button>
          </span>
          <ul id={submenuId} className="nav-sub" data-level={level + 1}>
            {hasLevels ? (
              <li className="nav-back">
                <button
                  type="button"
                  className="nav-back-button"
                  onClick={editing ? undefined : () => enterLevel(key, item)}
                >
                  <Chevron />
                  {own('backLabel', TEXTS.back)}
                </button>
                <span className="nav-back-title">{item.label}</span>
              </li>
            ) : null}
            {entries(item.items, key, level + 1)}
          </ul>
        </li>
      )
    })

  const list = (
    <ul id={listId} className="nav-list" style={{ gap: str(props.gap, '28px') }}>
      {entries(items, '', 1)}
    </ul>
  )

  return (
    <>
      <Css>{css}</Css>
      <nav
        ref={ref}
        aria-label={own('ariaLabel', TEXTS.navigation)}
        className={`nav-menu ${name}`}
        data-open={open || undefined}
        data-leaving={leaving || undefined}
        onKeyDown={(event) => {
          if (event.key !== 'Escape') return
          if (anyOpen) {
            const item = (event.target as HTMLElement).closest('.nav-item[data-open]')
            item?.querySelector<HTMLElement>('.nav-toggle')?.focus()
            setClicked(undefined)
          } else if (open) {
            closeMenu()
            // The drawer gives focus back itself, once the page is no longer inert.
            if (!drawerOpen) button.current?.focus()
          }
        }}
      >
        {hasBurger ? (
          <button
            ref={button}
            type="button"
            className="burger-button"
            inert={drawerOpen || undefined}
            aria-label={own('menuLabel', TEXTS.menu)}
            aria-expanded={open}
            aria-controls={listId}
            onClick={editing ? undefined : toggle}
          >
            <svg
              viewBox="0 0 24 24"
              width={settings.burgerSize}
              height={settings.burgerSize}
              fill="none"
              stroke="currentColor"
              // Of the drawing's 24 units, so that it comes out as the pixels asked for.
              strokeWidth={(settings.burgerStroke * 24) / settings.burgerSize}
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d={open ? 'M5 5l14 14M19 5L5 19' : 'M3 6h18M3 12h18M3 18h18'} />
            </svg>
          </button>
        ) : null}
        {hasDrawer ? (
          <div
            ref={panel}
            className="nav-panel"
            popover="manual"
            role="presentation"
            // The dimmed page around the drawer.
            onClick={(event) => {
              if (event.target === event.currentTarget) closeMenu()
            }}
          >
            <div
              className="nav-drawer"
              role={drawerOpen ? 'dialog' : undefined}
              aria-modal={drawerOpen || undefined}
              aria-label={drawerOpen ? own('menuLabel', TEXTS.menu) : undefined}
            >
              <button
                type="button"
                className="nav-close"
                aria-label={own('closeLabel', TEXTS.close)}
                onClick={editing ? undefined : closeMenu}
              >
                <Cross />
              </button>
              {list}
            </div>
          </div>
        ) : (
          list
        )}
      </nav>
    </>
  )
}
