import { chromium } from 'playwright'
import { fileURLToPath } from 'node:url'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
  await page.goto('http://127.0.0.1:4832/?quality=poster')
  await page.waitForFunction(() => document.body.dataset.ready === 'all')
  await page.evaluate(() => document.fonts.ready)
  await page.addStyleTag({ content: '#sound,#menuBtn,#hud {display:none}' })
  await page.waitForTimeout(500)
  await page.screenshot({
    path: fileURLToPath(new URL('../public/posters/share.jpg', import.meta.url)),
    quality: 95,
  })
} finally {
  await browser.close()
}
