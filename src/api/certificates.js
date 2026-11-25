import { clockNow, commit, getState } from './store'

/**
 * Certificate issuance for a custom domain: once the CNAME is verified the
 * platform requests a certificate, and the domain goes live a moment later.
 * Run by the console shell beside the other workers.
 *
 * @param {string} [now]
 */
export function issueCertificates(now = clockNow()) {
  const custom = getState().workspace.domains?.custom
  if (!custom || custom.status !== 'verifying' || !custom.checkedAt) return
  if (Date.parse(now) - Date.parse(custom.checkedAt) < 1500) return
  commit((s) => ({
    ...s,
    workspace: { ...s.workspace, domains: { ...s.workspace.domains, custom: { ...custom, status: 'active', issuedAt: now, lastError: null } } },
    settingsAudit: [...(s.settingsAudit ?? []), { id: `sa-${Date.parse(now)}`, at: now, actor: 'System', action: `Certificate issued for ${custom.host} · the booking site is live there` }],
  }))
}
