// Deliberately narrow grammar. Owner arithmetic never reaches a JavaScript evaluator.
export function calculate(text: string) {
  const m =
    /^(?:(?:please )?(?:what is|what's|calculate|compute|evaluate)\s+)?(-?\d{1,15}(?:\.\d{1,8})?)\s*(% of|[+*/×÷−x-])\s*(-?\d{1,15}(?:\.\d{1,8})?)[?.!]?$/i.exec(
      text.trim(),
    )
  if (!m) return
  const fraction = (v: string) => [BigInt(v.replace('.', '')), 10n ** BigInt(v.split('.')[1]?.length ?? 0)]
  const [a, b] = fraction(m[1]),
    [c, d] = fraction(m[3])
  const op = m[2].toLowerCase()
  const [n, q] =
    op === '+'
      ? [a * d + c * b, b * d]
      : ['-', '−'].includes(op)
        ? [a * d - c * b, b * d]
        : ['÷', '/'].includes(op)
          ? [a * d, b * c]
          : [a * c, b * d * (op === '% of' ? 100n : 1n)]
  if (!q) return 'Division by zero is undefined.'
  const abs = (v: bigint) => (v < 0n ? -v : v)
  const gcd = (x: bigint, y: bigint): bigint => (y ? gcd(y, x % y) : x)
  const divisor = gcd(abs(n), abs(q))
  const numerator = abs(n) / divisor,
    denominator = abs(q) / divisor
  const sign = n * q < 0n ? '-' : ''
  let remainder = numerator % denominator
  let decimals = ''
  while (remainder && decimals.length < 24) {
    remainder *= 10n
    decimals += String(remainder / denominator)
    remainder %= denominator
  }
  if (remainder) return sign + numerator + '/' + denominator
  return sign + String(numerator / denominator) + (decimals ? '.' + decimals : '')
}
