/** What a page receives about a form. Never the form record itself: its `emails` stay on the server. */
export interface FormOption { label: string; value: string }

export interface PublicFormField {
  name: string
  /** The form builder's block type: `text`, `email`, ... or the site's own. */
  type: string
  label: string
  required: boolean
  placeholder?: string
  /** Percent of the row, as the form builder stores it. */
  width?: number
  defaultValue?: string | boolean
  options?: FormOption[]
  /** `message` blocks: sanitized HTML. */
  html?: string
  /** False for a type this integration cannot render or check yet. */
  supported: boolean
}

export type FormConfirmation = { type: 'message'; html: string } | { type: 'redirect'; url: string }

export interface PublicForm {
  id: string
  title: string
  submitLabel: string
  fields: PublicFormField[]
  confirmation: FormConfirmation
}
