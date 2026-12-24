// Render the spike scenes headless and save PNGs next to the poster crops.
// Usage: node scripts/shoot.cjs [baseUrl] [outDir]
// Needs a running dev or preview server (npm run dev / npm run preview).
const { chromium } = require('playwright')
const path = require('path')
const fs = require('fs')

const base = process.argv[2] || 'http://localhost:5173'
const out = process.argv[3] || 'docs/spike'

;(async () => {
  fs.mkdirSync(out, { recursive: true })
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
  const page = await browser.newPage({ viewport: { width: 900, height: 900 }, deviceScaleFactor: 1 })
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') console.log('[page]', m.text())
  })
  page.on('pageerror', (e) => console.log('[pageerror]', e.message))
  for (const scene of ['ring', 'pair']) {
    await page.goto(`${base}/?view=spike&shot=1&scene=${scene}&quality=export&size=900`)
    await page.waitForSelector('canvas')
    await page.waitForTimeout(5000)
    const file = path.join(out, `render-${scene}.png`)
    // Read the WebGL canvas directly (preserveDrawingBuffer is on); element screenshots can
    // time out while a software-GL render loop keeps the page busy.
    const dataUrl = await page.evaluate(() => document.querySelector('canvas').toDataURL('image/png'))
    fs.writeFileSync(file, Buffer.from(dataUrl.split(',')[1], 'base64'))
    console.log('wrote', file)
  }
  await browser.close()
})()
