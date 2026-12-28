// The policy stores canonical hostnames only. Never interpret a malformed
// setting as the empty list, which would widen research access.
export function validDesktopDomains(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.every((host) => {
      if (typeof host !== 'string' || host.length > 253 || !host.includes('.')) return false
      if (!host.split('.').every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) return false
      if (/\.(localhost|localdomain|test|example|invalid|local|internal|onion|arpa|home)$/.test(host)) return false
      try {
        const url = new URL('https://' + host)
        return url.hostname === host && !/^\d+(\.\d+){3}$/.test(host)
      } catch {
        return false
      }
    })
  )
}
