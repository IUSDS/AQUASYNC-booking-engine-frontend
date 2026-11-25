/**
 * The sample workspace's DNS — the stand-in for a real lookup when a custom
 * domain or a sending domain is checked.
 *
 * charters.kokomoyachts.example has its CNAME in place, so a check finds it.
 * book.kokomoyachts.example points at an old web host. Anything else has no
 * record yet.
 *
 * @param {string} host
 * @returns {{ type: 'CNAME' | 'A', value: string } | null}
 */
export function lookupHost(host) {
  const h = host.toLowerCase()
  if (h === 'charters.kokomoyachts.example') return { type: 'CNAME', value: 'kokomoyachts.aquasync.app' }
  if (h === 'book.kokomoyachts.example') return { type: 'A', value: '203.0.113.9' }
  return null
}

/** Subdomains other companies already use on the platform. */
export const TAKEN_SUBDOMAINS = ['sunsetcharters', 'gulfsail', 'keysyachts']
