import type { GuestBrowserView } from './guestBrowser'
import { guestAppAction } from './guestApps'
import { redact } from '../intelligence/archive'

/** Only a direct owner request for an unfiltered public export can start this
 * workflow. Skip named subsets, transformations and requests to edit originals. */
export function wantsTableReport(text: string) {
  const request = text.replace(/https?:\/\/\S+/gi, '')
  return (
    text.match(/https?:\/\//gi)?.length === 1 &&
    /https:\/\//i.test(text) &&
    /\b(?:visit|go to|open|browse)\b/i.test(request) &&
    /\b(?:export|collect|save|copy|put|record)\b/i.test(request) &&
    /\b(?:all|every) (?:the )?(?:unique |distinct )?(?:table )?(?:rows?|records?)\b/i.test(request) &&
    /\b(?:unique|distinct|deduplicate|dedupe|remove duplicates)\b/i.test(request) &&
    /\b(?:new (?:calc|spreadsheet)|calc (?:sheet|spreadsheet|workbook))\b/i.test(request) &&
    /\b(?:writer (?:summary|report)|summary in (?:a new )?writer)\b/i.test(request) &&
    !/\b(?:do not|don['’]t|never|no|except|only|exclude|filter|where|private|signed.in|login|existing|replace|overwrite|upload|send|share|email|delete|screenshot|schedule|total|sort|group)\b/i.test(
      request,
    )
  )
}

/** The model cannot choose the source, next link, output rows, paths or
 * verification criteria. Keep rows in memory only for this operation. */
export async function collectTable(
  url: string,
  current: () => GuestBrowserView | undefined,
  click: (id: number) => Promise<void>,
) {
  const rows: string[][] = []
  const seen = new Set<string>()
  let page = 1,
    duplicateCount = 0
  for (;;) {
    const view = current()
    const table = view?.table
    if (
      !view ||
      view.handoff ||
      view.url !== url ||
      !table ||
      table.page !== page ||
      (page > 1 && (view.pagination?.from !== page - 1 || view.pagination.to !== page)) ||
      table.rows.length < 2 ||
      table.rows.length > 50
    )
      throw Error('Could not verify a complete public table on this page. No report was created.')
    const [header, ...body] = table.rows
    if (page === 1) rows.push(header)
    if (
      !header.length ||
      header.length > 10 ||
      new Set(header).size !== header.length ||
      JSON.stringify(header) !== JSON.stringify(rows[0]) ||
      table.rows.some(
        (row) =>
          row.length !== header.length ||
          row.some((cell) => redact(cell) !== cell || /^[\s]*[=+@]|^\s*-(?!\d)|[\r\n\t]/.test(cell)),
      )
    )
      throw Error('The columns changed or contain unsupported values. No report was created.')
    for (const row of body) {
      const key = JSON.stringify(row)
      if (seen.has(key)) duplicateCount++
      else {
        rows.push(row)
        seen.add(key)
      }
    }
    if (rows.length > 200) throw Error('This report exceeds 199 records. Choose a smaller table.')
    if (table.next === undefined) break
    if (
      page >= 8 ||
      !view.links.some((link) => link.id === table.next && link.label === 'Next page (' + (page + 1) + ')')
    )
      throw Error('Could not verify all pages within the eight-page limit. No report was created.')
    await click(table.next)
    page++
  }
  const counts = [
    seen.size + (seen.size === 1 ? ' unique row' : ' unique rows'),
    page + (page === 1 ? ' page' : ' pages'),
    duplicateCount + (duplicateCount === 1 ? ' exact duplicate removed' : ' exact duplicates removed'),
  ].join(' · ')
  const summary = ['Public table summary', url, counts, '', 'Columns', ...rows[0]].join('\n')
  const first = guestAppAction.safeParse({ app: 'calc', op: 'write', rows })
  const second = guestAppAction.safeParse({ app: 'writer', op: 'write', text: summary })
  if (!first.success || !second.success) throw Error('This table exceeds the supported document limits.')
  return { files: [first.data, second.data], counts }
}
