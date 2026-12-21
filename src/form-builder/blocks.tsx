import type { ComponentConfig, Fields, Slot } from '@puckeditor/core'
import type { ReactNode } from 'react'
import type { PuckIntegration } from '../config/merge.js'
import { DEFAULT_BUTTON_VARIANTS, DEFAULT_FOCUS_RING } from '../theme/defaults.js'
import { FORM_CSS } from './styles.js'
import { FormClient } from './FormClient.js'
import { FieldInput, RestFields } from './inputs.js'
import { DEFAULT_ACTION, fieldBlock, formBlock, submitBlock } from './markers.js'
import type { PublicForm, PublicFormField } from './types.js'

/** Props `resolveForms` adds for rendering. They are never saved. */
export interface FormResolved { form?: PublicForm | null; rest?: PublicFormField[]; hasSubmit?: boolean; pageId?: string; action?: string; challengeUrl?: string; preview?: boolean }
export interface FormBlockProps extends FormResolved {
  formId: string; content: Slot
  /** On unless switched off: the browser proves some work before sending, see pow.ts. */
  proofOfWork: boolean
  /** The editor's Fields panel. Holds nothing. */
  _fields?: never
}
export interface FieldBlockProps { name: string; definition?: PublicFormField | null; formKey?: string }
export interface SubmitBlockProps { label: string; submitLabel?: string }

/** The Button block's default variant, so Submit looks like the site's buttons. */
export function SubmitButton({ label }: { label: string }) {
  return <div>
    <button type="submit" style={{ minHeight: 44, cursor: 'pointer' }}
      className={`inline-flex h-10 items-center justify-center rounded-md px-4 font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:opacity-50 ${DEFAULT_FOCUS_RING} ${DEFAULT_BUTTON_VARIANTS.default?.classes ?? ''}`}>
      {label}
    </button>
  </div>
}

/** The wrapper with the default look, shared by the page and the editor canvas. */
export function FormFrame({ children }: { children: ReactNode }) {
  return <div className="puck-form"><style>{FORM_CSS}</style>{children}</div>
}

export const FormBlock: ComponentConfig<FormBlockProps> & { [formBlock]: true } = {
  [formBlock]: true,
  label: 'Form',
  // Server side: only what rendering needs. The editor adds its own fields.
  fields: { formId: { type: 'text' }, content: { type: 'slot' } } as Fields<FormBlockProps>,
  defaultProps: { formId: '', content: [], proofOfWork: true },
  render: ({ id, form, rest, hasSubmit, pageId, action, challengeUrl, preview, proofOfWork: _pow, _fields, content: Content }) => {
    // Unknown, unreadable, or with a field this integration cannot check: nothing rather than half a form.
    if (!form || !form.fields.every((f) => f.supported)) return <></>
    return <FormFrame>
      <FormClient pageId={pageId ?? ''} formKey={String(id)} action={action ?? DEFAULT_ACTION} confirmation={form.confirmation} challengeUrl={challengeUrl} inert={preview}>
        <Content className="pf-slot" />
        <RestFields fields={rest ?? []} formKey={String(id)} />
        {!hasSubmit && <SubmitButton label={form.submitLabel} />}
      </FormClient>
    </FormFrame>
  },
}

export const FieldBlock: ComponentConfig<FieldBlockProps> & { [fieldBlock]: true } = {
  [fieldBlock]: true,
  label: 'Form field',
  fields: { name: { type: 'text' } },
  defaultProps: { name: '' },
  // Outside a form, or a field the form no longer has: nothing.
  render: ({ definition, formKey }) => definition && formKey ? <FieldInput field={definition} formKey={formKey} /> : <></>,
}

export const SubmitBlock: ComponentConfig<SubmitBlockProps> & { [submitBlock]: true } = {
  [submitBlock]: true,
  label: 'Submit button',
  fields: { label: { type: 'text' } } as Fields<SubmitBlockProps>,
  defaultProps: { label: '' },
  render: ({ label, submitLabel }) => submitLabel === undefined ? <></> : <SubmitButton label={label?.trim() || submitLabel} />,
}

export const FORM_COMPONENTS = ['FormBuilderForm', 'FormBuilderField', 'FormBuilderSubmit'] as const

/** Render side. Pair it with `resolveForms` in the page route. */
export function formBuilderPuck(): PuckIntegration {
  return {
    name: 'form-builder',
    components: { FormBuilderForm: FormBlock, FormBuilderField: FieldBlock, FormBuilderSubmit: SubmitBlock },
    categories: { forms: { title: 'Forms', components: [...FORM_COMPONENTS] } },
  }
}
