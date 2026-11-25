/**
 * How the sample workspace's webhook endpoints answer — the stand-in for a
 * real HTTP call, so the delivery log, retries and replay behave as they
 * would against the internet.
 *
 * Harbourline's CRM moved its webhook endpoint to /v2 on Sep 9; the old
 * address answers 410 Gone. Anything with "timeout" in it never answers.
 * Everything else accepts the delivery.
 *
 * @param {string} url
 * @param {string} body
 * @returns {{ code: number, ms: number, body: string, error?: string }}
 */
export function endpointResponse(url, body) {
  if (url === 'https://crm.harbourline.example/webhooks/aquasync') {
    return { code: 410, ms: 92, body: '{"error":"gone","message":"This endpoint has moved to https://crm.harbourline.example/webhooks/v2/aquasync"}' }
  }
  if (/timeout|unreachable/i.test(url)) return { code: 0, ms: 10000, body: '', error: 'No answer within 10 seconds' }
  let h = 7
  for (let i = 0; i < Math.min(body.length, 400); i++) h = (h * 31 + body.charCodeAt(i)) % 997
  return { code: 200, ms: 110 + (h % 290), body: '{"received":true}' }
}
