/** Optional server-side integration for @payloadcms/plugin-form-builder. Blocks: /form-builder/config; editor: /form-builder/editor. */
export { createFormBuilderPlugin, isFormSubmission, type FormBuilderPluginOptions } from './plugin.js'
export { resolveForms, type ResolveFormsOptions } from './resolve.js'
export { handleFormSubmission, type HandleFormSubmissionOptions } from './submit.js'
export { formEmails, type FormEmailOptions } from './emails.js'
export type { CustomFormField, FormBuilderContext } from './definition.js'
export type { FormOption, PublicForm, PublicFormField } from './types.js'
export { MAX_BODY_BYTES, MAX_FORMS, MAX_FORM_FIELDS, MAX_OPTIONS, MAX_VALUE_LENGTH } from './limits.js'
