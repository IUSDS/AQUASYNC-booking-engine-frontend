/** @param {string} t */
const esc = (t) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c)

/**
 * A signed document as a file of its own — the letterhead, the text as
 * signed, and the signature — for the guest to keep.
 *
 * @param {{
 *   letterhead: { legalName: string, address: string, phone: string, email: string, footer: string },
 *   title: string,
 *   version: string,
 *   sections: { heading: string, body: string }[],
 *   signer: string,
 *   signedAt: string,
 *   signature: string | null,
 *   reference: string,
 * }} copy
 */
export function signedCopyFile(copy) {
  const body = copy.sections.map((s) => `<h2>${esc(s.heading)}</h2>${s.body.split('\n').map((p) => `<p>${esc(p)}</p>`).join('')}`).join('')
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(copy.title)} · ${esc(copy.reference)}</title>
<style>body{font:15px/1.6 Georgia,serif;color:#14202f;max-width:720px;margin:40px auto;padding:0 20px}header{border-bottom:1px solid #14202f;padding-bottom:12px;margin-bottom:24px}h1{font-size:24px;margin:0 0 4px}h2{font-size:16px;margin:24px 0 6px}small{color:#55657a}.signed{margin-top:32px;border:1px solid #14202f;padding:16px}img{max-width:320px;display:block;margin-top:8px}footer{margin-top:32px;font-size:12px;color:#55657a}</style></head>
<body><header><strong>${esc(copy.letterhead.legalName)}</strong><br><small>${esc(copy.letterhead.address)} · ${esc(copy.letterhead.phone)} · ${esc(copy.letterhead.email)}</small></header>
<h1>${esc(copy.title)}</h1><small>Version ${esc(copy.version)} · ${esc(copy.reference)}</small>${body}
<div class="signed"><strong>Signed by ${esc(copy.signer)}</strong><br><small>${esc(copy.signedAt)} · in My Trips</small>${copy.signature ? `<img src="${copy.signature}" alt="Signature of ${esc(copy.signer)}">` : ''}</div>
<footer>${esc(copy.letterhead.footer)}</footer></body></html>`
  return new Blob([html], { type: 'text/html' })
}
