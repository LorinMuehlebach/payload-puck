/**
 * Moving entries around in a menu: the steps of the tree field, without React.
 *
 * An entry is found by its path, the positions from the top down: `[2, 0]` is the first entry
 * below the third. Every step returns new arrays and leaves the old ones as they were, so Puck
 * gets a value it can put on its undo list. A step that is not possible returns `undefined`.
 */

import { EXPANDING_KINDS } from './items'

export type TreePath = number[]

/** An entry as the tree sees it: anything, with entries of its own below `items`. */
export type TreeItem = Record<string, unknown> & { kind?: unknown; items?: unknown }

/** Where an entry goes: below which entry (`[]` for the top), at which position. */
export type TreePlace = { parent: TreePath; index: number }

/** Over an entry while dragging: before it, after it, or as its last sub-entry. */
export type DropZone = 'before' | 'after' | 'inside'

export const childrenOf = (item: TreeItem | undefined): TreeItem[] =>
  Array.isArray(item?.items) ? (item.items as TreeItem[]) : []

/** Whether an entry can have entries of its own: a list of sub-pages has its pages instead. */
export const takesChildren = (item: TreeItem | undefined): boolean =>
  !EXPANDING_KINDS.includes(String(item?.kind))

export const itemAt = (items: TreeItem[], path: TreePath): TreeItem | undefined => {
  let list = items
  let item: TreeItem | undefined
  for (const index of path) {
    item = list[index]
    if (!item) return undefined
    list = childrenOf(item)
  }
  return item
}

/** How many levels an entry fills, itself included. */
export const levelsOf = (item: TreeItem): number =>
  1 + Math.max(0, ...childrenOf(item).map(levelsOf))

const samePath = (a: TreePath, b: TreePath) =>
  a.length === b.length && a.every((index, at) => index === b[at])

const startsWith = (path: TreePath, prefix: TreePath) =>
  prefix.length <= path.length && prefix.every((index, at) => path[at] === index)

/** The list at `parent` replaced by what `change` makes of it. */
const withList = (
  items: TreeItem[],
  parent: TreePath,
  change: (list: TreeItem[]) => TreeItem[],
): TreeItem[] => {
  if (!parent.length) return change([...items])
  const [first, ...rest] = parent
  return items.map((item, index) =>
    index === first ? { ...item, items: withList(childrenOf(item), rest, change) } : item,
  )
}

export const updateAt = (items: TreeItem[], path: TreePath, patch: TreeItem): TreeItem[] =>
  withList(items, path.slice(0, -1), (list) =>
    list.map((item, index) => (index === path.at(-1) ? { ...item, ...patch } : item)),
  )

export const removeAt = (items: TreeItem[], path: TreePath): TreeItem[] =>
  withList(items, path.slice(0, -1), (list) => list.filter((_, index) => index !== path.at(-1)))

/** Whether `item` may go below `parent`, without going deeper than `levels`. */
export const fits = (
  items: TreeItem[],
  item: TreeItem,
  parent: TreePath,
  levels: number,
): boolean =>
  parent.length + levelsOf(item) <= levels &&
  (!parent.length || takesChildren(itemAt(items, parent)))

export const insertAt = (items: TreeItem[], { parent, index }: TreePlace, item: TreeItem) =>
  withList(items, parent, (list) => [...list.slice(0, index), item, ...list.slice(index)])

/**
 * The entry at `from` taken out and put at `to`, with the path it ends up at. `to` is a place
 * in the tree as it was before: the step itself accounts for the entry that left.
 */
export const move = (
  items: TreeItem[],
  from: TreePath,
  to: TreePlace,
  levels: number,
): { items: TreeItem[]; path: TreePath } | undefined => {
  const item = itemAt(items, from)
  if (!item || !from.length) return undefined
  // Into itself or its own sub-entries.
  if (startsWith(to.parent, from)) return undefined
  if (!fits(items, item, to.parent, levels)) return undefined

  // Taking the entry out moves its later siblings, and whatever lies below them, up by one.
  const parent = [...to.parent]
  let { index } = to
  const depth = from.length - 1
  const sameList = startsWith(parent, from.slice(0, -1))
  if (sameList && parent.length > depth && parent[depth] > from[depth]) parent[depth] -= 1
  if (sameList && parent.length === depth && index > from[depth]) index -= 1

  const path = [...parent, index]
  if (samePath(path, from)) return undefined
  return { items: insertAt(removeAt(items, from), { parent, index }, item), path }
}

/** Where a drop over the entry at `over` puts the dragged entry. */
export const placeOf = (over: TreePath, zone: DropZone, items: TreeItem[]): TreePlace =>
  zone === 'inside'
    ? { parent: over, index: childrenOf(itemAt(items, over)).length }
    : { parent: over.slice(0, -1), index: over.at(-1)! + (zone === 'after' ? 1 : 0) }

/** One up or down among its siblings. */
export const shift = (items: TreeItem[], path: TreePath, by: -1 | 1, levels: number) => {
  const index = path.at(-1)!
  const siblings = path.length > 1 ? childrenOf(itemAt(items, path.slice(0, -1))) : items
  if (index + by < 0 || index + by >= siblings.length) return undefined
  return move(items, path, { parent: path.slice(0, -1), index: index + (by > 0 ? 2 : -1) }, levels)
}

/** Below the entry before it, as its last sub-entry. */
export const indent = (items: TreeItem[], path: TreePath, levels: number) => {
  const index = path.at(-1)!
  if (index === 0) return undefined
  const before = [...path.slice(0, -1), index - 1]
  return move(items, path, placeOf(before, 'inside', items), levels)
}

/** Out of its entry, right after it. */
export const outdent = (items: TreeItem[], path: TreePath, levels: number) => {
  if (path.length < 2) return undefined
  return move(items, path, placeOf(path.slice(0, -1), 'after', items), levels)
}

/** Every entry with its path, top to bottom, as the outline shows them. */
export const flatten = (
  items: TreeItem[],
  parent: TreePath = [],
): { item: TreeItem; path: TreePath }[] =>
  items.flatMap((item, index) => {
    const path = [...parent, index]
    return [{ item, path }, ...flatten(childrenOf(item), path)]
  })
