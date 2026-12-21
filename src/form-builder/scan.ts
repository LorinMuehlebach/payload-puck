import { isBlockHidden } from '../visibility/core.js'
import { fieldBlock, formBlock, submitBlock } from './markers.js'

export type FormPart = 'form' | 'field' | 'submit' | undefined
export interface Placed { names: Set<string>; firstSubmit?: string }

/**
 * What a form's slot holds: the field names placed and the first Submit,
 * skipping hidden blocks and nested forms. The page and the editor count the
 * same way, so both show the unplaced fields in the same spot: before the first
 * Submit, or at the end.
 */
export function scanForm(value: unknown, part: (type: string) => FormPart, found: Placed = { names: new Set() }): Placed {
  if (Array.isArray(value)) { for (const v of value) scanForm(v, part, found); return found }
  if (!value || typeof value !== 'object') return found
  const item = value as { type?: unknown; props?: Record<string, unknown> }
  if (typeof item.type === 'string' && item.props && typeof item.props === 'object') {
    const kind = part(item.type)
    if (kind === 'form' || isBlockHidden(item as never)) return found
    if (kind === 'field' && typeof item.props.name === 'string' && item.props.name) found.names.add(item.props.name)
    if (kind === 'submit' && found.firstSubmit === undefined) found.firstSubmit = String(item.props.id)
    for (const v of Object.values(item.props)) scanForm(v, part, found)
    return found
  }
  for (const v of Object.values(value)) scanForm(v, part, found)
  return found
}

/** Part lookup by marker, for a composed config whose component names the host may have changed. */
export function partFor(components: Record<string, object>) {
  return (type: string): FormPart => {
    const c = Object.hasOwn(components, type) ? components[type] : undefined
    return !c ? undefined : formBlock in c ? 'form' : fieldBlock in c ? 'field' : submitBlock in c ? 'submit' : undefined
  }
}

export const isEmptySlot = (content: unknown) => !Array.isArray(content) || content.length === 0

/**
 * The fields a form shows: all of them, in the form's order, while its slot is
 * empty; otherwise exactly the Field blocks placed. The page and the submit
 * handler use the same rule, so nothing is accepted that visitors could not fill in.
 */
export function shownFields<F extends { name: string }>(fields: F[], content: unknown, part: (type: string) => FormPart): F[] {
  if (isEmptySlot(content)) return fields
  const placed = scanForm(content, part)
  return fields.filter((f) => placed.names.has(f.name))
}
