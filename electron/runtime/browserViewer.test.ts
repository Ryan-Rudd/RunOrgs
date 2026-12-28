import { it, expect } from 'vitest'
import { tmpdir } from 'node:os'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { createServer } from 'node:http'
import { build } from 'esbuild'
import { chromium } from '@playwright/test'
import { BrowserManager } from './browser'

// Isolate the renderer from real accounts. Only the transport is replaced,
// binding its one browser method directly to this test's own manager.
it.skipIf(process.env.RUNORGS_TEST_CHROME !== '1')(
  'renders genuine streamed frames and passes owner input through the production panel',
  async () => {
    const root = await mkdtemp(join(tmpdir(), 'ro-renderer-'))
    const bundle = await build({
      stdin: {
        loader: 'tsx',
        resolveDir: process.cwd(),
        contents: `
      import {createRoot} from 'react-dom/client'
      import {Tooltip} from 'radix-ui'
      import {ComputerPanel} from './src/computer/Panel'
      import {useApp} from './src/store'
      import {newOrg} from './src/model'
      const org=newOrg('Browser QA')
      org.id='browser-org'
      org.settings.execution='hermes'
      org.employees=[{id:'reader',name:'Jo Tan',role:'Research Analyst',status:'Idle'}]
      org.computers=[{id:'pc',name:'Research',employeeId:'reader',status:'Offline'}]
      useApp.setState(s=>({loaded:true,ws:{...s.ws,active:org.id,orgs:[org]}}))
      createRoot(document.getElementById('root')).render(<Tooltip.Provider><ComputerPanel id="pc"/></Tooltip.Provider>)
    `,
      },
      bundle: true,
      write: false,
      platform: 'browser',
      // Match Vite's URL imports for the worker used by the shared file picker.
      plugins: [
        {
          name: 'asset-urls',
          setup(builder) {
            builder.onLoad({ filter: /\.mjs$/ }, async ({ path, suffix }) =>
              suffix === '?url' ? { contents: await readFile(path), loader: 'file' } : undefined,
            )
          },
        },
      ],
      jsx: 'automatic',
      outdir: root,
      define: { 'process.env.NODE_ENV': '"production"' },
    })
    const received: string[] = []
    const fixture = createServer((req, res) => {
      res.setHeader('Content-Type', 'text/html')
      if (req.url === '/form')
        return res.end(
          '<input style="position:absolute;inset:0;width:360px;height:160px" oninput="if(this.value===\'live\')fetch(\'/typed\')">',
        )
      if (req.url === '/typed') received.push('typed')
      res.end('<div id="root" style="height:700px;width:550px"></div>')
    })
    await new Promise<void>((resolve) => fixture.listen(0, '127.0.0.1', resolve))
    const address = fixture.address()
    if (!address || typeof address === 'string') throw Error()
    const base = 'http://127.0.0.1:' + address.port
    const manager = new BrowserManager(root, { fixtureOrigin: base })
    let browser
    try {
      browser = await chromium.launch({
        channel: process.env.PW_CHANNEL || 'chrome',
        headless: true,
        timeout: 20000,
      })
      const page = await browser.newPage()
      page.setDefaultTimeout(7000)
      await page.exposeFunction('browserCommand', (payload: unknown) => manager.request(payload))
      await page.goto(base)
      await page.addScriptTag({
        content:
          'window.desktop={runtime:(method,cmd)=>{if(method==="browser")return window.browserCommand(cmd);throw Error("Unexpected method")}}',
      })
      for (const output of bundle.outputFiles) {
        if (output.path.endsWith('.css')) await page.addStyleTag({ content: output.text })
        if (output.path.endsWith('.js')) await page.addScriptTag({ content: output.text })
      }
      const button = (name: string) => page.getByRole('button', { name, exact: true })
      await button('Start browser').click()
      const stream = page.getByAltText('Chromium browser stream')
      await stream.waitFor()
      expect(await stream.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
      await button('Take control').click()
      await page.getByLabel('Browser address').fill(base + '/form')
      await button('Open address').click()
      await page.waitForFunction(
        (value) => document.querySelector<HTMLInputElement>('[aria-label="Browser address"]')?.value === value,
        base,
      )
      await stream.click({ position: { x: 40, y: 30 } })
      await page.keyboard.type('live', { delay: 50 })
      await expect.poll(() => received, { timeout: 3000 }).toContain('typed')
      await button('Fullscreen').click()
      await button('Exit fullscreen').click()
      await button('Return control').click()
      await button('Pause automation').click()
      await button('Resume automation').click()
    } finally {
      await browser?.close()
      await manager.close()
      fixture.closeAllConnections()
      await new Promise<void>((resolve) => fixture.close(() => resolve()))
      await rm(root, { recursive: true, force: true, maxRetries: 3 })
    }
  },
  75000,
)
