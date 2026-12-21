/**
 * The form blocks render from props that resolving fills in (the form, each
 * field's definition, where the form sends). Anyone who may save a page can
 * store those props too, through the API (GHSA-p58h-gw58-8m93). Whatever was
 * saved must never reach the page: resolving overwrites or clears it, and the
 * HTML is cleaned again where it is rendered.
 */

import type { Data } from '@puckeditor/core'
import type { Payload } from 'payload'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { baseConfig, extendConfig } from '../../src/config/index.js'
import { formBuilderPuck } from '../../src/form-builder/config.js'
import { applyForms } from '../../src/form-builder/apply.js'
import { resolveForms } from '../../src/form-builder/resolve.js'
import type { PublicForm, PublicFormField } from '../../src/form-builder/types.js'
import { PageRenderer } from '../../src/render/index.js'

const config = extendConfig({ base: baseConfig, integrations: [formBuilderPuck()] })

const SCRIPT = '<img src=x onerror=alert(1)><script>alert(2)</script>'
const storedField: PublicFormField = { name: 'm', type: 'message', label: '', required: false, supported: true, html: SCRIPT }

const page = (...content: unknown[]) => ({ root: { props: {} }, content }) as unknown as Data

/** Resolving needs only the plugin's stored options when no form is loaded. */
const payload = {
  config: { custom: { payloadPuckFormBuilder: { formsCollection: 'forms', submissionsCollection: 'form-submissions', pagesCollection: 'pages', puckField: 'puckData', fields: {} } } },
} as unknown as Payload

const render = async (data: Data) => {
  const resolved = await resolveForms(data, { payload, config, pageId: '1' })
  return renderToStaticMarkup(createElement(PageRenderer, { data: resolved, config }))
}

const expectNoScript = (html: string) => {
  expect(html).not.toContain('onerror')
  expect(html).not.toContain('<script')
}

describe('render props saved with the page', () => {
  it('a Field block outside any Form renders nothing from its saved definition', async () => {
    const html = await render(page({ type: 'FormBuilderField', props: { id: 'f1', name: 'm', formKey: 'k', definition: storedField } }))
    expectNoScript(html)
    expect(html).not.toContain('pf-message')
  })

  it('a Form without a form renders nothing from its saved form, fields or action', async () => {
    const form: PublicForm = { id: 'x', title: 'x', submitLabel: 'Send', fields: [], confirmation: { type: 'redirect', url: 'javascript:alert(3)' } }
    const html = await render(page({ type: 'FormBuilderForm', props: {
      id: 'form1', formId: '', content: [], form, rest: [storedField], action: 'https://attacker.example/collect', pageId: '1',
    } }))
    expectNoScript(html)
    expect(html).not.toContain('attacker.example')
    expect(html).not.toContain('<form')
  })

  it('a saved definition is replaced inside a loaded form, and a Field outside it is cleared', () => {
    const real: PublicForm = { id: 'f', title: 'Contact', submitLabel: 'Send', confirmation: { type: 'message', html: '<p>Thanks</p>' },
      fields: [{ name: 'email', type: 'email', label: 'Email', required: true, supported: true }] }
    const data = page(
      { type: 'FormBuilderForm', props: { id: 'form1', formId: 'f', proofOfWork: false, content: [
        { type: 'FormBuilderField', props: { id: 'a', name: 'email', definition: storedField } },
      ] } },
      { type: 'FormBuilderField', props: { id: 'b', name: 'email', formKey: 'form1', definition: storedField } },
    )
    const resolved = applyForms(data, config, new Map([['f', real]]), { pageId: '1', action: '/submit' })
    const [form, stray] = resolved.content as unknown as Array<{ props: Record<string, any> }>
    expect(form.props.content[0].props.definition).toEqual(real.fields[0])
    expect(stray.props.definition).toBeNull()
    expect(stray.props.formKey).toBeUndefined()
  })

  it('a message is cleaned where it renders, whatever reached the props', async () => {
    const real: PublicForm = { id: 'f', title: 'Contact', submitLabel: 'Send', confirmation: { type: 'message', html: '' }, fields: [storedField] }
    const data = applyForms(page({ type: 'FormBuilderForm', props: { id: 'form1', formId: 'f', proofOfWork: false, content: [] } }),
      config, new Map([['f', real]]), { pageId: '1', action: '/submit' })
    const html = renderToStaticMarkup(createElement(PageRenderer, { data, config }))
    expect(html).toContain('pf-message')
    expectNoScript(html)
  })
})
