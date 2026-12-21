import type { ComponentData, Config, Data } from '@puckeditor/core'
import { APIError, ValidationError, type Payload } from 'payload'
import { walkShownBlocks } from '../visibility/core.js'
import { checkValues, isComplete, toPublicForm } from './definition.js'
import { MAX_BODY_BYTES } from './limits.js'
import { formBlock } from './markers.js'
import { partFor, shownFields } from './scan.js'
import { verifyProof } from './pow.js'
import { ANSWERS_CONTEXT } from './emails.js'
import { readFormBuilderConfig, SUBMISSION_CONTEXT } from './plugin.js'

export interface HandleFormSubmissionOptions {
  payload: Payload
  /** The same composed config passed to PageRenderer. */
  config: Config
  /**
   * Optional spam check, such as a captcha. Runs after the values are checked,
   * so a typing error does not use up a one-time proof. Return false to refuse.
   */
  verify?: (context: { request: Request; body: Record<string, unknown> }) => boolean | Promise<boolean>
}

/** The honeypot input. People never fill it in; bots that do are told it worked. */
export const TRAP_INPUT = 'website'

const NO_STORE = { 'Cache-Control': 'private, no-store' }
const reply = (status: number, body: Record<string, unknown>) => Response.json(body, { status, headers: NO_STORE })
const FAILED = 'The form could not be sent. Please try again later.'

/** Reads at most `MAX_BODY_BYTES`, whatever Content-Length claims. */
async function readCapped(request: Request): Promise<string | null> {
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY_BYTES || !request.body) return null
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > MAX_BODY_BYTES) { await reader.cancel(); return null }
    chunks.push(value)
  }
  return new TextDecoder().decode(Buffer.concat(chunks))
}

function parseProof(value: unknown): unknown {
  if (typeof value !== 'string' || value.length > 1024) return null
  try { return JSON.parse(value) } catch { return null }
}

/**
 * Stores a submission after checking it against the form as published. Call
 * it from a POST route of the host's own. Anyone can call that route with
 * anything, so nothing the browser says about the form is trusted: the form is
 * found again on the published page, read as a visitor, and only its fields
 * are taken.
 */
export async function handleFormSubmission(request: Request, options: HandleFormSubmissionOptions): Promise<Response> {
  const { payload, config } = options
  const stored = readFormBuilderConfig(payload)
  const raw = await readCapped(request)
  if (raw === null) return reply(413, { error: 'The form is too large.' })
  let body: Record<string, unknown>
  try { body = JSON.parse(raw) } catch { return reply(400, { error: FAILED }) }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return reply(400, { error: FAILED })
  if (typeof body[TRAP_INPUT] === 'string' && body[TRAP_INPUT]) return reply(200, { ok: true })
  const { page: pageId, form: blockId } = body
  if (typeof pageId !== 'string' || typeof blockId !== 'string' || !pageId || !blockId || pageId.length > 64 || blockId.length > 256) {
    return reply(400, { error: FAILED })
  }

  try {
    // Published only and as a visitor: a form in a draft or on a restricted page takes nothing.
    const page = await payload.findByID({ collection: stored.pagesCollection as never, id: pageId, depth: 0, draft: false, overrideAccess: false, user: null })
      .catch(() => null) as Record<string, unknown> | null
    let block: ComponentData | undefined
    walkShownBlocks(page?.[stored.puckField] as Data | undefined, config, (b) => {
      if (!block && b.props.id === blockId && b.type in config.components && formBlock in config.components[b.type]) block = b
    })
    const formId = block?.props.formId
    if (typeof formId !== 'string' && typeof formId !== 'number') return reply(404, { error: 'This form is not published.' })
    const doc = await payload.findByID({ collection: stored.formsCollection as never, id: formId, depth: 0, overrideAccess: false, user: null })
      .catch(() => null)
    const full = doc && await toPublicForm(doc, stored, { payload, user: null, now: new Date() })
    // Only the fields the published page shows: nothing a visitor could not have filled in.
    const form = full && { ...full, fields: shownFields(full.fields, block?.props.content, partFor(config.components)) }
    if (!form || !isComplete(form)) return reply(404, { error: 'This form is not published.' })

    const checked = checkValues(form, body.values)
    if (!checked.ok) return reply(400, { error: checked.error, field: checked.field })
    // Last, because a proof is good once only: a typing error must not use it up.
    if (block?.props.proofOfWork !== false && !verifyProof(payload.secret, parseProof(body.proof))) {
      return reply(400, { error: 'The spam check expired. Please send the form again.', proof: 'renew' })
    }
    if (options.verify && !await options.verify({ request, body })) {
      return reply(400, { error: 'The spam check failed. Please send the form again.' })
    }

    await payload.create({
      collection: stored.submissionsCollection as never,
      data: { form: form.id, submissionData: checked.submissionData } as never,
      overrideAccess: false,
      // The answers as people read them, for the form's email templates (see emails.ts).
      context: { [SUBMISSION_CONTEXT]: true, [ANSWERS_CONTEXT]: checked.answers },
    })
    return reply(200, { ok: true })
  } catch (error) {
    // Payload's own messages name internal field paths; the fields were checked above anyway.
    if (error instanceof ValidationError) return reply(400, { error: 'Please check your entries.' })
    // A site's hook may refuse on purpose ("This course is full"): it says so with `isPublic`.
    if (error instanceof APIError && error.isPublic) return reply(400, { error: error.message })
    payload.logger.error({ err: error, msg: '[payload-puck] form-builder: a submission could not be stored' })
    return reply(500, { error: FAILED })
  }
}
