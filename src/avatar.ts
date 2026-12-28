// A small versioned choice, never user-supplied SVG or a URL.
export const avatarPattern = /^bot1:[0-5][0-4][0-7]$/

export function presetAvatar(index: number) {
  const n = index - 1
  return 'bot1:' + (n % 6) + ((n * 3 + Math.floor(n / 6)) % 5) + (n % 8)
}

export function avatarFor(value: string | undefined, seed: string) {
  if (value && avatarPattern.test(value)) return value
  const old = value?.match(/avatars\/(\d{1,2})\.webp$/)
  if (old && Number(old[1])) return presetAvatar(Number(old[1]))
  let hash = 5381
  for (const c of seed) hash = (Math.imul(hash, 33) ^ c.charCodeAt(0)) >>> 0
  return 'bot1:' + (hash % 6) + (Math.floor(hash / 6) % 5) + (Math.floor(hash / 30) % 8)
}
