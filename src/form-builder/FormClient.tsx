'use client'

import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { sanitizeRichTextHtml } from '../sanitize/html.js'
import { isSafeUrl } from '../sanitize/values.js'
import { solveChallenge } from './solve.js'
import type { FormConfirmation } from './types.js'

interface FormClientProps {
  pageId: string
  formKey: string
  action: string
  confirmation: FormConfirmation
  children: ReactNode
  /** Editor canvas and Preview: never sends. */
  inert?: boolean
  /** Set when the form's proof of work is on. */
  challengeUrl?: string
}

const TRAP = 'website'

/** Reads the inputs by name: rendered slots stay server components. */
function collect(form: HTMLFormElement) {
  const values: Record<string, string | boolean> = {}
  for (const element of Array.from(form.elements)) {
    if (!(element instanceof HTMLInputElement || element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement)) continue
    if (!element.name || element.name === TRAP) continue
    if (element instanceof HTMLInputElement && element.type === 'checkbox') values[element.name] = element.checked
    else if (element instanceof HTMLInputElement && element.type === 'radio') { if (element.checked) values[element.name] = element.value }
    else values[element.name] = element.value
  }
  return values
}

export function FormClient({ pageId, formKey, action, confirmation, children, inert, challengeUrl }: FormClientProps) {
  const [state, setState] = useState<{ status: 'idle' | 'sending' | 'done'; error?: string }>({ status: 'idle' })
  const ref = useRef<HTMLFormElement>(null)
  // Started when someone first clicks into the form, so it's usually done by the time they send.
  const work = useRef<Promise<string> | null>(null)
  const prove = () => {
    if (!challengeUrl || inert) return null
    work.current ??= solveChallenge(challengeUrl).catch((error) => { work.current = null; throw error })
    return work.current
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (inert) { setState({ status: 'idle', error: 'Forms send on the published page only.' }); return }
    const form = event.currentTarget
    setState({ status: 'sending' })
    try {
      const proof = await prove()
      const response = await fetch(action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ page: pageId, form: formKey, values: collect(form), proof,
          [TRAP]: (form.elements.namedItem(TRAP) as HTMLInputElement | null)?.value ?? '' }),
      })
      const result = await response.json().catch(() => ({})) as { ok?: boolean; error?: string; field?: string; proof?: string }
      // Used up or expired: the next try works for a new one.
      if (result.proof === 'renew') { work.current = null; void prove()?.catch(() => {}) }
      if (!response.ok || !result.ok) {
        setState({ status: 'idle', error: result.error || 'The form could not be sent. Please try again later.' })
        if (result.field) form.querySelector<HTMLElement>(`[name="${CSS.escape(result.field)}"]`)?.focus()
        return
      }
      // Checked again here: the confirmation is a render prop, and saved page data is untrusted.
      if (confirmation.type === 'redirect' && isSafeUrl(confirmation.url)) { window.location.assign(confirmation.url); return }
      setState({ status: 'done' })
    } catch {
      setState({ status: 'idle', error: 'The form could not be sent. Check your connection and try again.' })
    }
  }

  if (state.status === 'done') {
    return <div role="status" className="prose max-w-none" dangerouslySetInnerHTML={{ __html: sanitizeRichTextHtml(confirmation.type === 'message' ? confirmation.html : '') || '<p>Thank you.</p>' }} />
  }
  return <form ref={ref} onSubmit={onSubmit} onFocus={() => void prove()?.catch(() => {})} aria-busy={state.status === 'sending'}>
    {state.error && <p role="alert" className="rounded-md border border-destructive px-3 py-2 text-sm text-destructive">{state.error}</p>}
    <fieldset disabled={state.status === 'sending'} style={{ display: 'contents' }}>{children}</fieldset>
    {/* People never see or fill this in. */}
    <input type="text" name={TRAP} tabIndex={-1} autoComplete="off" aria-hidden="true"
      style={{ position: 'absolute', left: '-10000px', width: 1, height: 1, overflow: 'hidden' }} />
  </form>
}
