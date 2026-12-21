import type { Config, Endpoint, Payload, PayloadRequest, Plugin } from 'payload'
import { toPublicForm, type CustomFormField, type FormBuilderStoredOptions } from './definition.js'
import { createChallenge } from './pow.js'

export interface FormBuilderPluginOptions {
  /**
   * How the site's own form builder blocks behave, by block slug. A block
   * listed here must exist in the form builder's `fields`. Without an entry, a
   * custom block makes its form show nothing on the page.
   */
  fields?: Record<string, CustomFormField>
  /** Turns stored rich text (message blocks, confirmation) into HTML on the server. The result is sanitized. */
  richTextToHTML?: FormBuilderStoredOptions['richTextToHTML']
  /** The address of a document a form redirects to. Without it, such a form shows its message. */
  href?: FormBuilderStoredOptions['href']
  /** Defaults match the form builder's and payload-puck's. */
  formsCollection?: string
  submissionsCollection?: string
  pagesCollection?: string
  /** The page field holding the Puck data. Default `puckData`. */
  puckField?: string
  /** Mount the editor's endpoint. Default `true`. */
  endpoint?: boolean
}

const CUSTOM_KEY = 'payloadPuckFormBuilder'
/** Set in `req.context` by the submit handler alone. REST and GraphQL callers cannot set it. */
export const SUBMISSION_CONTEXT = 'puckFormSubmission'

/** For the submissions collection's `create` rule: true only for submissions this integration has checked. */
export function isFormSubmission(req: Pick<PayloadRequest, 'context'>): boolean {
  return req.context?.[SUBMISSION_CONTEXT] === true
}

export function readFormBuilderConfig(payload: Payload): FormBuilderStoredOptions {
  const stored = (payload.config.custom as Record<string, unknown> | undefined)?.[CUSTOM_KEY] as FormBuilderStoredOptions | undefined
  if (!stored) throw new Error('[payload-puck] form-builder: add createFormBuilderPlugin() to your Payload config before calling resolveForms() or handleFormSubmission()')
  return stored
}

const NO_STORE = { 'Cache-Control': 'private, no-store' }

/** Match Payload's admin gate, like the Collection List endpoints. */
async function checkEditor(req: PayloadRequest) {
  if (!req.user) return Response.json({ error: 'Unauthorized' }, { status: 401, headers: NO_STORE })
  const admin = req.payload.collections[req.user.collection]?.config
  if (!admin || req.user.collection !== req.payload.config.admin.user ||
      (admin.access.admin && !await admin.access.admin({ req }))) {
    return Response.json({ error: 'Forbidden' }, { status: 403, headers: NO_STORE })
  }
}

/** The forms an editor can pick, read as a visitor: the canvas and Preview show what visitors will get. */
function formsEndpoint(): Endpoint {
  return {
    path: '/puck-form-builder/forms',
    method: 'get',
    handler: async (req) => {
      const denied = await checkEditor(req)
      if (denied) return denied
      const options = readFormBuilderConfig(req.payload)
      const { docs } = await req.payload.find({
        collection: options.formsCollection as never, overrideAccess: false, user: null, depth: 0, limit: 200, sort: 'title',
      })
      const context = { payload: req.payload, user: null, now: new Date() }
      const forms = (await Promise.all(docs.map((doc) => toPublicForm(doc, options, context)))).filter(Boolean)
      return Response.json({ forms }, { headers: NO_STORE })
    },
  }
}

/** Public: a signed challenge for a form's proof of work. Nothing is stored until a proof comes back. */
function challengeEndpoint(): Endpoint {
  return {
    path: '/puck-form-builder/challenge',
    method: 'get',
    handler: async (req) => Response.json(createChallenge(req.payload.secret), { headers: NO_STORE }),
  }
}

/**
 * Lets Puck pages show forms from `@payloadcms/plugin-form-builder`. Add it
 * after `formBuilderPlugin()`. Configuration problems throw here, at startup.
 */
export function createFormBuilderPlugin(input: FormBuilderPluginOptions = {}): Plugin {
  return (config: Config): Config => {
    const stored: FormBuilderStoredOptions = {
      formsCollection: input.formsCollection ?? 'forms',
      submissionsCollection: input.submissionsCollection ?? 'form-submissions',
      pagesCollection: input.pagesCollection ?? 'pages',
      puckField: input.puckField ?? 'puckData',
      fields: input.fields ?? {},
      richTextToHTML: input.richTextToHTML,
      href: input.href,
    }
    const forms = config.collections?.find((c) => c.slug === stored.formsCollection)
    if (!forms || !config.collections?.some((c) => c.slug === stored.submissionsCollection)) {
      throw new Error(`[payload-puck] form-builder: no "${stored.formsCollection}" and "${stored.submissionsCollection}" collections. Add formBuilderPlugin() from @payloadcms/plugin-form-builder before createFormBuilderPlugin().`)
    }
    const blocksField = forms.fields.find((f) => 'name' in f && f.name === 'fields' && f.type === 'blocks')
    const slugs = new Set(blocksField && blocksField.type === 'blocks' ? blocksField.blocks.map((b) => b.slug) : [])
    for (const [slug, field] of Object.entries(stored.fields)) {
      if (!slugs.has(slug)) throw new Error(`[payload-puck] form-builder: fields.${slug} has no matching block in the form builder's fields. Add it there with \`fields: { ${slug}: { slug: '${slug}', fields: [...] } }\`.`)
      if (typeof field?.options !== 'function') throw new Error(`[payload-puck] form-builder: fields.${slug} needs an \`options\` function.`)
    }
    return {
      ...config,
      custom: { ...config.custom, [CUSTOM_KEY]: stored },
      endpoints: input.endpoint === false ? config.endpoints : [...(config.endpoints ?? []), formsEndpoint(), challengeEndpoint()],
    }
  }
}
