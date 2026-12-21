// Shared by the editor, the renderer and the submit handler.
/** Distinct forms one page loads. */
export const MAX_FORMS = 10
/** Fields of one form that are shown and accepted; the rest are left out with a warning. */
export const MAX_FORM_FIELDS = 50
/** Characters in one submitted value. */
export const MAX_VALUE_LENGTH = 10_000
/** Options one custom field offers. */
export const MAX_OPTIONS = 100
/** Bytes in one submission request, checked while reading. */
export const MAX_BODY_BYTES = 64 * 1024
