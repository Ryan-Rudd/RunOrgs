// Build the supporting documents as complete static pages. All services are opt-in.
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { getReleases } from './releases.mjs'

const repo = 'https://github.com/Ryan-Rudd/RunOrgs'
const src = repo + '/blob/main/'
const guide = src + 'docs/'
const escapeHTML = (s) =>
  String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const ext = (href, text) => `<a class="underline" href="${href}">${text}<span aria-hidden="true"> ↗</span></a>`
const button = (href, text) => `<a class="primary" href="${href}">${text}<span aria-hidden="true">↗</span></a>`
const home = '<a href="/" class="brand"><img alt="" src="/icon.svg" width="32" height="32">RunOrgs</a>'
const links = [
  ['product', 'Product'],
  ['docs', 'Documentation'],
  ['open-source', 'Open source'],
  ['cloud', 'Cloud'],
]
const navigation = (slug) =>
  links
    .map(([name, title]) => `<a href="/${name}/"${slug === name ? ' aria-current="page"' : ''}>${title}</a>`)
    .join('')
const footer = `<footer>${home}<nav aria-label="Footer">${navigation()}<a href="${repo}">GitHub ↗</a><a href="/privacy/">Privacy</a><a href="/terms/">Terms</a></nav></footer>`
function renderPage(origin, slug, title, description, body) {
  const image = slug === 'cloud' ? 'night' : 'office'
  const pageTitle = escapeHTML(title) + ' · RunOrgs'
  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${pageTitle}</title><meta name="description" content="${escapeHTML(description)}">
<meta property="og:title" content="${pageTitle}"><meta property="og:description" content="${escapeHTML(description)}">
<meta property="og:type" content="website"><meta name="twitter:card" content="summary_large_image">
${origin ? `<link rel="canonical" href="${origin}/${slug}/"><meta property="og:url" content="${origin}/${slug}/"><meta property="og:image" content="${origin}/posters/${image}.webp">` : '<meta name="robots" content="noindex">'}
<link rel="icon" href="/icon.svg"><link rel="preload" as="font" type="font/woff2" crossorigin href="/fonts/sans.woff2">
<link rel="stylesheet" href="/pages.css"><script type="module" src="/pages.js"></script>
</head><body class="${slug}">
<a href="#main" class="skip">Skip to content</a>
<header>${home}<nav aria-label="Site">${navigation(slug)}</nav>${slug === 'docs' ? ext(repo, 'GitHub') : button('/docs/#install', 'Get started')}</header>
<main id="main">${body}</main>
${footer}</body></html>`
}

const views = [
  [
    'Employees',
    'See who picked up the work.',
    'Each AI employee has a role and a reporting line. In this local test, Eleanor assigns the research to Robin. Sam waits for Robin’s findings before writing a draft.',
    [
      '/screens/hermes-delegation.webp',
      'Assignment',
      'Eleanor delegates two tasks at the sample publisher Fieldwork Press',
    ],
    [
      '/screens/hermes-delegation-detail.webp',
      'Task status',
      'Robin waiting for approval and Sam blocked until the research is ready',
    ],
  ],
  [
    'Computers',
    'Take over, then hand back.',
    'Give an employee a Linux desktop when a task calls for one. Files and app settings stay in their home between sessions. Step in to edit a document, save it and return control.',
    [
      '/screens/workstation-dashboard.webp',
      'Computers',
      'Northline Studio’s computer profiles and available capacity',
    ],
    [
      '/screens/workstation-takeover.webp',
      'Owner control',
      'The owner editing a shared task in an employee’s desktop',
    ],
  ],
  [
    'Applications',
    'Keep the work in context.',
    'Open the CRM to review a lead and its buying signal. Switch to Projects to see who owns the objective and which decision comes next.',
    ['/product/apps.webp', 'Customer CRM', 'Five example leads with buying signals in the Cove Desk CRM'],
    ['/product/projects.webp', 'Projects', 'The assigned owner and decision log for a validation project'],
  ],
  [
    'Permissions',
    'Check before you approve.',
    'A request to read one public page gives you the exact address. The draft gets a separate review. Approving the draft saves it to Files. Email delivery is disabled in this preview.',
    ['/screens/hermes-review.webp', 'Page access', 'Robin asks to visit example.org'],
    ['/screens/hermes-unsent.webp', 'Draft review', 'Sam’s unsent draft and the available review options'],
  ],
]
function product() {
  return `
<section class="hero"><div class="visual"><img fetchpriority="high" src="/posters/office.webp" width="1440" height="900" alt="A single orange chair among a team of staffed workstations"></div>
<div class="intro"><p class="tag">RunOrgs desktop</p>
<h1>One desk.<br>A whole <em>team.</em></h1>
<p>RunOrgs is an open-source desktop for managing AI employees. Assign a goal, follow the handoffs and review the result.</p>
<div class="actions"><a class="underline" href="#workspace">See the desktop <span aria-hidden="true">↓</span></a></div></div></section>
<section id="workspace" aria-labelledby="tour">
<div class="section-title"><h2 id="tour">Inside the <em>workspace.</em></h2><p class="tag">Earlier build / sample companies</p></div>
<nav aria-label="Desktop views" class="tour-links">${views.map(([name], i) => `<a href="#view-${i}"><span>0${i + 1}</span>${name}</a>`).join('')}</nav>
${views
  .map(
    ([name, title, copy, ...shots], i) => `<article id="view-${i}" class="view">
  <div><h3>${title}</h3><p>${copy}</p>
  <div class="modes" aria-label="${name} captures" role="group">${shots.map(([, label], j) => `<button aria-pressed="${!j}" data-index="${j}">${label}</button>`).join('')}</div></div>
  <div class="captures">${shots.map(([url, label, alt]) => `<a title="Enlarge ${label}" href="${url}"><img loading="lazy" src="${url}" alt="${alt}"><span>Enlarge ↗</span></a>`).join('')}</div>
</article>`,
  )
  .join('')}
<dialog aria-label="Desktop capture"><div class="zoom-tools"><a class="underline" target="_blank" rel="noopener">Original size ↗</a><button aria-label="Close desktop capture">Close ×</button></div><img alt=""></dialog>
</section>
<section class="ending"><div><h2>Try an <em>assignment.</em></h2><p>The office story uses a simulated company. Explore its business apps without connecting a model, signing in or sending messages.</p></div><div class="actions">${button('/#applications', 'Explore the office')}${ext(guide + 'coverage.md', 'Preview limits')}</div></section>`
}
const quickStart = `git clone ${repo}.git
cd RunOrgs
npm ci
npm start`
const code = (label, body) =>
  `<figure class="shell"><figcaption>${label}<button data-copy>Copy commands</button></figcaption><pre><code>${escapeHTML(body)}</code></pre><span role="status"></span></figure>`
const toc = (items) =>
  `<nav aria-label="On this page" class="toc"><span class="tag">On this page</span>${items.map(([id, text]) => `<a href="#${id}">${text}</a>`).join('')}</nav>`
function docs(downloads) {
  const topics = [
    ['install', 'Installation'],
    ['launch', 'First launch'],
    ['models', 'Model access'],
    ['computers', 'Employee computers'],
    ['host', 'Local operation'],
    ['help', 'Troubleshooting'],
  ]
  return `<div class="reader">${toc(topics)}
  <div class="reading">
    <section id="install"><p class="tag">Documentation / Desktop 1.0.0-alpha.5</p>
      <h1>Run <em>locally.</em></h1>
      <p>Install <strong>Node.js 24</strong>, <strong>npm</strong> and <strong>Git</strong> on a computer with a graphical desktop. The first install needs internet access.</p>
      ${downloads.length ? `<p>Release downloads</p><div class="actions">${downloads.map((d) => ext(d.url, escapeHTML([d.platform, d.arch, d.type, d.version].join(' · ')))).join('')}</div>` : ''}
      ${code('Terminal / From source', quickStart)}
      <p>Quit older copies of RunOrgs first. Run <code>npm ci</code> from the repository root to install dependencies. <code>npm start</code> builds and opens the Electron desktop. Leave the terminal running.</p>
      <div class="actions"><button class="underline" data-copy-link>Copy setup link</button>${ext(src + 'README.md', 'Desktop guide')}</div><span role="status"></span>
    </section>
    <section id="launch"><h2>First launch</h2>
      <h3>Review a practice proposal</h3>
      <p>Choose <strong>Try an example</strong> to open a separate offline company with prerecorded drafts. Select <strong>Review pricing → See calculation → Use $2,000 → Save revised draft → Approve draft → Export PDF</strong>. This example works without a model.</p>
      <h3>Import leads</h3>
      <p>Set up the local model below, then choose <strong>Connect my business</strong>. Enter a company name and select <strong>Create &amp; import leads</strong>. Load the sample CSV, preview six rows, keep one copy of the duplicate and select <strong>Import 5 leads</strong>.</p>
      ${ext(src + 'specification/fixtures/Forma%20Studio.csv', 'Sample lead CSV')}
    </section>
    <section id="models"><h2>Model access</h2>
      <p>Install Hermes Agent and Ollama on this computer. Choose a local instruction model with at least 64,000 tokens of advertised context. The setup guide uses Llama 3.2 1B. No hosted API key is required.</p>
      <p>Choose the installed model, then <strong>Test connection → Create 5 drafts</strong>. Check progress in <strong>Work</strong>. Review the wording and price against the source before approving each draft. Approval stays internal. Customer delivery is disabled.</p>
      <div class="actions">${ext(guide + 'hermes.md', 'Hermes and Ollama setup')}${ext(guide + 'verification.md', 'Test results')}</div>
    </section>
    <section id="computers"><h2>Employee computers</h2>
      <p>The Workspace tab works without Docker. For an optional local Linux desktop, start Docker with Linux containers. In a live company, choose <strong>Team → employee → Computer → Linux desktop</strong>.</p>
      <p>Choose <strong>Prepare Linux desktop</strong> if prompted. Enable <strong>Allow public websites</strong> for browsing, then select <strong>Start Linux desktop</strong>. Signed-in website work requires a separate grant. Use a dedicated account with limited access.</p>
      <div class="actions">${ext(guide + 'computers.md', 'Workspace guide')}${ext(guide + 'linux.md', 'Linux setup and permissions')}</div>
    </section>
    <section id="host"><h2>Local operation</h2>
      <p>This alpha supports one owner on a trusted computer. RunOrgs checks routines for the selected company while the app is running and the computer is awake. Quitting stops the local service.</p>
      <p>Use <strong>Settings</strong> to create an encrypted backup. Store its passphrase separately. Linux home folders and browser profiles stay in local Docker volumes outside that backup.</p>
      <div class="actions">${ext(src + 'README.md', 'Everyday use')}${ext(guide + 'coverage.md', 'Current limits')}</div>
    </section>
    <section id="help"><h2>Troubleshooting</h2>
      ${[
        [
          'Only the example is available',
          'Open the desktop with npm start from the repository root. Choose Connect my business for live work. The website and the offline example both use simulations.',
        ],
        [
          'A model is missing',
          'Check that Ollama lists the model locally and that it meets the context requirement. Confirm that Hermes is installed, then test the connection again.',
        ],
        [
          'An assignment stopped',
          'Open Work to review the last attempt. If a website action lost confirmation, check the site before starting over. An edit may already have taken effect.',
        ],
        [
          'A routine stopped overnight',
          'Keep the app running with the company selected and the device awake. Check whether a change of model paused the routine for review.',
        ],
      ]
        .map(([title, answer]) => `<details><summary>${title}</summary><p>${answer}</p></details>`)
        .join('')}
      <div class="actions">${ext(guide + 'linux.md', 'Linux troubleshooting')}${ext(repo + '/issues', 'Issue tracker')}</div>
    </section>
  </div></div>`
}

async function metadata() {
  if (process.env.RUNORGS_GITHUB_METADATA !== '1') return ''
  try {
    const response = await fetch('https://api.github.com/repos/Ryan-Rudd/RunOrgs', {
      signal: AbortSignal.timeout(4500),
    })
    if (!response.ok) return ''
    const data = await response.json()
    if (
      data.html_url !== repo ||
      data.private !== false ||
      !Number.isSafeInteger(data.stargazers_count) ||
      data.stargazers_count < 0
    )
      return ''
    return `<p class="tag">${data.stargazers_count.toLocaleString('en-US')} GitHub stars · ${new Date().toISOString().slice(0, 10)}</p>`
  } catch {
    return ''
  }
}
function openSource(stats) {
  const topics = [
    ['source', 'Repository'],
    ['architecture', 'Architecture'],
    ['contribute', 'Contribute'],
    ['license', 'License'],
  ]
  return `<div class="reader">${toc(topics)}<div class="reading">
  <section id="source"><p class="tag">Open source / Apache 2.0</p><h1>Read the <em>source.</em></h1>
  <p>RunOrgs is an open-source desktop for supervising AI employees. Follow an assignment from the conversation to the process that actually runs it.</p>
  <div class="actions">${button(repo, 'Ryan-Rudd / RunOrgs')}${ext('/docs/#install', 'Build locally')}</div>${stats}
  </section>
  <section id="architecture"><h2>Inside an assignment</h2>
  ${[
    [
      'The desktop',
      'React and Electron display company records, assignments and decisions. The desktop stores encrypted company data on this computer.',
      src + 'desktop/service/store.mjs',
      'Desktop storage',
    ],
    [
      'The local service',
      'The service runs one assignment per employee at a time, with up to three employees active. Work shows progress, interruptions and results.',
      src + 'desktop/service/runner.mjs',
      'Assignment runner',
    ],
    [
      'The employee',
      'Each live attempt starts Hermes with its own working directory and a local Ollama model. The optional Linux desktop supports specific browser and application tasks.',
      guide + 'hermes.md',
      'Employee runtime',
    ],
    [
      'The decision',
      'Review the source, correct the wording and price, then approve the saved revision. You can export a PDF. RunOrgs does not deliver proposals to customers.',
      guide + 'coverage.md',
      'Actions and limits',
    ],
  ]
    .map(
      ([heading, text, href, link], i) =>
        `<details${!i ? ' open' : ''}><summary><span class="tag">0${i + 1}</span>${heading}</summary><p>${text}</p>${ext(href, link)}</details>`,
    )
    .join('')}
  </section>
  <section id="contribute"><h2>Contribute a change</h2>
  <p>Choose Try an example first. Pick one interaction you can improve, fork the repository and create a branch. Use a disposable profile with fictional data.</p>
  ${code('Terminal / Before a pull request', 'npm test\npython3 -B desktop/linux/image/test_guest.py\npython3 scripts/check-coverage.py\nnpm run build')}
  <p>For interface changes, also run <code>npm run test:e2e</code> to check the desktop. Include reproduction steps and the checks you ran. Use the private reporting instructions for vulnerabilities.</p>
  <div class="actions">${ext(src + 'CONTRIBUTING.md', 'Contributing')}${ext(repo + '/issues', 'Issues')}${ext(src + 'SECURITY.md', 'Security')}</div>
  </section>
  <section id="license"><h2>Apache License 2.0</h2><p>The project uses the Apache License, Version 2.0. Read the license for the conditions that apply to your use, modifications and redistribution. Bundled dependencies have their own terms.</p>
  <div class="actions">${ext(src + 'LICENSE', 'License')}</div></section>
  </div></div>`
}

function waitlistURL() {
  const value = process.env.RUNORGS_WAITLIST_URL
  if (!value) return ''
  const url = new URL(value, process.env.SITE_ORIGIN || undefined)
  const local = url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  if ((url.protocol !== 'https:' && !local) || url.password || url.username || url.search || url.hash)
    throw new Error('RUNORGS_WAITLIST_URL must be a public HTTPS endpoint without credentials, query or hash.')
  return escapeHTML(url.href)
}
function cloud(endpoint) {
  return `<section class="hero"><div class="visual"><img fetchpriority="high" width="1440" height="900" src="/posters/night.webp" alt="The miniature RunOrgs office illuminated after dark"></div>
  <div class="intro"><p class="tag">RunOrgs Cloud / Planned service</p>
    <h1>Your company,<br><em>always running.</em></h1>
    <p>We’re planning hosted employee computers, automated maintenance and managed backups so scheduled work can continue while your laptop is closed.</p>
    ${
      endpoint
        ? `<form id="waitlist" data-endpoint="${endpoint}" hidden>
      <label for="email">Email address</label>
      <div class="email-row"><input id="email" type="email" required autocomplete="email" maxlength="254" placeholder="you@company.com"></div>
      <label class="consent"><input type="checkbox" id="consent" required><span>I agree to receive RunOrgs Cloud waitlist updates by email. <a href="/privacy/">Privacy</a></span></label>
      <button class="primary">Join waitlist ↗</button><p role="status" aria-live="polite"></p>
    </form><noscript><p>Enable JavaScript to join the waitlist.</p></noscript><div class="actions">${ext(guide + 'coverage.md', 'Current desktop features')}</div>`
        : `<p class="note">The waitlist hasn’t opened yet. You can run the open-source desktop on your own infrastructure today.</p>
      <div class="actions">${button('/docs/#host', 'Run locally')}${ext(guide + 'coverage.md', 'Current desktop features')}</div>`
    }
  </div></section>
  <details class="comparison"><summary>Compare hosting options</summary>
  <table><thead><tr><th scope="col">Hosting</th><th scope="col">Local desktop today</th><th scope="col">Managed Cloud plans</th></tr></thead>
  <tbody>
  <tr><th scope="row">Software</th><td>Open source, Apache 2.0</td><td>Managed service</td></tr>
  <tr><th scope="row">Employee computers</th><td>Optional local Linux desktops</td><td>Hosted by RunOrgs</td></tr>
  <tr><th scope="row">Maintenance</th><td>You handle updates and backups</td><td>Automated maintenance and recovery</td></tr>
  <tr><th scope="row">AI usage</th><td>Local Hermes and Ollama</td><td>Managed usage options</td></tr>
  <tr><th scope="row">Availability</th><td>While the app runs and the computer is awake</td><td>Designed for continuous operation</td></tr>
  </tbody></table>
  <div class="actions">${ext(repo, 'Explore GitHub')}${ext(guide + 'linux.md', 'Local computers')}</div>
  </details>`
}
function privacy(endpoint) {
  return `<div class="reading legal"><h1>Privacy</h1>
  <h2>Website and story</h2><p>The interactive company runs in memory in your browser. Its examples are fictional. The story does not send assignments to an AI service or contact the businesses in the demo. Keep sensitive information out of the preview.</p>
  <p>This site loads its own assets and has no embedded analytics. The hosting provider may log requests. When you follow a link to GitHub, its own privacy practices apply.</p>
  <h2>Cloud waitlist</h2>${endpoint ? `<p>Submitting the waitlist form sends your email address and consent for Cloud updates to the configured signup service at <strong>${escapeHTML(new URL(endpoint).hostname)}</strong>. Joining is optional.</p>` : '<p>This build has no signup service connected. It does not collect waitlist addresses.</p>'}
  <h2>Desktop software</h2><p>The desktop stores company records locally. Hermes uses a local Ollama model. Website tasks can contact external sites and change data on signed-in accounts. Check permissions before sharing information or granting access.</p>
  <div class="actions">${ext(guide + 'hermes.md', 'Local model data flow')}${ext(src + 'SECURITY.md', 'Security reporting')}</div></div>`
}
function terms() {
  return `<div class="reading legal"><h1>Terms of use</h1>
  <h2>The interactive preview</h2><p>The website illustrates a fictional organization. Hiring, spending, selling and approving tasks in the story only change the simulation. The examples do not indicate real transactions or guarantee business results.</p>
  <h2>Desktop software</h2><p>RunOrgs is distributed under the Apache License, Version 2.0. Consult the license for its terms, including limitations and warranties. Third-party software and external model providers have separate terms and may charge for use.</p>
  <h2>Planned services</h2><p>RunOrgs Cloud is a proposal. A waitlist request does not create a subscription, reserve capacity or guarantee access.</p>
  <div class="actions">${ext(src + 'LICENSE', 'Project license')}${ext(guide + 'coverage.md', 'Current capabilities')}${ext('/privacy/', 'Privacy')}</div></div>`
}
export async function buildPages(output = 'dist') {
  const origin = process.env.SITE_ORIGIN ? new URL(process.env.SITE_ORIGIN).origin : ''
  const endpoint = waitlistURL()
  const [stats, downloads] = await Promise.all([metadata(), getReleases()])
  const pages = [
    [
      'product',
      'Desktop product tour',
      'Explore AI employees, persistent computers, business applications and approvals through captures from an earlier RunOrgs build.',
      product(),
    ],
    [
      'docs',
      'Install RunOrgs locally',
      'Install the open-source desktop, try the offline example, connect a local model and set up employee computers.',
      docs(downloads),
    ],
    [
      'open-source',
      'Open-source project',
      'Explore the RunOrgs source code, execution architecture, Apache 2.0 license and contribution guide.',
      openSource(stats),
    ],
    [
      'cloud',
      'RunOrgs Cloud',
      'Explore the planned managed service for hosted employee computers, scheduled work and backups.',
      cloud(endpoint),
    ],
    [
      'privacy',
      'Privacy',
      'Learn how the website, Cloud waitlist and desktop software handle information.',
      privacy(endpoint),
    ],
    [
      'terms',
      'Terms of use',
      'Read about the interactive story, the project license and the planned Cloud service.',
      terms(),
    ],
  ]
  await Promise.all(
    pages.map(async ([slug, ...args]) => {
      await mkdir(join(output, slug), { recursive: true })
      await writeFile(join(output, slug, 'index.html'), renderPage(origin, slug, ...args))
    }),
  )
  await writeFile(
    join(output, 'install.html'),
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="robots" content="noindex"><title>Install RunOrgs</title><meta http-equiv="refresh" content="0;url=/docs/#install"><a href="/docs/#install">Run locally</a></html>',
  )
}
