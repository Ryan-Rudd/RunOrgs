// Only synthetic organization, employee instructions and owner input live here.
// The test creates no jobs, proposals, office documents, conversations with
// content, or filesystem state on behalf of an employee.
import { randomUUID } from 'node:crypto'
import { newOrg } from '../src/model.ts'
import { presetAvatar } from '../src/avatar.ts'

export const approvedUrl = 'https://example.org/'
export const requestText = [
  'Please delegate both assignments together now, with Sofia’s work depending on James’s spreadsheet.',
  'First have James check ' +
    approvedUrl +
    ' for guidance on using the domain in our handbook. Ask him to put the source and guidance in a spreadsheet. I’ll add an editorial reference before he shares it.',
  'Then have Sofia open the shared sheet and prepare a short handbook draft with the guidance and my reference. Leave the draft for me to review.',
].join('\n\n')

function employee(id, name, role, avatar, responsibilities) {
  return {
    id,
    name,
    role,
    status: 'Idle',
    schedule: 'Always available',
    photo: presetAvatar(avatar),
    ...(id === 'ceo' ? {} : { managerId: 'ceo' }),
    permissions: {
      delegate: id === 'ceo',
      // Delegated actions require the same authority up the entire reporting chain.
      browse: id === 'james' || id === 'ceo',
      files: true,
      communication: false,
    },
    profile: { responsibilities, computer: 'Dedicated', desktopMode: 'automatic' },
  }
}

export function acceptanceCompany() {
  const org = newOrg('Fieldwork Press')
  org.objective = 'Write accurate, verifiable handbook entries based on approved sources.'
  org.demo = false
  org.timezone = 'UTC'
  org.settings = { execution: 'hermes', employeeDesktop: true, workerLimit: 1, spendingEnabled: false }
  org.employees = [
    employee(
      'ceo',
      'Eleanor Reed',
      'Chief Executive Officer',
      1,
      'Assign work by writing instructions for both direct reports. Delegate these two tasks in order. Respond with just ONE RunOrgs delegate JSON object, including its nested then object. Use report numbers as strings. The then object for report 2 is required. Give report 1 the exact URL. Do not write their content or invent quotes.',
    ),
    employee(
      'james',
      'James Foster',
      'Research Analyst',
      6,
      'Return one allowed JSON action at a time, without commentary. Request the exact public URL first. After research, propose the spreadsheet action using a short .ods filename and two rows of two strings each. Row 1 is Source and Guidance. Row 2 is the complete URL and the first full sentence copied verbatim from the source. Once the owner has returned control, use the shareSpreadsheet action with only the note field. State the exact edited value in the note. No recipient, file, or rows fields at handoff.',
    ),
    employee(
      'sofia',
      'Sofia Bennett',
      'Business Development',
      5,
      'Use the shared spreadsheet as evidence. Return the desktopDocument action with a short .odt filename. Write a brief, complete document for the handbook. Quote the guidance verbatim and reproduce the owner’s editorial reference from the third row exactly in the document body. Do not send or publish anything.',
    ),
  ]
  org.lastEmployeeId = org.employees[0].id
  org.conversations = org.employees.map((e) => ({ id: randomUUID(), members: [e.id], messages: [] }))
  org.chatId = org.conversations[0].id
  return {
    ready: true,
    owner: { name: 'Editorial Director', timezone: 'UTC' },
    orgs: [org],
    active: org.id,
    tabs: [org.id],
    prefs: { background: false, closeBehavior: 'Quit' },
    environment: {},
    providers: [],
  }
}
