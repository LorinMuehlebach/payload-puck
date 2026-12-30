'use client'

import { FieldLabel } from '@puckeditor/core'
import { useId, useMemo, useState, type DragEvent, type ReactNode } from 'react'
import { useNavLanguages, useNavPages } from './context'
import {
  codeLabel,
  EXPANDING_KINDS,
  ITEM_KINDS,
  MAX_DEPTH,
  type NavDevice,
  type NavItem,
  type NavLanguages,
  type NavPages,
} from './items'
import { look } from './look'
import { PagePicker } from './PagePicker'
import {
  childrenOf,
  flatten,
  indent,
  insertAt,
  move,
  outdent,
  placeOf,
  removeAt,
  shift,
  takesChildren,
  updateAt,
  type DropZone,
  type TreeItem,
  type TreePath,
} from './tree'

/**
 * The entries of a menu as an outline: drag an entry to move it, before or after another or
 * into it; click it for its settings. The buttons above the settings do the same without a
 * mouse. Every change writes the whole tree through `onChange`, so Puck's undo takes it back.
 */

export const KIND_LABELS: Record<NavItem['kind'], string> = {
  page: 'Page',
  children: 'Sub-pages',
  link: 'Link',
  group: 'Group',
  languages: 'Languages',
}

const KIND_HINTS: Record<NavItem['kind'], string> = {
  page: 'A page of this site',
  children: 'The pages below a page, each as its own entry',
  link: 'An address typed in: another site, #anchor, mailto:',
  group: 'Only a label, which opens its entries',
  languages: 'The current page in each language it is online in',
}

const TEXTS = {
  add: '+ Entry',
  addBelow: '+ Sub-entry',
  empty: 'No entries yet.',
  up: 'Move up',
  down: 'Move down',
  out: 'One level up',
  in: 'One level down (below the entry before)',
  remove: 'Remove',
  kind: 'Kind',
  page: 'Page',
  parent: 'Sub-pages of',
  label: 'Label',
  labelFor: { page: 'empty: the page title', link: 'empty: the address' },
  href: 'Address',
  hrefHint: 'e.g. https://…, #contact, mailto:…',
  sort: 'Order',
  byTitle: 'By title',
  byCreated: 'As created',
  newTab: 'Open in a new tab',
  button: 'Show as a button',
  hideOn: 'Hide on',
  buttonMark: 'Button',
  hiddenMark: 'not on',
  noChildrenHere: 'Has sub-entries, so it cannot be “Sub-pages” or “Languages”.',
  show: 'Show',
  layout: 'Layout',
  inRow: 'In one row, set apart',
  asDropdown: 'As a dropdown (current language)',
  byCode: 'Code (EN, DE)',
  byName: 'Name (English, Deutsch)',
  hideCurrent: 'Leave out the current language',
  flags: 'Show flags',
  languageSwitch: 'Language switch',
  oneLanguage: 'one language only',
  missing: 'Page missing',
  offline: 'not online',
  noLabel: 'No label',
  noPage: 'Pick a page',
  noHref: 'No address',
}

/** Phone first: the order of the screens from small to large. */
const HIDE_ON: [NavDevice, string][] = [
  ['phone', 'Phone'],
  ['tablet', 'Tablet'],
  ['desktop', 'Desktop'],
]

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')

/** Entries of a known kind, at every level: what the site would draw. Others are dropped. */
const known = (value: unknown): TreeItem[] =>
  Array.isArray(value)
    ? value
        .filter(
          (item): item is TreeItem =>
            typeof item === 'object' &&
            item !== null &&
            ITEM_KINDS.includes((item as TreeItem).kind as NavItem['kind']),
        )
        .map((item) => (Array.isArray(item.items) ? { ...item, items: known(item.items) } : item))
    : []

/** What the outline calls an entry, and what is wrong with it. */
const describe = (
  item: TreeItem,
  pages: NavPages,
  languages: NavLanguages | undefined,
): { title: string; problem?: string } => {
  const own = text(item.label)
  const page = item.page ? pages[String(item.page)] : undefined
  const problem = !item.page
    ? undefined
    : !page
      ? TEXTS.missing
      : page.online
        ? undefined
        : TEXTS.offline

  switch (item.kind) {
    case 'page':
      return { title: own || page?.title || TEXTS.noPage, problem }
    case 'children':
      return { title: page ? `${TEXTS.parent} ${page.title}` : TEXTS.noPage, problem }
    case 'link':
      return { title: own || text(item.href) || TEXTS.noHref }
    case 'languages':
      return {
        title:
          languages?.locales.map(({ code }) => codeLabel(code, languages.locales)).join(' · ') ||
          TEXTS.languageSwitch,
        problem: languages && languages.locales.length > 1 ? undefined : TEXTS.oneLanguage,
      }
    default:
      return { title: own || TEXTS.noLabel }
  }
}

/** Kind, and what else the entry asks for, as the outline shows it beside the name. */
const marks = (item: TreeItem): string[] => {
  const hidden = Array.isArray(item.hideOn) ? (item.hideOn as NavDevice[]) : []
  return [
    KIND_LABELS[item.kind as NavItem['kind']],
    ...(item.button === true && (item.kind === 'page' || item.kind === 'link')
      ? [TEXTS.buttonMark]
      : []),
    ...(hidden.length
      ? [
          `${TEXTS.hiddenMark} ${HIDE_ON.filter(([device]) => hidden.includes(device))
            .map(([, name]) => name)
            .join(', ')}`,
        ]
      : []),
  ]
}

const samePath = (a?: TreePath, b?: TreePath) =>
  Boolean(a && b) && a!.length === b!.length && a!.every((index, at) => index === b![at])

const NEW_ITEM: TreeItem = { kind: 'page', page: '' }

type Drop = { path: TreePath; zone: DropZone }

export const TreeField = ({
  field,
  value,
  onChange,
  readOnly,
}: {
  field: { label?: string; levels?: number }
  value: unknown
  onChange: (value: TreeItem[]) => void
  readOnly?: boolean
}) => {
  const levels = Math.min(field.levels ?? MAX_DEPTH, MAX_DEPTH)
  const pages = useNavPages()
  const languages = useNavLanguages()
  const items = useMemo(() => known(value), [value])
  const rows = useMemo(() => flatten(items), [items])
  const [selected, setSelected] = useState<TreePath>()
  const [dragged, setDragged] = useState<TreePath>()
  const [drop, setDrop] = useState<Drop>()

  const write = (next: TreeItem[], select?: TreePath) => {
    onChange(next)
    if (select) setSelected(select)
  }

  const apply = (result: { items: TreeItem[]; path: TreePath } | undefined) => {
    if (result) write(result.items, result.path)
  }

  const add = (parent: TreePath) => {
    const index = parent.length
      ? childrenOf(rows.find((row) => samePath(row.path, parent))?.item).length
      : items.length
    write(insertAt(items, { parent, index }, { ...NEW_ITEM }), [...parent, index])
  }

  /** Before, after or into the entry, by where over it the pointer is. */
  const zoneAt = (event: DragEvent<HTMLElement>, item: TreeItem, path: TreePath): DropZone => {
    const box = event.currentTarget.getBoundingClientRect()
    const at = (event.clientY - box.top) / box.height
    const inside = takesChildren(item) && path.length < levels
    if (inside && at > 0.3 && at < 0.7) return 'inside'
    return at < 0.5 ? 'before' : 'after'
  }

  const dropResult = (target: Drop) =>
    dragged ? move(items, dragged, placeOf(target.path, target.zone, items), levels) : undefined

  return (
    <FieldLabel label={field.label ?? ''} readOnly={readOnly} el="div">
      <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
        {rows.length ? null : <p style={{ ...look.muted, margin: '0 0 4px' }}>{TEXTS.empty}</p>}

        {rows.map(({ item, path }) => {
          const { title, problem } = describe(item, pages, languages)
          const isSelected = samePath(path, selected)
          const target = drop && samePath(drop.path, path) ? drop.zone : undefined
          const marker: Record<DropZone, string> = {
            before: 'inset 0 2px 0 var(--theme-success-500, #2b7a4b)',
            after: 'inset 0 -2px 0 var(--theme-success-500, #2b7a4b)',
            inside: 'inset 0 0 0 2px var(--theme-success-500, #2b7a4b)',
          }

          return (
            <div key={path.join('.')} style={{ marginLeft: `${(path.length - 1) * 16}px` }}>
              <div
                role="button"
                tabIndex={0}
                aria-expanded={isSelected}
                draggable={!readOnly}
                onClick={() => setSelected(isSelected ? undefined : path)}
                onKeyDown={(event) => {
                  if (event.target !== event.currentTarget) return
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    setSelected(isSelected ? undefined : path)
                  }
                }}
                onDragStart={(event) => {
                  event.dataTransfer.effectAllowed = 'move'
                  // Firefox starts a drag only with some data.
                  event.dataTransfer.setData('text/plain', title)
                  setDragged(path)
                }}
                onDragOver={(event) => {
                  if (!dragged) return
                  const zone = zoneAt(event, item, path)
                  if (!dropResult({ path, zone })) {
                    setDrop(undefined)
                    return
                  }
                  event.preventDefault()
                  event.dataTransfer.dropEffect = 'move'
                  if (!samePath(drop?.path, path) || drop?.zone !== zone) setDrop({ path, zone })
                }}
                onDrop={(event) => {
                  event.preventDefault()
                  const result = drop && dropResult(drop)
                  if (result) {
                    // The open entry follows when it is the one moved; any other would have moved
                    // under it, so it closes.
                    write(result.items, samePath(dragged, selected) ? result.path : undefined)
                    if (!samePath(dragged, selected)) setSelected(undefined)
                  }
                  setDrop(undefined)
                  setDragged(undefined)
                }}
                onDragEnd={() => {
                  setDrop(undefined)
                  setDragged(undefined)
                }}
                style={{
                  ...look.row,
                  ...(isSelected ? look.rowSelected : {}),
                  ...(isSelected ? { borderRadius: '5px 5px 0 0' } : {}),
                  ...(target ? { boxShadow: marker[target] } : {}),
                  ...(samePath(dragged, path) ? { opacity: 0.4 } : {}),
                }}
              >
                {readOnly ? null : (
                  <span aria-hidden="true" style={look.handle}>
                    ⠿
                  </span>
                )}
                <span
                  style={{
                    flex: 1,
                    minWidth: 0,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {title}
                </span>
                {problem ? <span style={{ ...look.kind, ...look.warning }}>{problem}</span> : null}
                <span style={look.kind}>{marks(item).join(' · ')}</span>
              </div>

              {isSelected ? (
                <Settings
                  item={item}
                  path={path}
                  items={items}
                  levels={levels}
                  pages={pages}
                  readOnly={readOnly}
                  onChange={(patch) => write(updateAt(items, path, patch))}
                  onApply={apply}
                  onRemove={() => {
                    write(removeAt(items, path))
                    setSelected(undefined)
                  }}
                  onAdd={() => add(path)}
                />
              ) : null}
            </div>
          )
        })}

        {readOnly ? null : (
          <button type="button" onClick={() => add([])} style={{ ...look.add, marginTop: '3px' }}>
            {TEXTS.add}
          </button>
        )}
      </div>
    </FieldLabel>
  )
}

const Labelled = ({ id, label, children }: { id: string; label: string; children: ReactNode }) => (
  <div>
    <label htmlFor={id} style={look.label}>
      {label}
    </label>
    {children}
  </div>
)

/** The settings of the open entry, with the buttons that move it. */
const Settings = ({
  item,
  path,
  items,
  levels,
  pages,
  readOnly,
  onChange,
  onApply,
  onRemove,
  onAdd,
}: {
  item: TreeItem
  path: TreePath
  items: TreeItem[]
  levels: number
  pages: NavPages
  readOnly?: boolean
  onChange: (patch: TreeItem) => void
  onApply: (result: { items: TreeItem[]; path: TreePath } | undefined) => void
  onRemove: () => void
  onAdd: () => void
}) => {
  const id = useId()
  const kind = item.kind as NavItem['kind']
  const hasChildren = childrenOf(item).length > 0
  const page = item.page ? pages[String(item.page)] : undefined
  const hidden = Array.isArray(item.hideOn) ? (item.hideOn as NavDevice[]) : []

  const tools: { label: string; icon: string; result: ReturnType<typeof shift> }[] = [
    { label: TEXTS.up, icon: '↑', result: shift(items, path, -1, levels) },
    { label: TEXTS.down, icon: '↓', result: shift(items, path, 1, levels) },
    { label: TEXTS.out, icon: '←', result: outdent(items, path, levels) },
    { label: TEXTS.in, icon: '→', result: indent(items, path, levels) },
  ]

  return (
    <div style={look.panel}>
      {readOnly ? null : (
        <div style={look.tools}>
          {tools.map((tool) => (
            <button
              key={tool.icon}
              type="button"
              aria-label={tool.label}
              title={tool.label}
              disabled={!tool.result}
              onClick={() => onApply(tool.result)}
              style={{ ...look.tool, ...(tool.result ? {} : { opacity: 0.35, cursor: 'default' }) }}
            >
              {tool.icon}
            </button>
          ))}
          <button
            type="button"
            onClick={onRemove}
            style={{ ...look.tool, ...look.warning, marginLeft: 'auto' }}
          >
            {TEXTS.remove}
          </button>
        </div>
      )}

      <Labelled id={`${id}-kind`} label={TEXTS.kind}>
        <select
          id={`${id}-kind`}
          value={kind}
          disabled={readOnly}
          onChange={(event) => onChange({ kind: event.target.value })}
          style={look.input}
        >
          {ITEM_KINDS.map((value) => (
            <option
              key={value}
              value={value}
              disabled={EXPANDING_KINDS.includes(value) && hasChildren}
            >
              {KIND_LABELS[value]} – {KIND_HINTS[value]}
            </option>
          ))}
        </select>
        {hasChildren ? <span style={look.muted}>{TEXTS.noChildrenHere}</span> : null}
      </Labelled>

      {kind === 'page' || kind === 'children' ? (
        <Labelled id={`${id}-page`} label={kind === 'page' ? TEXTS.page : TEXTS.parent}>
          <PagePicker
            id={`${id}-page`}
            value={item.page ? String(item.page) : ''}
            onChange={(page) => onChange({ page })}
            readOnly={readOnly}
          />
        </Labelled>
      ) : null}

      {kind === 'page' || kind === 'link' || kind === 'group' ? (
        <Labelled id={`${id}-label`} label={TEXTS.label}>
          <input
            id={`${id}-label`}
            type="text"
            value={typeof item.label === 'string' ? item.label : ''}
            placeholder={
              kind === 'page'
                ? page?.title || TEXTS.labelFor.page
                : kind === 'link'
                  ? text(item.href) || TEXTS.labelFor.link
                  : ''
            }
            readOnly={readOnly}
            onChange={(event) => onChange({ label: event.target.value })}
            style={look.input}
          />
        </Labelled>
      ) : null}

      {kind === 'link' ? (
        <Labelled id={`${id}-href`} label={TEXTS.href}>
          <input
            id={`${id}-href`}
            type="text"
            value={typeof item.href === 'string' ? item.href : ''}
            placeholder={TEXTS.hrefHint}
            readOnly={readOnly}
            onChange={(event) => onChange({ href: event.target.value })}
            style={look.input}
          />
        </Labelled>
      ) : null}

      {kind === 'children' ? (
        <Labelled id={`${id}-sort`} label={TEXTS.sort}>
          <select
            id={`${id}-sort`}
            value={item.sort === 'created' ? 'created' : 'title'}
            disabled={readOnly}
            onChange={(event) => onChange({ sort: event.target.value })}
            style={look.input}
          >
            <option value="title">{TEXTS.byTitle}</option>
            <option value="created">{TEXTS.byCreated}</option>
          </select>
        </Labelled>
      ) : null}

      {kind === 'languages' ? (
        <>
          <Labelled id={`${id}-layout`} label={TEXTS.layout}>
            <select
              id={`${id}-layout`}
              value={item.layout === 'dropdown' ? 'dropdown' : 'row'}
              disabled={readOnly}
              onChange={(event) => onChange({ layout: event.target.value })}
              style={look.input}
            >
              <option value="row">{TEXTS.inRow}</option>
              <option value="dropdown">{TEXTS.asDropdown}</option>
            </select>
          </Labelled>
          <Labelled id={`${id}-show`} label={TEXTS.show}>
            <select
              id={`${id}-show`}
              value={item.show === 'name' ? 'name' : 'code'}
              disabled={readOnly}
              onChange={(event) => onChange({ show: event.target.value })}
              style={look.input}
            >
              <option value="code">{TEXTS.byCode}</option>
              <option value="name">{TEXTS.byName}</option>
            </select>
          </Labelled>
          <label style={look.check}>
            <input
              type="checkbox"
              checked={item.hideCurrent === true}
              disabled={readOnly}
              onChange={(event) => onChange({ hideCurrent: event.target.checked })}
            />
            {TEXTS.hideCurrent}
          </label>
          <label style={look.check}>
            <input
              type="checkbox"
              checked={item.flags === true}
              disabled={readOnly}
              onChange={(event) => onChange({ flags: event.target.checked })}
            />
            {TEXTS.flags}
          </label>
        </>
      ) : null}

      {kind !== 'group' && kind !== 'languages' ? (
        <label style={look.check}>
          <input
            type="checkbox"
            checked={item.newTab === true}
            disabled={readOnly}
            onChange={(event) => onChange({ newTab: event.target.checked })}
          />
          {TEXTS.newTab}
        </label>
      ) : null}

      {kind === 'page' || kind === 'link' ? (
        <label style={look.check}>
          <input
            type="checkbox"
            checked={item.button === true}
            disabled={readOnly}
            onChange={(event) => onChange({ button: event.target.checked })}
          />
          {TEXTS.button}
        </label>
      ) : null}

      <fieldset style={look.fieldset}>
        <legend style={look.label}>{TEXTS.hideOn}</legend>
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
          {HIDE_ON.map(([device, name]) => (
            <label key={device} style={look.check}>
              <input
                type="checkbox"
                checked={hidden.includes(device)}
                disabled={readOnly}
                onChange={(event) =>
                  onChange({
                    hideOn: HIDE_ON.map(([other]) => other).filter((other) =>
                      other === device ? event.target.checked : hidden.includes(other),
                    ),
                  })
                }
              />
              {name}
            </label>
          ))}
        </div>
      </fieldset>

      {!readOnly && takesChildren(item) && path.length < levels ? (
        <button type="button" onClick={onAdd} style={look.add}>
          {TEXTS.addBelow}
        </button>
      ) : null}
    </div>
  )
}
