// A host may already own the same component names. Only our blocks are resolved.
export const formBlock = Symbol('form-builder.form')
export const fieldBlock = Symbol('form-builder.field')
export const submitBlock = Symbol('form-builder.submit')

/** Where the browser sends a form unless `resolveForms` is told otherwise. */
export const DEFAULT_ACTION = '/form-builder/submit'
