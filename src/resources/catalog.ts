export interface Service {
  name: string
  category: string
  description: string
  permissions: string[]
}

function service(name: string, category: string, description: string, ...permissions: string[]): Service {
  return { name, category, description, permissions }
}

export const catalog = [
  service(
    'Google Workspace',
    'Productivity',
    'Coordinate mail, documents and calendars.',
    'Read directory',
    'Read calendar',
    'Create documents',
    'Draft email',
  ),
  service(
    'Gmail',
    'Communication',
    'Organize mail and prepare replies.',
    'Read mail',
    'Manage drafts',
    'Send mail',
  ),
  service(
    'Google Drive',
    'Storage',
    'Find and share team files.',
    'List folders',
    'Read files',
    'Write files',
    'Share files',
  ),
  service(
    'Google Sheets',
    'Productivity',
    'Keep spreadsheets up to date.',
    'Read sheets',
    'Update cells',
    'Create sheets',
  ),
  service(
    'Microsoft 365',
    'Productivity',
    'Work with documents and calendars.',
    'Read documents',
    'Write documents',
    'Manage calendar',
  ),
  service(
    'Outlook',
    'Communication',
    'Manage mail and schedule meetings.',
    'Read mail',
    'Create drafts',
    'Send mail',
    'Manage calendar',
  ),
  service(
    'Slack',
    'Communication',
    'Follow channels and share team updates.',
    'Read channels',
    'Read threads',
    'Post messages',
  ),
  service(
    'GitHub',
    'Development',
    'Review work across repositories.',
    'Read repositories',
    'Open issues',
    'Create pull requests',
  ),
  service(
    'Notion',
    'Productivity',
    'Search pages and maintain databases.',
    'Read pages',
    'Write pages',
    'Edit databases',
  ),
  service(
    'Stripe',
    'Finance',
    'Review invoice and payment status.',
    'Read invoices',
    'Read payment status',
    'Create invoices',
  ),
  service(
    'Shopify',
    'Commerce',
    'Track orders and update products.',
    'Read orders',
    'Read products',
    'Write products',
  ),
  service(
    'HubSpot',
    'Sales',
    'Manage contacts and sales activity.',
    'Read contacts',
    'Write contacts',
    'Manage deals',
  ),
  service(
    'Linear',
    'Development',
    'Triage issues and plan cycles.',
    'Read issues',
    'Create issues',
    'Update projects',
  ),
  service('Dropbox', 'Storage', 'Organize files and team folders.', 'List folders', 'Read files', 'Write files'),
  service(
    'AI providers',
    'AI providers',
    'Configure intelligence and test model access.',
    'List models',
    'Generate content',
  ),
  service(
    'Computer environments',
    'Computer environments',
    'Set up isolated employee workspaces.',
    'View sessions',
    'Operate sessions',
  ),
  service(
    'Custom MCP server',
    'MCP servers',
    'Define an endpoint and approved tools.',
    'List tools',
    'Call tools',
  ),
  service('Custom API', 'Custom APIs', 'Configure a service endpoint.', 'Read', 'Write'),
]

export function isCustom(service: Service) {
  return service.category === 'MCP servers' || service.category === 'Custom APIs'
}

export function validEndpoint(value: string): boolean {
  try {
    const url = new URL(value)
    return (
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      (url.protocol === 'https:' ||
        (url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)))
    )
  } catch {
    return false
  }
}
