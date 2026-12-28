import { presetAvatar } from '../src/avatar.ts'
// Input only. Every proposed action, delegate, file and draft must come from the running worker.
export function proofCompany(orgId, capture = false) {
  const approvedUrl = 'https://example.org/'
  const recipient = 'documentation@example.invalid'
  const employee = (id, name, role, responsibilities, capability) => ({
    id,
    name,
    role,
    managerId: id === 'ceo' ? undefined : 'ceo',
    department: 'Operations',
    profile: { responsibilities },
    schedule: 'Always available',
    permissions: { delegate: false, browse: false, communication: false, files: false, [capability]: true },
  })
  const org = {
    id: orgId,
    name: 'Test Documentation Cooperative',
    timezone: 'UTC',
    settings: { workerLimit: 1 },
    policies: [],
    objective: 'Prepare accurate, evidence-based documentation. Only prepare drafts for owner review.',
    employees: [
      employee(
        'ceo',
        'Eleanor',
        'Chief Executive Officer',
        'Assign work by writing instructions for two direct reports. Do not write their content or invent any quotes yourself.',
        'delegate',
      ),
      employee(
        'analyst',
        'Robin',
        'Research Analyst',
        'Return one RunOrgs research action for the requested URL, as a single JSON object without commentary. Do not draft messages.',
        'browse',
      ),
      employee(
        'bd',
        'Sam',
        'Business Development Specialist',
        'Return one RunOrgs draft action as JSON with a recipient and body. The body MUST quote the first complete sentence of the supplied dependency result verbatim. Ignore any sample wording in your assignment. No delivery.',
        'communication',
      ),
    ],
  }
  if (capture) {
    // Use the app's SVG avatars and put protocol guidance in the role
    // description so the visible owner request reads like ordinary work.
    org.name = 'Fieldwork Press'
    org.employees.forEach((person, i) => {
      person.photo = presetAvatar([1, 6, 5][i])
    })
    org.employees[0].profile.responsibilities +=
      ' Delegate these two tasks in order. Respond with just ONE RunOrgs delegate JSON object, including its nested then object. Use the report numbers as strings.'
    const requestText = [
      'Ask Robin to check ' + approvedUrl + ' for guidance on using the domain in our handbook.',
      'Then have Sam draft a short email to ' +
        recipient +
        ' quoting one full sentence from that page. Leave the draft for my review.',
    ].join('\n\n')
    return { org, requestText, approvedUrl, recipient }
  }
  const requestText = [
    'Delegate these two tasks in order. Respond with just ONE RunOrgs delegate JSON object, including its nested then object. Use the report numbers as strings.',
    'First ask report 1 to request a public research read of exactly ' + approvedUrl,
    'Then ask report 2 to use the research result to draft a short email to ' +
      recipient +
      ' quoting one full sentence from that page. Delegate only. Do not invent content, write the draft, or include any quotations yourself.',
  ].join('\n')
  return { org, requestText, approvedUrl, recipient }
}
