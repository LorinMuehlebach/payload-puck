import type { CSSProperties } from 'react'
import { sanitizeRichTextHtml } from '../sanitize/html.js'
import type { PublicFormField } from './types.js'

/** No hooks: renders on the server and in the editor alike. The look comes from styles.ts. */

export const inputId = (formKey: string, name: string) => `${formKey}-${name}`.replace(/[^\w-]/g, '_')

function Required({ field }: { field: PublicFormField }) {
  return field.required ? <span className="pf-req" aria-hidden="true"> *</span> : null
}

export function FieldInput({ field, formKey }: { field: PublicFormField; formKey: string }) {
  const id = inputId(formKey, field.name)
  const placeholder = field.placeholder || undefined
  const common = { id, name: field.name, required: field.required, placeholder, className: 'pf-control' }
  const value = typeof field.defaultValue === 'string' ? field.defaultValue : undefined
  const label = <span className="pf-label">{field.label}<Required field={field} /></span>
  // Only the editor gets here: visitors get no form with such a field.
  if (!field.supported) return <div style={{ padding: '8px 12px', border: '1px dashed #a1a1aa', borderRadius: 6, fontSize: 14, opacity: 0.7 }}>
    {field.label}: "{field.type}" fields can't be shown yet.
  </div>
  switch (field.type) {
    case 'message':
      // Cleaned again here: the definition is a render prop, and saved page data is untrusted.
      return <div className="pf-message" dangerouslySetInnerHTML={{ __html: sanitizeRichTextHtml(field.html ?? '') }} />
    case 'textarea':
      return <label className="pf-field" htmlFor={id}>{label}<textarea {...common} rows={5} defaultValue={value} /></label>
    case 'checkbox':
      return <label className="pf-field pf-choice" htmlFor={id}>
        <input id={id} name={field.name} type="checkbox" value="true" required={field.required} defaultChecked={field.defaultValue === true} />
        <span>{field.label}<Required field={field} /></span>
      </label>
    case 'radio':
      return <fieldset className="pf-field">
        <legend className="pf-legend">{field.label}<Required field={field} /></legend>
        <div style={{ display: 'grid', gap: 6 }}>
          {field.options?.map((option, i) => (
            <label key={option.value} className="pf-choice">
              <input type="radio" name={field.name} value={option.value} required={field.required}
                id={i === 0 ? id : undefined} defaultChecked={value === option.value} />
              {option.label}
            </label>
          ))}
        </div>
      </fieldset>
    case 'text': case 'email': case 'number': case 'date':
      return <label className="pf-field" htmlFor={id}>{label}<input {...common} type={field.type} defaultValue={value} /></label>
    default:
      // select, and the site's own fields with options
      return <label className="pf-field" htmlFor={id}>
        {label}
        <select id={id} name={field.name} required={field.required} defaultValue={value ?? ''} className="pf-control">
          <option value="" disabled={field.required}>{placeholder || 'Please choose'}</option>
          {field.options?.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </label>
  }
}

/** Fields the editor did not place, in the form's order and widths. */
export function RestFields({ fields, formKey }: { fields: PublicFormField[]; formKey: string }) {
  if (!fields.length) return null
  return <div className="pf-rest">
    {fields.map((field) => {
      const style: CSSProperties = { flex: `1 1 calc(${field.width ?? 100}% - 20px)`, minWidth: 'min(100%, 12rem)' }
      return <div key={field.name} style={style}><FieldInput field={field} formKey={formKey} /></div>
    })}
  </div>
}
