'use client'

import { createContext, useContext, useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { createUsePuck, type ComponentConfig, type Data, type SlotComponent } from '@puckeditor/core'
import type { PuckIntegration } from '../config/merge.js'
import { configureEditor, preparePreview, type EditorSetup, type PreviewConfig } from '../editor/integration.js'
import { applyForms, formIdsIn } from './apply.js'
import { isEmptySlot, scanForm, type FormPart } from './scan.js'
import { FieldBlock, FORM_COMPONENTS, FormBlock, FormFrame, SubmitBlock, SubmitButton,
  type FieldBlockProps, type FormBlockProps, type SubmitBlockProps } from './blocks.js'
import { FormClient } from './FormClient.js'
import { FieldInput, RestFields } from './inputs.js'
import { DEFAULT_ACTION, fieldBlock, formBlock, submitBlock } from './markers.js'
import type { PublicForm } from './types.js'

export interface FormBuilderEditorOptions {
  /** Payload's API route. Default `/api`. */
  apiPath?: string
  /** Payload's admin route, for the link to a form's fields and emails. Default `/admin`. */
  adminPath?: string
  formsCollection?: string
}

const usePuck = createUsePuck()
const CurrentForm = createContext<{ form: PublicForm; formKey: string } | undefined>(undefined)

type Block = { type: string; props: Record<string, unknown> }
const newId = (type: string) => `${type}-${crypto.randomUUID()}`
/** Grid's defaults, read from the editor's config while it renders; without a Grid, fields stay one per row. */
let gridDefaults: Record<string, unknown> | undefined

/** One Field block per field, in the form's order. Neighbours at half width or less share a two-column Grid. */
function fieldBlocks(fields: PublicForm['fields']): Block[] {
  const blocks: Block[] = []
  const field = (name: string): Block => ({ type: 'FormBuilderField', props: { id: newId('FormBuilderField'), name } })
  for (let i = 0; i < fields.length; i++) {
    const [a, b] = [fields[i], fields[i + 1]]
    if (gridDefaults && b && (a.width ?? 100) <= 50 && (b.width ?? 100) <= 50) {
      blocks.push({ type: 'Grid', props: { ...gridDefaults, id: newId('Grid'), numColumns: 2, gap: 16, content: [field(a.name), field(b.name)] } })
      i++
    } else blocks.push(field(a.name))
  }
  return blocks
}

/** A copy of the page data with one block's props changed, wherever it sits. */
function updateBlock(value: unknown, id: string, change: (props: Record<string, unknown>) => Record<string, unknown>): unknown {
  if (Array.isArray(value)) return value.map((v) => updateBlock(v, id, change))
  if (!value || typeof value !== 'object') return value
  const item = value as Partial<Block>
  if (typeof item.type === 'string' && item.props && item.props.id === id) return { ...item, props: change(item.props) }
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, updateBlock(v, id, change)]))
}
const part = (type: string): FormPart => type === 'FormBuilderForm' ? 'form' : type === 'FormBuilderField' ? 'field' : type === 'FormBuilderSubmit' ? 'submit' : undefined

const selectStyle: CSSProperties = { width: '100%', padding: '6px 8px', borderRadius: 4, border: '1px solid var(--puck-color-grey-09, #ccc)', fontSize: 14 }
const noteStyle: CSSProperties = { padding: '8px 12px', border: '1px dashed #b45309', borderRadius: 6, background: '#fffbeb', color: '#78350f', fontSize: 13, lineHeight: 1.4 }
const infoStyle: CSSProperties = { ...noteStyle, borderColor: '#94a3b8', background: '#f8fafc', color: '#334155' }

function Note({ children, info }: { children: ReactNode; info?: boolean }) {
  return <div style={info ? infoStyle : noteStyle}>{children}</div>
}

/** Editor side. Pair it with `formBuilderPuck()` on the render side and `createFormBuilderPlugin()` in Payload. */
export function formBuilderPuckEditor(input: FormBuilderEditorOptions = {}): PuckIntegration {
  const url = (input.apiPath ?? '/api').replace(/\/$/, '') + '/puck-form-builder/forms'
  const adminPath = (input.adminPath ?? '/admin').replace(/\/$/, '')
  const formsCollection = input.formsCollection ?? 'forms'
  let request: Promise<PublicForm[]> | undefined
  const load = () => request ??= fetch(url, { credentials: 'include' }).then(async (response) => {
    if (!response.ok) throw new Error('Could not load the forms.')
    return (await response.json() as { forms: PublicForm[] }).forms
  }).catch((error) => { request = undefined; throw error })

  function useForms() {
    const [forms, setForms] = useState<PublicForm[] | null>()
    useEffect(() => {
      let active = true
      load().then((value) => { if (active) setForms(value) }, () => { if (active) setForms(null) })
      return () => { active = false }
    }, [])
    return forms
  }

  const editLink = (id: string) => <a href={`${adminPath}/collections/${formsCollection}/${encodeURIComponent(id)}`}
    target="_blank" rel="noreferrer">Edit fields and emails</a>

  function FormSelect({ value, onChange, readOnly }: { value: string; onChange(value: string): void; readOnly?: boolean }) {
    const forms = useForms()
    if (forms === undefined) return <span>Loading forms…</span>
    if (forms === null) return <span>Could not load the forms.</span>
    return <label style={{ display: 'grid', gap: 8, fontSize: 14, fontWeight: 600 }}>
      Form
      <select aria-label="Form" style={selectStyle} disabled={readOnly} value={value || ''} onChange={(e) => onChange(e.target.value)}>
        <option value="">Choose a form</option>
        {forms.map((form) => <option key={form.id} value={form.id}>{form.title || form.id}</option>)}
      </select>
      {value && <span style={{ fontWeight: 400 }}>{editLink(value)}</span>}
    </label>
  }

  /** Puck already tracks the parent chain, as for Collection List sources. */
  function useParentFormId() {
    return usePuck((state) => {
      const selected = state.selectedItem
      if (!selected) return ''
      let parent = state.getParentById(selected.props.id)
      while (parent) {
        const component = state.config.components[parent.type]
        if (component && formBlock in component) return String(parent.props.formId ?? '')
        parent = state.getParentById(parent.props.id)
      }
      return ''
    })
  }

  function FieldSelect({ value, onChange, readOnly }: { value: string; onChange(value: string): void; readOnly?: boolean }) {
    const formId = useParentFormId()
    const forms = useForms()
    const form = forms?.find((f) => f.id === formId)
    if (!formId) return <span>Place this block inside a Form that has a form chosen.</span>
    if (forms === undefined) return <span>Loading fields…</span>
    if (!form) return <span>The form could not be loaded.</span>
    return <label style={{ display: 'grid', gap: 8, fontSize: 14, fontWeight: 600 }}>
      Field
      <select aria-label="Field" style={selectStyle} disabled={readOnly} value={value || ''} onChange={(e) => onChange(e.target.value)}>
        <option value="">Choose a field</option>
        {form.fields.map((f) => <option key={f.name} value={f.name}>{f.type === 'message' ? 'Message' : f.label} · {f.type}</option>)}
        {value && !form.fields.some((f) => f.name === value) && <option value={value}>{value} (no longer in the form)</option>}
      </select>
    </label>
  }

  function FormCanvas({ id, formId, content: Content }: { id: string; formId: string; content: SlotComponent }) {
    const forms = useForms()
    const data = usePuck((state) => state.getItemById(id)?.props.content)
    gridDefaults = usePuck((state) => state.config.components.Grid?.defaultProps as Record<string, unknown> | undefined)
    if (!formId) return <Note info>Form: choose a form in the sidebar. Its fields then appear here as blocks.</Note>
    if (forms === undefined) return <Note info>Loading the form…</Note>
    const form = forms?.find((f) => f.id === String(formId))
    if (!form) return <Note>This form doesn't exist or visitors can't read it. Visitors see nothing here.</Note>
    const empty = isEmptySlot(data)
    const placed = scanForm(data, part)
    const missing = empty ? [] : form.fields.filter((f) => !placed.names.has(f.name))
    const shown = empty ? form.fields : form.fields.filter((f) => placed.names.has(f.name))
    const unsupported = shown.filter((f) => !f.supported)
    const name = (f: PublicForm['fields'][number]) => f.type === 'message' ? 'a message' : f.label
    return <CurrentForm.Provider value={{ form, formKey: id }}>
      <div style={{ display: 'grid', gap: 8 }}>
        {unsupported.length > 0 && <Note>
          Visitors see nothing here: this integration can't show {unsupported.map((f) => `"${f.label}" (${f.type})`).join(', ')} yet. {editLink(form.id)}
        </Note>}
        {empty && <Note info>{form.title}: all fields, in the form's order. To arrange them, use "Lay out as blocks" in the sidebar.</Note>}
        {missing.length > 0 && <Note info={!missing.some((f) => f.required)}>
          Not on the page, so visitors can't fill them in: {missing.map(name).join(', ')}.
          {missing.some((f) => f.required) && ' Some are required in the form.'} Add them in the sidebar.
        </Note>}
        <FormFrame>
          <FormClient inert pageId="" formKey={id} action={DEFAULT_ACTION} confirmation={form.confirmation}>
            <Content className="pf-slot" minEmptyHeight={48} />
            {empty && <RestFields fields={form.fields} formKey={id} />}
            {(empty || !placed.firstSubmit) && <SubmitButton label={form.submitLabel} />}
          </FormClient>
        </FormFrame>
      </div>
    </CurrentForm.Provider>
  }

  /** Sidebar of a selected Form: what is on the page, and buttons to add the rest as blocks. */
  function FieldsPanel() {
    const forms = useForms()
    const item = usePuck((state) => state.selectedItem)
    const dispatch = usePuck((state) => state.dispatch)
    const form = forms?.find((f) => f.id === String(item?.props.formId ?? ''))
    if (!item || !form) return <></>
    const content = item.props.content
    const empty = isEmptySlot(content)
    const placed = scanForm(content, part)
    const missing = empty ? form.fields : form.fields.filter((f) => !placed.names.has(f.name))
    const id = String(item.props.id)
    /** Adds Field blocks before the first Submit, or at the end; an empty Form also gets a Submit. */
    const add = (fields: PublicForm['fields']) => dispatch({
      type: 'setData',
      data: (previous) => updateBlock(previous, id, (props) => {
        const list = Array.isArray(props.content) ? [...props.content as Block[]] : []
        const at = list.findIndex((b) => b.type === 'FormBuilderSubmit')
        const blocks = fieldBlocks(fields)
        if (empty) blocks.push({ type: 'FormBuilderSubmit', props: { id: newId('FormBuilderSubmit'), label: '' } })
        list.splice(at < 0 ? list.length : at, 0, ...blocks)
        return { ...props, content: list }
      }) as Partial<Data>,
    })
    const label = (f: PublicForm['fields'][number]) => f.type === 'message' ? 'Message' : f.label
    return <div style={{ display: 'grid', gap: 8, fontSize: 14 }}>
      <strong>Fields</strong>
      {empty
        ? <span>All fields show in the form's order. Lay them out as blocks to arrange, style or remove them one by one.</span>
        : missing.length
          ? <span>Not on the page: {missing.map((f) => label(f) + (f.required ? ' (required)' : '')).join(', ')}.</span>
          : <span>All fields of the form are on the page.</span>}
      {missing.length > 0 && <button type="button" onClick={() => add(missing)}
        style={{ padding: '8px 12px', borderRadius: 6, border: '1px solid #d4d4d8', background: '#fff', cursor: 'pointer', fontSize: 14 }}>
        {empty ? 'Lay out as blocks' : `Add ${missing.length === 1 ? 'it' : `all ${missing.length}`}`}
      </button>}
      {!empty && missing.length > 1 && missing.map((f) => <button key={f.name} type="button" onClick={() => add([f])}
        style={{ padding: '4px 8px', borderRadius: 6, border: '1px solid #e4e4e7', background: '#fafafa', cursor: 'pointer', fontSize: 13, textAlign: 'left' }}>
        + {label(f)}
      </button>)}
    </div>
  }

  function FieldCanvas({ name }: { name: string }) {
    const current = useContext(CurrentForm)
    if (!current) return <Note>Place this field inside a Form.</Note>
    if (!name) return <Note info>Form field: choose a field in the sidebar.</Note>
    const field = current.form.fields.find((f) => f.name === name)
    if (!field) return <Note>The form has no field "{name}" any more. Visitors see nothing here.</Note>
    return <FieldInput field={field} formKey={current.formKey} />
  }

  function SubmitCanvas({ label }: { label: string }) {
    const current = useContext(CurrentForm)
    if (!current) return <Note>Place this button inside a Form.</Note>
    return <SubmitButton label={label?.trim() || current.form.submitLabel} />
  }

  const form: ComponentConfig<FormBlockProps> = {
    ...FormBlock,
    fields: {
      formId: { type: 'custom', label: 'Form', render: FormSelect },
      _fields: { type: 'custom', render: FieldsPanel },
      proofOfWork: { type: 'radio', label: 'Spam check (proof of work)', options: [{ label: 'On', value: true }, { label: 'Off', value: false }] },
      content: { type: 'slot', disallow: ['FormBuilderForm'] },
    },
    // Choosing a form fills an empty Form with its fields as blocks, ready to arrange.
    resolveData: async (data, { changed, trigger }) => {
      if (trigger !== 'replace' || !changed.formId || !data.props.formId || !isEmptySlot(data.props.content)) return data
      const form = (await load().catch(() => [])).find((f) => f.id === String(data.props.formId))
      if (!form) return data
      const submit: Block = { type: 'FormBuilderSubmit', props: { id: newId('FormBuilderSubmit'), label: '' } }
      return { ...data, props: { ...data.props, content: [...fieldBlocks(form.fields), submit] as never } }
    },
    render: (props) => {
      if (!props.puck.isEditing) return <FormBlock.render {...props} />
      return <FormCanvas id={String(props.id)} formId={props.formId} content={props.content} />
    },
  }
  const field: ComponentConfig<FieldBlockProps> = {
    ...FieldBlock,
    fields: { name: { type: 'custom', label: 'Field', render: FieldSelect } },
    render: (props) => props.puck.isEditing ? <FieldCanvas name={props.name} /> : <FieldBlock.render {...props} />,
  }
  const submit: ComponentConfig<SubmitBlockProps> = {
    ...SubmitBlock,
    fields: {
      label: { type: 'text', label: "Label (empty: the form's own)" },
    },
    render: (props) => props.puck.isEditing ? <SubmitCanvas label={props.label} /> : <SubmitBlock.render {...props} />,
  }
  // Keep the markers: resolveForms and the submit handler look for them.
  Object.assign(form, { [formBlock]: true }); Object.assign(field, { [fieldBlock]: true }); Object.assign(submit, { [submitBlock]: true })
  /**
   * Preview renders the editor's data without resolveForms. This gives it the
   * forms, read as a visitor like the canvas, through the same fill step as the
   * published page. The hook holds one loader, so an earlier integration's
   * (Collection List's) runs first and this one works on its result.
   */
  const withFormPreview = (config: PreviewConfig): PreviewConfig => {
    if (config.components.FormBuilderForm !== form) return config
    const before = config[preparePreview]
    return {
      ...config,
      [preparePreview]: {
        renderConfig: before?.renderConfig,
        loading: before?.loading ?? 'Loading the preview…',
        failure: before?.failure ?? 'The preview could not be loaded.',
        async load(data, composed, locale, signal) {
          const base = before ? await before.load(data, composed, locale, signal) : data
          // Also with no form to load: applyForms is what clears saved render props.
          const forms = formIdsIn(base, composed).length
            ? new Map((await load()).map((f) => [f.id, f] as const))
            : new Map<string, PublicForm>()
          return applyForms(base, composed, forms, { pageId: '', action: DEFAULT_ACTION, preview: true })
        },
      },
    }
  }
  const integration: PuckIntegration & EditorSetup = {
    name: 'form-builder',
    components: { FormBuilderForm: form, FormBuilderField: field, FormBuilderSubmit: submit },
    categories: { forms: { title: 'Forms', components: [...FORM_COMPONENTS] } },
    [configureEditor]: withFormPreview,
  }
  return integration
}
