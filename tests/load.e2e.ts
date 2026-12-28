import { expect, test } from '@playwright/test'
import { newOrg, type Workspace } from '../src/model'
import { initialize } from '../src/simulation'
test('large workspace import renders active data and finds messages across companies', async ({ page }) => {
  const owner = { name: 'Test owner' }
  const orgs = Array.from({ length: 10 }, (_, i) => {
    const o = newOrg('Business ' + i)
    o.employees = Array.from({ length: 10 }, (_, j) => ({
      id: 'staff-' + i + '-' + j,
      name: 'Agent ' + i + ' ' + j,
      role: 'Research Analyst',
      status: 'Working' as const,
    }))
    initialize(o, owner)
    o.conversations = Array.from({ length: 100 }, (_, j) => ({
      id: 'chat-' + i + '-' + j,
      members: [o.employees[j % 10].id],
      messages: Array.from({ length: 50 }, (_, k) => ({
        id: [i, j, k].join('-'),
        sender: k % 2 === 0 ? 'owner' : o.employees[j % 10].id,
        at: Date.now() - (50 - k) * 60000,
        text:
          'Research findings ' +
          [i, j, k].join('-') +
          ' · Review the pilot requirements with the regional sales team and prepare qualification criteria.',
      })),
    }))
    o.chatId = o.conversations[0].id
    o.tasks = Array.from({ length: 50 }, (_, j) => ({
      id: 'task-' + i + '-' + j,
      employeeId: o.employees[j % 10].id,
      status: 'Working' as const,
      title: 'Draft report ' + j,
    }))
    return o
  })
  const w: Workspace = {
    orgs,
    owner,
    ready: true,
    active: orgs[0].id,
    tabs: orgs.map((o) => o.id),
    prefs: { stopSimulation: true },
    providers: [],
    environment: {},
  }
  const buffer = Buffer.from(JSON.stringify({ version: 1, workspace: w }))
  await page.goto('/')
  const choosing = page.waitForEvent('filechooser')
  await page.getByText('Open an existing workspace').click()
  const picker = await choosing
  const start = Date.now()
  await picker.setFiles({ name: 'large.runorgs', mimeType: 'application/json', buffer })
  await expect(page.getByRole('tab', { name: 'Business 0' })).toBeVisible({ timeout: 15000 })
  const ready = Date.now()
  await page.getByRole('button', { name: 'Computers', exact: true }).click()
  await expect(page.getByText('Agent 0 9').first()).toBeVisible()
  await page.keyboard.press('Control+k')
  await page.getByRole('dialog').getByRole('textbox').fill('findings 9-99-49')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('tab', { name: 'Business 9' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByText(/findings 9-99-49/)).toBeVisible()
  console.log(
    '50k messages · validated import and first render',
    ready - start,
    'ms · previews and search to last message',
    Date.now() - ready,
    'ms',
  )
})
