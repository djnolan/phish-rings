// Render the full poster headless, with both color scales, into docs/show/.
// Usage: node scripts/shoot-show.cjs [baseUrl] [outDir]   (needs a running dev or preview server)
const { chromium } = require('playwright')
const fs = require('fs')
const path = require('path')

const base = process.argv[2] || 'http://localhost:5173'
const out = process.argv[3] || 'docs/show'

;(async () => {
  fs.mkdirSync(out, { recursive: true })
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
  const page = await browser.newPage({ viewport: { width: 900, height: 1315 }, deviceScaleFactor: 1 })
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') console.log('[page]', m.text())
  })
  page.on('pageerror', (e) => console.log('[pageerror]', e.message))
  for (const scale of ['fixed', 'show']) {
    await page.goto(`${base}/?shot=1&scale=${scale}`)
    await page.waitForSelector('canvas')
    await page.waitForTimeout(6000)
    const file = path.join(out, `poster-${scale}.jpg`)
    await page.screenshot({ path: file, type: 'jpeg', quality: 88, timeout: 120000 })
    console.log('wrote', file)
  }
  await browser.close()
})()
