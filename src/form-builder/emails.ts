import type { PayloadRequest } from 'payload'
import { getEmailDocumentParts } from '../email/email-document.js'
import { sanitizeRichTextHtml } from '../sanitize/html.js'
import { escapeHtmlText } from '../sanitize/values.js'
import type { Answer } from './definition.js'
import { readFormBuilderConfig } from './plugin.js'

/** Set by the submit handler next to the submission context: the answers as people read them. */
export const ANSWERS_CONTEXT = 'puckFormAnswers'

interface FormattedEmail { to: string; subject: string; html: string; from?: string; cc?: string; bcc?: string; replyTo?: string }
interface Params { req: PayloadRequest; data?: Record<string, unknown>; doc?: Record<string, unknown> }

export interface FormEmailOptions {
  /** Behind the message. Default `#f4f4f5`. */
  backgroundColor?: string
  /** Under the message, e.g. the site's name. Plain text. */
  footer?: string
}

const PLACEHOLDER = /\{\{\s*([^{}]+?)\s*\}\}/g

function answersOf(params: Params): Answer[] {
  const given = params.req.context?.[ANSWERS_CONTEXT]
  if (Array.isArray(given)) return given as Answer[]
  // Created elsewhere, e.g. in the admin: the stored values are all there is.
  const stored = Array.isArray(params.data?.submissionData) ? params.data.submissionData as { field: string; value: string }[] : []
  return stored.map(({ field, value }) => ({ field, label: field, value: String(value), display: String(value) }))
}

const table = (answers: Answer[]) => '<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;margin:8px 0">' +
  answers.map(({ label, display }) => `<tr><td style="padding:8px 12px 8px 0;border-bottom:1px solid #e4e4e7;color:#71717a;vertical-align:top;width:35%">${escapeHtmlText(label)}</td>` +
    `<td style="padding:8px 0;border-bottom:1px solid #e4e4e7;color:#18181b">${escapeHtmlText(display).replace(/\n/g, '<br>')}</td></tr>`).join('') + '</table>'

/** `{{name}}` → the answer, `{{*:table}}` → all answers as a table, `{{*}}` → all as lines. Unknown names become empty. */
function fill(text: string, answers: Answer[], html: boolean): string {
  return text.replace(PLACEHOLDER, (_, name: string) => {
    if (name === '*:table') return html ? table(answers) : answers.map((a) => `${a.label}: ${a.display}`).join('\n')
    if (name === '*') return answers.map((a) => html ? `${escapeHtmlText(a.label)}: ${escapeHtmlText(a.display)}` : `${a.label}: ${a.display}`).join(html ? '<br>' : '\n')
    const answer = answers.find((a) => a.field === name)
    return !answer ? '' : html ? escapeHtmlText(answer.display).replace(/\n/g, '<br>') : answer.display
  })
}

/**
 * For the form builder's `beforeEmail`: each email of the form is a template.
 * Its subject and message take `{{field}}` placeholders, filled with what a
 * person reads (the course's title, not its id; Yes or No for a checkbox),
 * and the message is set in a plain HTML email layout. Addresses stay as the
 * form builder filled them.
 */
export function formEmails(options: FormEmailOptions = {}) {
  return async (emails: FormattedEmail[], params: Params): Promise<FormattedEmail[]> => {
    const { payload } = params.req
    const stored = readFormBuilderConfig(payload)
    const formId = params.data?.form ?? params.doc?.form
    const form = formId == null ? null : await payload.findByID({ collection: stored.formsCollection as never, id: formId as never, depth: 0, req: params.req })
      .catch(() => null) as { title?: string; emails?: { subject?: string; message?: unknown }[] } | null
    const templates = Array.isArray(form?.emails) ? form.emails : []
    // The form builder keeps the order of the form's emails; without a template, its own email stays.
    if (templates.length !== emails.length) return emails
    const answers = answersOf(params)
    const { before, after } = getEmailDocumentParts({ backgroundColor: options.backgroundColor ?? '#f4f4f5', maxWidth: 600 })
    return Promise.all(emails.map(async (email, i) => {
      const template = templates[i]
      const message = template?.message != null && stored.richTextToHTML
        ? sanitizeRichTextHtml(await stored.richTextToHTML({ value: template.message, payload }))
        : ''
      const subject = fill(template?.subject ?? email.subject ?? '', answers, false).replace(/[\r\n]+/g, ' ')
      const body = fill(message, answers, true)
      const footer = options.footer ? `<p style="margin:24px 0 0;color:#a1a1aa;font-size:12px">${escapeHtmlText(options.footer)}</p>` : ''
      const html = before +
        `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;background:#ffffff;border-radius:12px"><tr><td style="padding:32px;font-size:15px;line-height:1.6;color:#18181b">` +
        body + footer + `</td></tr></table>` + after
      return { ...email, subject, html }
    }))
  }
}
