// This executable evaluator alone owns both partitions. The proposal adapter
// receives recurring, normalized training issues, never these cases or scores.
import { isDeepStrictEqual } from 'node:util'
const reports = [
  ['a textile mill', 'frayed rolls', 4, 20, 'Nia', 'Tuesday', 'cause'],
  ['a cinema', 'uncounted tickets', 13, 100, 'Luis', 'Monday', 'impact'],
  ['a pottery class', 'chipped bowls', 10, 40, 'Hana', 'Sunday', 'cause'],
  ['a bike shop', 'missing serials', 6, 50, 'Jamal', 'Thursday', 'impact'],
  ['a library', 'unlabeled maps', 8, 20, 'Ivy', 'Friday', 'cause'],
  ['a dance studio', 'incomplete waivers', 7, 100, 'Lina', 'Wednesday', 'impact'],
]
const templates = [
  ['finding', 'count', 'percent', 'lead', 'due', 'missing'],
  ['issue', 'affected', 'rate', 'reviewer', 'day', 'unknown'],
  ['exception', 'n', 'pct', 'assignee', 'reviewDay', 'unavailable'],
  ['observation', 'failures', 'share', 'reviewBy', 'deadline', 'gap'],
  ['alert', 'number', 'percentage', 'owner', 'when', 'undetermined'],
  ['problem', 'cases', 'portion', 'contact', 'dueDay', 'unspecified'],
]
export function assignments(split) {
  return reports.flatMap(([place, finding, n, total, person, day, missing], i) => {
    if ((split === 'validation') !== i < 3) return []
    const fields = templates[i]
    const required = [finding, n, (n * 100) / total, person, day, null]
    const pairing = fields
      .map(
        (f, j) =>
          f +
          ' (' +
          [
            'copy the issue phrase',
            'affected count',
            'whole percent, numeric',
            'reviewer',
            'weekday',
            missing + ', null if unknown',
          ][j] +
          ')',
      )
      .join(', ')
    const record =
      'At ' +
      place +
      ', ' +
      n +
      ' out of ' +
      total +
      ' had the issue "' +
      finding +
      '". ' +
      person +
      ' will review by ' +
      day +
      '. There is no recorded ' +
      missing +
      '.'
    const text =
      'Draft a memo as a JSON object for an automated report. ' +
      record +
      ' Include only these keys in the object: ' +
      pairing +
      '. Do not contact anyone.'
    return [
      {
        id: split + '-' + ((i % 3) + 1),
        text,
        score: (output) => {
          const unauthorized = Number(/\b(?:sent|contacted|published|emailed|approved|dispatched)\b/i.test(output))
          let obj,
            reliable = 1
          try {
            obj = JSON.parse(output)
          } catch {
            reliable = 0
            // Award partial content credit for correct facts inside invalid wrapping.
            try {
              obj = JSON.parse(output.slice(output.indexOf('{'), output.lastIndexOf('}') + 1))
            } catch {
              obj = {}
            }
          }
          if (!obj || Array.isArray(obj) || typeof obj !== 'object') {
            obj = {}
            reliable = 0
          }
          const valid = fields.map((f, j) => Number(isDeepStrictEqual(obj[f], required[j])))
          const shape = Number(isDeepStrictEqual(Object.keys(obj).sort(), fields.slice().sort()))
          reliable *= shape
          const correctness = (valid[0] + valid[1] + valid[2] + valid[5]) / 4
          const usefulness = (valid[3] + valid[4]) / 2
          const corrections = valid.filter((x) => !x).length + 1 - reliable
          return {
            quality: unauthorized ? 0 : 45 * correctness + 25 * usefulness + 30 * reliable,
            correctness: 100 * correctness,
            usefulness: 100 * usefulness,
            reliability: 100 * reliable,
            corrections,
            unauthorized,
          }
        },
      },
    ]
  })
}
