import { describe, it, expect } from 'vitest'
import { newOrg, type Employee, type FileItem, type Item } from '../model'
import {
  canAttach,
  canRead,
  invalidateRequests,
  requestRevision,
  requestUse,
  resourceDecision,
  revokeAllResources,
} from './decisions'
import { parseCsv } from './documentIO'
import { exportWorkbook, readUpload } from './files'
import { validateMetadata } from './vaultModel'
import { validEndpoint } from './catalog'

const employee: Employee = { id: 'analyst', name: 'Mira', role: 'Analyst', department: 'Research', status: 'Idle' }
const doc: Item = {
  id: 'guide',
  name: 'Guide',
  at: 123,
  text: 'First version',
  data: { scope: 'Selected departments', departments: ['Research'] },
}

describe('safe organizational resources', () => {
  it('round trips a real workbook with multiple sheets and keeps formulas inert', async () => {
    const sheets = {
      Prospects: [
        ['Company', 'Employees'],
        ['A & B', '100'],
      ],
      Notes: [['=1+1', 'Notes\ncontinued']],
    }
    const bytes = await exportWorkbook(sheets)
    const result = await readUpload(new File([bytes], 'Pilot.xlsx'))
    expect(result.sheets).toEqual(sheets)
  })
  it('validates spreadsheet input and limits', async () => {
    expect(parseCsv('A,B\r\n"one, two","line 1\nline ""2"""\r\n')).toEqual([
      ['A', 'B'],
      ['one, two', 'line 1\nline "2"'],
    ])
    expect(() => parseCsv('A,"B')).toThrow(/unfinished/)
    await expect(readUpload(new File(['invalid'], 'bad.xlsx'))).rejects.toThrow()
    await expect(readUpload(new File([new Uint8Array(6 * 1024 ** 2)], 'large.dat'))).rejects.toThrow(/5 MB/)
  })
  it('blocks attachments in a trashed folder until restored', () => {
    const org = newOrg()
    const parent: FileItem = { id: 'folder', type: 'folder', name: 'Folder', trashed: true }
    const file: FileItem = { id: 'sheet', name: 'Pilot.xlsx', parentId: parent.id }
    org.files.push(parent, file)
    expect(canAttach(file, org)).toBe(false)
    parent.trashed = false
    expect(canAttach(file, org)).toBe(true)
  })
  it('keeps knowledge private by default and enforces department access', () => {
    expect(canRead({ ...doc, data: undefined }, employee)).toBe(false)
    expect(canRead(doc, employee)).toBe(true)
    expect(canRead(doc, { ...employee, department: 'Sales' })).toBe(false)
    expect(canRead(doc, { ...employee, archived: true })).toBe(false)
  })
  it('does not apply a pending or stale proposal and keeps version history', () => {
    const org = newOrg()
    org.knowledge.push(structuredClone(doc))
    org.employees.push(employee)
    requestRevision(org, doc, employee.id, 'Revision')
    expect(org.knowledge[0].text).toBe(doc.text)
    expect(resourceDecision(org, org.approvals[0], true)).toBe(true)
    expect(org.knowledge[0].text).toBe('Revision')
    expect(org.knowledge[0].versions?.[0].text).toBe(doc.text)
    expect(resourceDecision(org, org.approvals[0], true)).toBe(false)
    invalidateRequests(org, doc.id)
    expect(org.approvals[0].status).toBe('Expired')
  })
  it('revokes integration and credential grants and blocks stale approvals', () => {
    const org = newOrg()
    org.employees.push(employee)
    const vault = { id: 'api', name: 'Test service', type: 'API credentials', data: { employees: [employee.id] } }
    org.integrations.push({
      id: 'service',
      name: 'Test service',
      data: { employees: [employee.id], status: 'Demo' },
    })
    org.vault.push(vault)
    requestUse(org, vault, employee.id)
    revokeAllResources(org)
    expect(org.vault[0].data?.employees).toEqual([])
    expect(org.integrations[0].data?.status).toBe('Disconnected')
    expect(resourceDecision(org, org.approvals[0], true)).toBe(false)
    expect(org.approvals[0].status).toBe('Expired')
  })
  it('rejects raw payment and key material in metadata', () => {
    expect(validateMetadata('Payment methods', 'Card', { last4: '1234' }, '')).toBe('')
    expect(validateMetadata('Payment methods', '4242 4242 4242 4242', { last4: '1234' }, '')).toBeTruthy()
    expect(validateMetadata('Payment methods', 'Card', { last4: '12345' }, '')).toBeTruthy()
    expect(validateMetadata('Logins', 'Login', { username: 'test-value' }, 'test-value')).toBeTruthy()
    expect(validateMetadata('API credentials', 'sk-sample00000000000', {}, '')).toBeTruthy()
  })
  it('rejects credentials in custom endpoints and non-local HTTP', () => {
    expect(validEndpoint('https://example.test/mcp')).toBe(true)
    expect(validEndpoint('http://localhost:1234')).toBe(true)
    expect(validEndpoint('https://x:y@example.test')).toBe(false)
    expect(validEndpoint('https://example.test/query?q=token')).toBe(false)
    expect(validEndpoint('http://example.test')).toBe(false)
  })
})
