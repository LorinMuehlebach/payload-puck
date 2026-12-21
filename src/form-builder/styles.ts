/**
 * The forms' default look: neutral inputs, a focus ring, spacing. The same for
 * every form, rendered next to each one so the editor's iframe gets it too.
 * Sites restyle with their own CSS on these classes.
 */
export const FORM_CSS = `
.puck-form{display:grid;gap:20px;color:#18181b}
.puck-form .pf-slot,.puck-form>form{display:grid;gap:20px}
.puck-form .pf-rest{display:flex;flex-wrap:wrap;gap:20px}
.puck-form .pf-field{display:grid;gap:6px;font-size:14px;line-height:1.4}
.puck-form .pf-label,.puck-form .pf-legend{font-weight:500;color:#3f3f46}
.puck-form .pf-req{color:#b91c1c}
.puck-form .pf-legend{margin-bottom:8px;padding:0}
.puck-form fieldset.pf-field{border:0;margin:0;padding:0;min-width:0}
.puck-form .pf-control{box-sizing:border-box;width:100%;font:inherit;font-size:15px;line-height:1.4;color:#18181b;background:#fff;border:1px solid #d4d4d8;border-radius:8px;padding:10px 12px;transition:border-color .15s,box-shadow .15s;box-shadow:0 1px 2px rgb(0 0 0 / .04)}
.puck-form .pf-control:hover{border-color:#a1a1aa}
.puck-form .pf-control:focus{outline:0;border-color:#18181b;box-shadow:0 0 0 3px rgb(24 24 27 / .15)}
.puck-form .pf-control::placeholder{color:#a1a1aa;opacity:1}
.puck-form textarea.pf-control{min-height:7.5rem;resize:vertical}
.puck-form .pf-choice{display:flex;align-items:flex-start;gap:10px;font-size:14px;color:#3f3f46;cursor:pointer}
.puck-form .pf-choice input{accent-color:#18181b;width:16px;height:16px;margin:2px 0 0;flex:none}
.puck-form .pf-message{font-size:14px;color:#52525b}
.puck-form .pf-message p{margin:0}
`
