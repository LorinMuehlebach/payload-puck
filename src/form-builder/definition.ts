/** Server-side: turns a form builder record into what a page may see, and checks submitted values against it. */
import type { Payload, TypedUser } from 'payload'
import { warnOnce } from '../config/merge.js'
import { sanitizeRichTextHtml } from '../sanitize/html.js'
import { isSafeUrl } from '../sanitize/values.js'
import { MAX_FORM_FIELDS, MAX_OPTIONS, MAX_VALUE_LENGTH } from './limits.js'
import type { FormOption, PublicForm, PublicFormField } from './types.js'

export interface FormBuilderContext {
  payload: Payload
  /** `null` for a visitor. Custom options are read with this user's access. */
  user: TypedUser | null
  now: Date
}

export interface CustomFormField {
  /**
   * The choices a visitor gets, read on the server for each render and again
   * on submit: a value that is not among them is refused. Read with
   * `overrideAccess: false` and `user`, so a draft or restricted record is
   * never offered. At most `MAX_OPTIONS` are used.
   */
  options: (context: FormBuilderContext) => FormOption[] | Promise<FormOption[]>
}

export interface FormBuilderStoredOptions {
  formsCollection: string
  submissionsCollection: string
  pagesCollection: string
  puckField: string
  fields: Record<string, CustomFormField>
  richTextToHTML?: (context: { value: unknown; payload: Payload }) => string | Promise<string>
  href?: (reference: { relationTo: string; value: unknown }, payload: Payload) => string | Promise<string>
}

/** Built-in form builder blocks this integration renders and checks. Country, state, upload and payment come later. */
export const BUILT_IN = new Set(['text', 'textarea', 'email', 'number', 'checkbox', 'select', 'radio', 'date', 'message'])

type Rec = Record<string, unknown>
const record = (value: unknown): value is Rec => !!value && typeof value === 'object' && !Array.isArray(value)
const text = (value: unknown) => (typeof value === 'string' ? value : '')

async function html(value: unknown, options: FormBuilderStoredOptions, payload: Payload) {
  if (value == null || !options.richTextToHTML) return ''
  return sanitizeRichTextHtml(await options.richTextToHTML({ value, payload }))
}

function cleanOptions(list: unknown, where: string): FormOption[] {
  if (!Array.isArray(list)) return []
  if (list.length > MAX_OPTIONS) warnOnce(`[payload-puck] form-builder: ${where} offers more than ${MAX_OPTIONS} options; the rest are left out.`)
  return list.slice(0, MAX_OPTIONS).filter(record).map((o) => ({ label: text(o.label) || text(o.value), value: text(o.value) }))
    .filter((o) => o.value)
}

async function toField(block: Rec, options: FormBuilderStoredOptions, context: FormBuilderContext): Promise<PublicFormField | null> {
  const type = text(block.blockType)
  const name = text(block.name)
  if (type === 'message') {
    return { name: name || `message-${String(block.id ?? '')}`, type, label: '', required: false,
      html: await html(block.message, options, context.payload), supported: true }
  }
  if (!name) return null
  const custom = Object.hasOwn(options.fields, type) ? options.fields[type] : undefined
  const field: PublicFormField = {
    name, type,
    label: text(block.label) || name,
    required: block.required === true,
    supported: BUILT_IN.has(type) || !!custom,
  }
  if (typeof block.placeholder === 'string' && block.placeholder) field.placeholder = block.placeholder
  if (typeof block.width === 'number' && block.width > 0 && block.width <= 100) field.width = block.width
  if (typeof block.defaultValue === 'string' || typeof block.defaultValue === 'boolean') field.defaultValue = block.defaultValue
  if (type === 'select' || type === 'radio') field.options = cleanOptions(block.options, `the field "${name}"`)
  if (custom) field.options = cleanOptions(await custom.options(context), `the custom field "${type}"`)
  return field
}

async function confirmation(doc: Rec, options: FormBuilderStoredOptions, payload: Payload): Promise<PublicForm['confirmation']> {
  if (doc.confirmationType === 'redirect' && record(doc.redirect)) {
    const { type, url, reference } = doc.redirect
    let target = ''
    if (type === 'reference' && record(reference)) {
      if (options.href) target = await options.href({ relationTo: text(reference.relationTo), value: reference.value }, payload)
      else warnOnce('[payload-puck] form-builder: a form redirects to a document, but `href` is not set. It shows its message instead.')
    } else target = text(url)
    if (target && isSafeUrl(target)) return { type: 'redirect', url: target }
  }
  return { type: 'message', html: await html(doc.confirmationMessage, options, payload) }
}

/** What a page may know about a form. Reads nothing but the render fields: `emails` never leaves the server. */
export async function toPublicForm(doc: unknown, options: FormBuilderStoredOptions, context: FormBuilderContext): Promise<PublicForm | null> {
  if (!record(doc) || (typeof doc.id !== 'string' && typeof doc.id !== 'number')) return null
  const blocks = Array.isArray(doc.fields) ? doc.fields.filter(record) : []
  if (blocks.length > MAX_FORM_FIELDS) warnOnce(`[payload-puck] form-builder: the form "${text(doc.title)}" has more than ${MAX_FORM_FIELDS} fields; the rest are left out.`)
  const fields: PublicFormField[] = []
  const seen = new Set<string>()
  for (const block of blocks.slice(0, MAX_FORM_FIELDS)) {
    const field = await toField(block, options, context)
    // A name twice would let one value answer two fields.
    if (field && !seen.has(field.name)) { seen.add(field.name); fields.push(field) }
  }
  return {
    id: String(doc.id),
    title: text(doc.title),
    submitLabel: text(doc.submitButtonLabel) || 'Submit',
    fields,
    confirmation: await confirmation(doc, options, context.payload),
  }
}

export const isComplete = (form: PublicForm) => form.fields.every((f) => f.supported)

/** One answer as a person reads it: the option's label instead of its value, Yes/No for a checkbox. */
export interface Answer { field: string; label: string; value: string; display: string }

export type CheckResult =
  | { ok: true; submissionData: { field: string; value: string }[]; answers: Answer[] }
  | { ok: false; error: string; field?: string }

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const DATE = /^\d{4}-\d{2}-\d{2}$/

/**
 * Checks values against the form, as the browser's checks are only a hint.
 * Values for names the form does not have are dropped.
 */
export function checkValues(form: PublicForm, values: unknown): CheckResult {
  if (!isComplete(form)) return { ok: false, error: 'This form cannot be sent yet.' }
  const given = record(values) ? values : {}
  const submissionData: { field: string; value: string }[] = []
  const answers: Answer[] = []
  for (const field of form.fields) {
    if (field.type === 'message') continue
    const raw = Object.hasOwn(given, field.name) ? given[field.name] : undefined
    const fail = (error: string) => ({ ok: false as const, error, field: field.name })
    if (field.type === 'checkbox') {
      const checked = raw === true || raw === 'true' || raw === 'on'
      if (field.required && !checked) return fail(`Please confirm "${field.label}".`)
      submissionData.push({ field: field.name, value: checked ? 'true' : 'false' })
      answers.push({ field: field.name, label: field.label, value: checked ? 'true' : 'false', display: checked ? 'Yes' : 'No' })
      continue
    }
    const value = typeof raw === 'string' ? raw.trim() : typeof raw === 'number' && Number.isFinite(raw) ? String(raw) : ''
    if (!value) {
      if (field.required) return fail(`Please fill in "${field.label}".`)
      continue
    }
    if (value.length > MAX_VALUE_LENGTH) return fail(`"${field.label}" is too long.`)
    if (field.type === 'email' && !EMAIL.test(value)) return fail(`"${field.label}" is not a valid email address.`)
    if (field.type === 'number' && !Number.isFinite(Number(value))) return fail(`"${field.label}" must be a number.`)
    if (field.type === 'date' && (!DATE.test(value) || Number.isNaN(Date.parse(value)))) return fail(`"${field.label}" must be a date.`)
    if (field.options && !field.options.some((o) => o.value === value)) return fail(`Please choose one of the options for "${field.label}".`)
    submissionData.push({ field: field.name, value })
    answers.push({ field: field.name, label: field.label, value, display: field.options?.find((o) => o.value === value)?.label ?? value })
  }
  if (!submissionData.length) return { ok: false, error: 'Please fill in the form.' }
  return { ok: true, submissionData, answers }
}
