// Render the covers and capture the built renderer with a disposable browser profile.
import { readFileSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'
import { preview } from 'vite'
import sharp from 'sharp'

const out = 'docs/media/'
const uri = (type, file) => 'data:' + type + ';base64,' + readFileSync(file).toString('base64')
const office = uri('image/webp', out + 'office.webp')
const font = uri('font/woff2', 'node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2')
const symbol = readFileSync('public/symbol.svg', 'utf8')
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || 'chrome' })

async function cover(social) {
  const width = social ? 1280 : 1680
  const height = social ? 640 : 652
  const page = await browser.newPage({ viewport: { width, height } })
  await page.setContent(`<!doctype html><html lang="en"><meta charset="utf-8">
    <style>
      @font-face{font-family:Inter;src:url(${font});font-weight:100 900}
      *{box-sizing:border-box}
      body{margin:0;overflow:hidden;color:#faf9f7;background:#090a0b;font-family:Inter,sans-serif}
      main{height:100vh;display:flex;flex-direction:column;justify-content:center;align-items:flex-start;
        padding-left:${social ? 76 : 100}px;background:radial-gradient(ellipse at 78% 42%, #242324 0%, transparent 53%)}
      aside{position:absolute;inset:0;background:radial-gradient(#ffffff2e 1px, transparent 1.5px) 0 0/26px 26px;
        mask-image:linear-gradient(115deg, transparent 25%, #0006 64%, #000a)}
      img{position:absolute;top:50%;right:3.2%;transform:translateY(-50%);width:${social ? 610 : 796}px;mix-blend-mode:lighten}
      header{display:flex;align-items:center;gap:13px;font-size:${social ? 48 : 53}px;letter-spacing:-.058em;font-weight:640}
      svg{width:1em; height:1em}
      h1{font-size:${social ? 80 : 101}px;line-height:1.024;font-weight:570;letter-spacing:-.065em;
        margin:${social ? 52 : 58}px 0;position:relative}
      em{color:#deff38;font-style:normal}
      footer{display:flex;align-items:center;gap:18px;font-size:${social ? 19 : 22}px;color:#cbcbcf;letter-spacing:-.01em;font-weight:470}
      i{display:block;height:20px;width:1px;background:#565659}
    </style>
    <main><aside></aside><img alt="" src="${office}">
      <header>${symbol} RunOrgs</header>
      <h1>One desktop for<br>your AI teams<em>.</em></h1>
      <footer>Open source<i></i>On-demand agents<i></i>Apache 2.0</footer>
    </main></html>`)
  await page.evaluate(() => document.fonts.ready)
  const shot = await page.screenshot()
  if (social) {
    if (shot.length >= 1000000) throw Error('GitHub social card must be below 1 MB')
    writeFileSync(out + 'social.png', shot)
  } else
    await sharp(shot)
      .webp({ quality: 96 })
      .toFile(out + 'cover.webp')
  await page.close()
}

async function tour(url, theme) {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1.5,
    reducedMotion: 'reduce',
    locale: 'en-US',
    timezoneId: 'America/New_York',
    colorScheme: theme,
  })
  const button = (name, root = page) => root.getByRole('button', { name, exact: true })
  const panel = page.getByRole('region', { name: 'Simulated desktop' })
  const modal = page.getByRole('dialog')
  const shot = async (name, target = page) => {
    await page.mouse.move(1, 1)
    await page.evaluate(() => document.fonts.ready)
    const data = await target.screenshot({ animations: 'disabled', caret: 'hide' })
    await sharp(data)
      .webp({ lossless: true, effort: 5 })
      .toFile(out + name + '-' + theme + '.webp')
  }
  // Anchor relative dates and working hours for repeat captures.
  await page.clock.setFixedTime(new Date('2026-12-14T15:00:00Z'))
  await page.goto(url)
  await button('Explore a demo workspace').click()
  await button('Enter demo workspace').click()
  await button('Take control', panel).waitFor()
  await button('Settings').click()
  await button('Appearance').click()
  await page.getByLabel('Theme', { exact: true }).selectOption(theme === 'dark' ? 'Dark' : 'Light')
  await button('Back').click()
  await panel.getByRole('gridcell', { name: 'A3 Banyan Logistics' }).waitFor()
  await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode())))
  await shot('workspace')
  await button('Take control', panel).click()
  await panel.getByRole('gridcell', { name: 'A3 Banyan Logistics' }).dblclick()
  const editor = panel.getByLabel('Edit A3')
  await editor.fill('Banyan Logistics Group')
  await editor.press('Enter')
  await panel.getByRole('gridcell', { name: 'A3 Banyan Logistics Group' }).waitFor()
  await shot('control', panel)
  await button('Return control', panel).click()
  await page.getByTitle('Approvals', { exact: true }).click()
  await page.getByRole('main').getByText('Send 11 personalized outreach emails').click()
  await button('Deselect all', modal).click()
  await modal.getByRole('checkbox', { name: /Select julian/ }).check()
  await modal.getByText('julian.cruz@banyanlogistics.example').click()
  await button('Approve 1', modal).waitFor()
  await shot('review', modal)
  await button('Approve 1', modal).click()
  await page.getByRole('main').getByText('Review 10 remaining outreach drafts').waitFor()
  await button('View all 12').click()
  await page.getByRole('main').getByText('Eleanor Hayes', { exact: true }).first().click()
  await button('Settings', modal).click()
  await button('Customize avatar').click()
  await button('Bloom').click()
  await button('Mint').click()
  await shot('avatar', page.getByRole('dialog', { name: 'Customize avatar' }))
  await page.close()
}

let server
try {
  await cover(false)
  await cover(true)
  if (!process.argv.includes('--covers-only')) {
    server = await preview({ preview: { host: '127.0.0.1', port: 5201, strictPort: true, open: false } })
    for (const theme of ['dark', 'light']) await tour('http://127.0.0.1:5201/', theme)
  }
} finally {
  await browser.close()
  if (server) await server.close()
}
