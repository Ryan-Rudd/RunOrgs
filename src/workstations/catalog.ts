import type { CatalogEntry, EnvironmentId } from './planTypes'

const desktops: EnvironmentId[] = ['debian12', 'runorgs', 'ubuntu']
const current: EnvironmentId[] = ['runorgs', 'ubuntu']
const automation: EnvironmentId[] = [...current, 'alpine']
const dev = ['git', 'node', 'npm', 'typescript', 'venv', 'build', 'sqlite', 'postgres']
const data = ['pandas', 'numpy', 'plot']
const media = ['media', 'vector']

// Disk and working-set estimates (MiB) are planning hints, not measured package
// metadata. The guest returns the installed version and package size at runtime.
function entry(
  id: string,
  name: string,
  description: string,
  category: string,
  capabilities: string[],
  environments: EnvironmentId[],
  sizeMiB: number,
  memoryMiB: number,
  dependencies: string[] = [],
) {
  const extension = ['image-tools', 'text-diff', 'structured-data'].includes(id)
  const layer = dev.includes(id) || data.includes(id) || media.includes(id)
  const node = ['node', 'npm'].includes(id)
  return {
    id,
    name,
    description,
    categories: [category],
    capabilities,
    environments,
    architectures: ['arm64', 'amd64'] as const,
    dependencies,
    conflicts: media.includes(id) ? [...dev, ...data] : layer ? media : [],
    versionConstraint: extension
      ? '1.0.0'
      : id === 'typescript'
        ? '5.9.3'
        : id === 'node'
          ? '24.24.0'
          : 'Image manifest',
    source: extension
      ? 'RunOrgs image'
      : node
        ? 'Official Node image'
        : id === 'typescript'
          ? 'npm with pinned SHA-512'
          : id === 'browser'
            ? 'Debian or Mozilla APT'
            : 'Distribution package',
    installation: extension ? 'Verified local bundle (built in on Alpine)' : layer ? 'Role image' : 'Base image',
    privileges: extension ? 'Employee' : 'Image builder only',
    sizeMiB,
    resources: { memoryMiB, cpu: memoryMiB >= 512 ? 2 : 1 },
    license: extension ? 'Apache-2.0' : 'Open source, see distribution notices',
    requiresLicense: false,
    requiresAuthentication: false,
    requiresNetwork: false,
    health: extension
      ? 'Bundle integrity and capability probe'
      : 'Build-time probe and runtime executable or module check',
    upgrade: extension ? 'Reinstall approved version or replace image' : 'Replace image after backup',
    removal: extension
      ? 'Uninstall unless built in'
      : layer
        ? 'Switch image after backup'
        : 'Part of the base environment',
  } satisfies CatalogEntry & Record<string, unknown>
}

export const catalog = [
  entry(
    'browser',
    'Firefox ESR',
    'Browse permitted sites and local pages.',
    'Web',
    ['browser', 'web-browse'],
    desktops,
    290,
    512,
  ),
  entry('files', 'Thunar', 'Organize local files.', 'Desktop', ['file-manager'], desktops, 4, 64),
  entry(
    'writer',
    'LibreOffice Writer',
    'Write documents and export PDFs.',
    'Office',
    ['document-edit', 'text-edit', 'pdf-export'],
    desktops,
    40,
    256,
  ),
  entry(
    'calc',
    'LibreOffice Calc',
    'Work with spreadsheets and CSVs.',
    'Office',
    ['spreadsheet', 'csv-import'],
    desktops,
    35,
    320,
  ),
  entry('impress', 'LibreOffice Impress', 'Create presentations.', 'Office', ['presentation'], desktops, 15, 320),
  entry(
    'editor',
    'Mousepad',
    'Read and edit text or source files.',
    'Desktop',
    ['text-edit', 'text-view', 'code-edit'],
    desktops,
    2,
    48,
  ),
  entry('pdf', 'Document Viewer', 'Read PDFs.', 'Office', ['pdf-view'], desktops, 8, 96),
  entry('archive', 'Xarchiver', 'Manage archives.', 'Desktop', ['archive'], desktops, 2, 48),
  entry('calculator', 'Calculator', 'Calculate values locally.', 'Office', ['calculator'], desktops, 1, 32),
  entry('screenshot', 'Screenshot', 'Capture the employee display.', 'Desktop', ['screenshot'], desktops, 1, 32),
  entry(
    'image-tools',
    'Image Tools',
    'Mirror, rotate and resize local images.',
    'Design',
    ['image-edit'],
    desktops,
    0.02,
    128,
  ),
  entry(
    'text-diff',
    'Text Diff',
    'Compare text files and save differences.',
    'Development',
    ['text-compare', 'text-view'],
    desktops,
    0.01,
    64,
  ),
  entry('terminal', 'XTerm', 'Use the employee terminal.', 'Desktop', ['terminal'], current, 2, 32),
  entry('clipboard', 'xclip', 'Use the desktop clipboard.', 'Desktop', ['clipboard'], current, 0.1, 16),
  entry('python', 'Python 3', 'Use the system Python interpreter.', 'Automation', ['python'], automation, 36, 64),
  entry(
    'structured-data',
    'Structured Data',
    'Group CSV rows and sum a numeric column.',
    'Automation',
    ['csv-transform'],
    automation,
    0.01,
    64,
    ['python'],
  ),
  entry('git', 'Git', 'Track local source revisions.', 'Development', ['version-control'], current, 36, 64),
  entry(
    'node',
    'Node.js',
    'Use JavaScript and the built-in test runner.',
    'Development',
    ['nodejs', 'node-test'],
    current,
    120,
    256,
  ),
  entry('npm', 'npm', 'Manage Node packages.', 'Development', ['node-package-manager'], current, 16, 128, [
    'node',
  ]),
  entry(
    'typescript',
    'TypeScript',
    'Compile typed web applications.',
    'Development',
    ['typescript-build'],
    current,
    24,
    512,
    ['node'],
  ),
  entry(
    'venv',
    'Python venv',
    'Create isolated Python environments.',
    'Development',
    ['python-venv'],
    current,
    4,
    96,
    ['python'],
  ),
  entry(
    'build',
    'Build tools',
    'Compile C and C++ with Make and GCC.',
    'Development',
    ['c-compiler', 'cpp-compiler', 'make'],
    current,
    200,
    512,
  ),
  entry('sqlite', 'SQLite', 'Query local SQLite files.', 'Data', ['sqlite-client'], current, 3, 64),
  entry(
    'postgres',
    'PostgreSQL client',
    'Use psql with an authorized database.',
    'Data',
    ['postgres-client'],
    current,
    12,
    64,
  ),
  entry('numpy', 'NumPy', 'Compute with numerical arrays.', 'Data', ['numpy'], current, 42, 256, ['python']),
  entry('pandas', 'pandas', 'Process tabular data in Python.', 'Data', ['pandas'], current, 90, 512, ['numpy']),
  entry('plot', 'Matplotlib', 'Create charts in Python.', 'Data', ['plot'], current, 34, 320, ['numpy']),
  entry('media', 'FFmpeg', 'Convert audio and video files.', 'Media', ['media-conversion'], current, 110, 512),
  entry('vector', 'Inkscape', 'Edit and export SVG illustrations.', 'Design', ['vector-edit'], current, 155, 512),
] as const

export const bundles = [
  {
    id: 'business',
    name: 'General business',
    apps: ['browser', 'files', 'pdf', 'writer', 'calc', 'impress', 'archive', 'editor'],
  },
  { id: 'development', name: 'Software development', apps: ['editor', 'browser', ...dev] },
  { id: 'data', name: 'Data analysis', apps: ['python', 'venv', 'calc', ...data] },
  { id: 'marketing', name: 'Marketing', apps: ['browser', 'writer', 'impress', 'image-tools', 'media'] },
  { id: 'sales', name: 'Sales', apps: ['browser', 'calc', 'pdf', 'writer'] },
  { id: 'finance', name: 'Finance', apps: ['calc', 'pdf', 'structured-data'] },
  { id: 'research', name: 'Research', apps: ['browser', 'writer', 'pdf', 'structured-data'] },
  { id: 'design', name: 'Design', apps: ['vector', 'image-tools', 'browser'] },
  { id: 'automation', name: 'Automation', apps: ['python', 'structured-data'] },
]
