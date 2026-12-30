// 추세 카드 그림(card.png, 1080×1350)을 만든다. 크롬으로 화면을 그려 사진으로 찍는다.
// 쓰는 법: node scripts/make-card.mjs [자료 폴더]
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkBrief } from '../src/config/brief.js'
import { formatPct, formatValue, formatWhen } from '../src/config/market.js'
import { koreanDate } from '../src/config/news.js'

const dir = process.argv[2] ?? fileURLToPath(new URL('../public/data', import.meta.url))
const json = async (name) => JSON.parse(await readFile(join(dir, name), 'utf8'))
const [brief, market] = await Promise.all([json('brief.json'), json('market.json')])
const { card } = checkBrief(brief, koreanDate(new Date().toISOString()))
if (!card) throw new Error('요약이 모자라 카드를 만들지 않았습니다.')

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const [y, m, d] = card.date.split('-').map(Number)
const html = `<!doctype html><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}
body{width:1080px;height:1350px;background:#F7F6F2;color:#1F1F1D;font-family:'Noto Sans KR','Noto Sans CJK KR','Malgun Gothic',sans-serif;word-break:keep-all;display:flex;flex-direction:column}
header{background:#1E3466;color:#fff;padding:44px 60px 38px}
.top{display:flex;justify-content:space-between;font-size:32px;color:#F5D06F;font-weight:700}
h1{font-size:64px;line-height:1.28;margin-top:18px;font-weight:700;letter-spacing:-1.5px;text-wrap:balance}
.nums{display:grid;grid-template-columns:1fr 1fr;gap:18px;padding:28px 60px 0}
.num{background:#fff;border:2px solid #E4E2DA;border-radius:20px;padding:16px 26px}
.name{font-size:29px;color:#55534C}
.val{display:flex;justify-content:space-between;align-items:baseline;margin-top:4px}
.val b{font-size:50px;letter-spacing:-1px}.val small{font-size:27px;font-weight:400;margin-left:4px}
.pct{font-size:31px;font-weight:700}.up{color:#A32D2D}.down{color:#185FA5}.same{color:#55534C}
.when{font-size:25px;color:#6B6A65;margin-top:2px}
.points{flex:1;display:flex;flex-direction:column;justify-content:space-evenly;padding:14px 60px}
.point{display:flex;gap:24px;align-items:center}
.label{flex:none;width:108px;text-align:center;background:#1E3466;color:#fff;border-radius:14px;padding:9px 0;font-size:31px;font-weight:700}
.point p{font-size:var(--size,35px);line-height:1.38;font-weight:500}
footer{padding:0 60px 34px;font-size:24px;line-height:1.45;color:#6B6A65}
</style><header><div class="top"><span>오늘의 낙농 추세</span><span>${y}. ${m}. ${d}</span></div><h1>${esc(card.headline)}</h1></header>
<div class="nums">${market.items.map((n) => `<div class="num"><div class="name">${esc(n.name)}</div><div class="val"><b>${formatValue(n)}<small>${esc(n.unit)}</small></b><span class="pct ${n.month > 0 ? 'up' : n.month < 0 ? 'down' : 'same'}">${formatPct(n.month)}</span></div><div class="when">${formatWhen(n)} · 한 달 전보다</div></div>`).join('')}</div>
<div class="points">${card.points.map((p) => `<div class="point"><span class="label">${esc(p.label)}</span><p>${esc(p.text)}</p></div>`).join('')}</div>
<footer>AI가 기사와 통계를 읽고 요약 · ${esc([...new Set([...card.points.map((p) => p.source), ...market.items.map((n) => n.source)])].join(', '))}<br><b>Thanks for Giving · YULDANG</b></footer>`

const chrome = [
  process.env.CHROME_PATH,
  '/usr/bin/google-chrome',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find((p) => p && existsSync(p))
if (!chrome) throw new Error('크롬을 찾지 못했습니다.')

const profile = await mkdtemp(join(tmpdir(), 'tfg-card-'))
const page = join(profile, 'card.html')
await writeFile(page, html)
const browser = spawn(chrome, ['--headless=new', '--disable-gpu', '--no-first-run', '--hide-scrollbars', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] })
const closed = new Promise((resolve) => browser.once('exit', resolve))
const timer = setTimeout(() => browser.kill(), 45000)
try {
  const port = await new Promise((resolve, reject) => {
    let log = ''
    browser.stderr.on('data', (chunk) => {
      log += chunk
      const found = log.match(/ws:\/\/127\.0\.0\.1:(\d+)\//)
      if (found) resolve(found[1])
    })
    browser.once('error', reject)
    browser.once('exit', () => reject(new Error(`크롬이 멈췄습니다. ${log.slice(-300)}`)))
  })
  const tab = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json()
  const ws = new WebSocket(tab.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => Object.assign(ws, { onopen: resolve, onerror: () => reject(new Error('크롬에 연결하지 못했습니다.')) }))
  let id = 0
  const waiting = new Map()
  let loaded
  const load = new Promise((resolve) => (loaded = resolve))
  ws.onclose = () => waiting.forEach(({ reject }) => reject(new Error('크롬 연결이 끊겼습니다.')))
  ws.onmessage = ({ data }) => {
    const msg = JSON.parse(data)
    if (msg.method === 'Page.loadEventFired') loaded()
    const job = waiting.get(msg.id)
    if (!job) return
    waiting.delete(msg.id)
    if (msg.error) job.reject(new Error(msg.error.message))
    else job.resolve(msg.result)
  }
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      waiting.set(++id, { resolve, reject })
      ws.send(JSON.stringify({ id, method, params }))
    })
  await send('Page.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: 1080, height: 1350, deviceScaleFactor: 1, mobile: false })
  await send('Page.navigate', { url: `file://${page.startsWith('/') ? '' : '/'}${page.replaceAll('\\', '/')}` })
  await load
  // 글이 길면 글자를 조금 줄이고, 그래도 넘치면 잘린 카드가 나가지 않게 멈춘다
  const { result } = await send('Runtime.evaluate', { expression: `document.fonts.ready.then(() => {
      const root = document.documentElement
      for (let size = 35; size >= 27 && root.scrollHeight > 1350; size--) root.style.setProperty('--size', size + 'px')
      return root.scrollHeight
    })`, awaitPromise: true })
  if (result.value > 1350) throw new Error(`글이 길어 카드를 넘칩니다(${result.value}px).`)
  const { data } = await send('Page.captureScreenshot', { format: 'png' })
  await writeFile(join(dir, 'card.png'), Buffer.from(data, 'base64'))
  console.log(`추세 카드를 만들었습니다: ${card.date} ${card.headline}`)
} finally {
  clearTimeout(timer)
  browser.kill()
  await closed
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }).catch(() => {})
}
