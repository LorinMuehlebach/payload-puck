import type { Config, Data } from '@puckeditor/core'
import type { Payload } from 'payload'
import { warnOnce } from '../config/merge.js'
import { toPublicForm } from './definition.js'
import { MAX_FORMS } from './limits.js'
import { DEFAULT_ACTION } from './markers.js'
import { applyForms, formIdsIn } from './apply.js'
import { readFormBuilderConfig } from './plugin.js'
import type { PublicForm } from './types.js'

export interface ResolveFormsOptions {
  payload: Payload
  /** The same composed config passed to PageRenderer. */
  config: Config
  /** The page's id: the submit handler finds the form on that page again. */
  pageId: string | number
  /** Where the browser posts. The host's route calls `handleFormSubmission` there. */
  action?: string
  /** Payload's API route, for the proof of work's challenge. Default `/api`. */
  apiPath?: string
  /** Public renders: the collections a cached page depends on. */
  onDependencies?: (slugs: string[]) => void
  now?: Date
}

/**
 * Loads the forms a page shows, as a visitor reads them, and hands each form
 * block what it renders. Return a render-only copy: save the original, never this.
 * Preview and the published page both use it, so they show the same form.
 */
export async function resolveForms<T extends Data>(data: T, options: ResolveFormsOptions): Promise<T> {
  const { payload, config, now = new Date() } = options
  const stored = readFormBuilderConfig(payload)
  const ids = formIdsIn(data, config)
  const forms = new Map<string, PublicForm | null>()
  if (ids.length > MAX_FORMS) warnOnce(`[payload-puck] form-builder: a page shows more than ${MAX_FORMS} forms; the rest show nothing.`)
  if (ids.length) options.onDependencies?.([stored.formsCollection])

  const context = { payload, user: null, now }
  await Promise.all(ids.slice(0, MAX_FORMS).map(async (id) => {
    // As a visitor, also in a preview: the page shows what visitors will get.
    const doc = await payload.findByID({ collection: stored.formsCollection as never, id, depth: 0, overrideAccess: false, user: null })
      .catch(() => null)
    forms.set(id, doc ? await toPublicForm(doc, stored, context) : null)
  }))

  // Also with no form to load: applyForms is what clears saved render props.
  return applyForms(data, config, forms, {
    pageId: String(options.pageId),
    action: options.action ?? DEFAULT_ACTION,
    challengeUrl: (options.apiPath ?? '/api').replace(/\/$/, '') + '/puck-form-builder/challenge',
  })
}
