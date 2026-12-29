import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
await page.goto('http://127.0.0.1:4832')
await page.addStyleTag({
  content: `
header,.cue,.promise a{display:none}
h1{font-size:201px;top:12px}
:root{--size:610px;--center:54%}
.promise{top:87%}.promise p{font-size:32px}
`,
})
await page.evaluate(() => document.fonts.ready)
await page.screenshot({ path: fileURLToPath(new URL('../public/share.jpg', import.meta.url)), quality: 95 })
await browser.close()
