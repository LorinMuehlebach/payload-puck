import type { ComponentData, Config, Data } from '@puckeditor/core'
import { isBlockHidden, walkShownBlocks } from '../visibility/core.js'
import { fieldBlock, formBlock, submitBlock } from './markers.js'
import { isEmptySlot, partFor, scanForm, shownFields } from './scan.js'
import type { PublicForm } from './types.js'

/**
 * The part of resolving that needs no Payload: which forms a page shows, and
 * handing each form block what it renders once the forms are loaded. The
 * published page (resolveForms, on the server) and the editor's Preview (in
 * the browser) both use it, so they show a form the same way.
 */

type Rec = Record<string, unknown>
const record = (value: unknown): value is Rec => !!value && typeof value === 'object' && !Array.isArray(value)
const marked = (config: Pick<Config, 'components'>, type: unknown, marker: symbol) =>
  typeof type === 'string' && !!config.components[type] && marker in config.components[type]

/** The ids of the forms a page's shown Form blocks use, each once, in page order. */
export function formIdsIn(data: Partial<Data>, config: Pick<Config, 'components'>): string[] {
  const ids: string[] = []
  walkShownBlocks(data, config, (block) => {
    const id = block.props.formId
    if (!marked(config, block.type, formBlock) || (typeof id !== 'string' && typeof id !== 'number') || id === '') return
    if (!ids.includes(String(id))) ids.push(String(id))
  })
  return ids
}

export interface ApplyFormsOptions {
  pageId: string
  action: string
  /** Unset: no proof of work, whatever the Form says. */
  challengeUrl?: string
  /** Editor Preview: the form shows but never sends. */
  preview?: boolean
}

/**
 * What the form blocks render from but never save. Saved page data is untrusted
 * (GHSA-p58h-gw58-8m93): anyone who may save a page can store these props
 * through the API, with HTML or a redirect of their choosing. So every one is
 * overwritten here, and cleared on blocks that get no form, including hidden ones.
 */
const FORM_PROPS = { form: null, rest: undefined, hasSubmit: undefined, pageId: undefined, action: undefined, challengeUrl: undefined, preview: undefined }
const FIELD_PROPS = { definition: null, formKey: undefined }
const SUBMIT_PROPS = { submitLabel: undefined }

/**
 * A render-only copy of the data with each form block's definition filled in.
 * Run it on every page with form blocks, also when no form loads: it is what
 * clears saved render props.
 */
export function applyForms<T extends Data>(data: T, config: Pick<Config, 'components'>, forms: Map<string, PublicForm | null>, options: ApplyFormsOptions): T {
  const part = partFor(config.components)
  type Scope = { form: PublicForm; formKey: string }
  const walk = (value: unknown, scope?: Scope): unknown => {
    if (Array.isArray(value)) return value.map((item) => walk(item, scope))
    if (!record(value)) return value
    if (typeof value.type === 'string' && record(value.props)) {
      const block = value as unknown as ComponentData
      // Hidden blocks render nothing and get no form, so nothing below them is filled in.
      const hidden = isBlockHidden(block)
      if (marked(config, block.type, formBlock)) {
        const form = hidden ? null : forms.get(String(block.props.formId ?? '')) ?? null
        if (!form) return { ...block, props: { ...(walk(block.props) as Rec), ...FORM_PROPS } }
        const inner: Scope = { form, formKey: String(block.props.id) }
        const props = walk(block.props, inner) as Rec
        // An empty slot shows the whole form; otherwise only the Field blocks placed count.
        const empty = isEmptySlot(block.props.content)
        const shown = shownFields(form.fields, block.props.content, part)
        return { ...block, props: { ...props, form: { ...form, fields: shown }, rest: empty ? shown : [],
          hasSubmit: !empty && !!scanForm(block.props.content, part).firstSubmit, pageId: options.pageId, action: options.action,
          challengeUrl: block.props.proofOfWork === false ? undefined : options.challengeUrl, preview: options.preview } }
      }
      const shownScope = hidden ? undefined : scope
      if (marked(config, block.type, fieldBlock)) {
        if (!shownScope) return { ...block, props: { ...block.props, ...FIELD_PROPS } }
        const name = String(block.props.name ?? '')
        const definition = shownScope.form.fields.find((f) => f.name === name)
        return { ...block, props: { ...block.props, definition: definition ?? null, formKey: shownScope.formKey } }
      }
      if (marked(config, block.type, submitBlock)) {
        return { ...block, props: { ...block.props, ...(shownScope ? { submitLabel: shownScope.form.submitLabel } : SUBMIT_PROPS) } }
      }
      return { ...block, props: walk(block.props, shownScope) }
    }
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, walk(v, scope)]))
  }
  return walk(data) as T
}
