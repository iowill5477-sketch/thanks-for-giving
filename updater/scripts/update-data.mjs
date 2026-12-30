// 신문사 기사와 유튜브 새 영상 목록을 받아 public/data에 모은다.
// 사이트를 켜거나 만들 때, 그리고 깃허브에서 매일 아침 자동으로 돈다(이때는 DATA_DIR로 저장할 곳을 받는다).
// 못 받은 곳이 있어도 전에 모은 것은 그대로 둔다.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  DISEASE_DAYS, DISEASE_URLS, daysBefore, groupCases, mergeFmd, parseFmdData, parseFmdRelease, parseKahis,
} from '../src/config/disease.js'
import { ECONOMY_URLS, parseCost, parseMonths, yearMeans } from '../src/config/economy.js'
import { HISTORY_MONTHS, MARKET_KEYS, MARKET_URLS, monthsBefore, pack, parseFao, parseFred, parseFx, toWonPerKg } from '../src/config/market.js'
import { NEWS_KEEP_DAYS, NEWS_SOURCES, OVERSEAS_SOURCES, VIDEO_KEEP, YOUTUBE_CHANNELS } from '../src/config/media.js'
import { koreanDate, mergeNews, parseFeed, parseOverseas } from '../src/config/news.js'
import { mergeVideos, parseVideos, videoFeedUrl } from '../src/config/videos.js'

const dir = process.env.DATA_DIR || fileURLToPath(new URL('../public/data', import.meta.url))
const today = koreanDate(new Date().toISOString())
await mkdir(dir, { recursive: true })

async function load(name, empty) {
  try {
    return JSON.parse(await readFile(join(dir, name), 'utf8'))
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
    return empty
  }
}
const save = (name, data) => writeFile(join(dir, name), `${JSON.stringify(data, null, 2)}\n`)

async function getText(url, options, encoding = 'utf-8') {
  const res = await fetch(url, { signal: AbortSignal.timeout(20000), ...options })
  if (!res.ok) throw new Error(`응답 ${res.status}`)
  return new TextDecoder(encoding).decode(await res.arrayBuffer())
}
async function getXml(url, format) {
  const xml = await getText(url)
  if (!format.test(xml)) throw new Error('목록 형식이 아님')
  return xml
}

// 받은 결과를 이름별로 알려 주고, 성공한 것만 [번호, 값]으로 돌려준다
async function collect(sources, job) {
  const results = await Promise.allSettled(sources.map(job))
  return results.flatMap((r, i) => {
    if (r.status === 'fulfilled') {
      console.log(`  ${sources[i].name}: ${r.value.length}건`)
      return [[i, r.value]]
    }
    console.warn(`  ${sources[i].name}: 못 받음 (${r.reason.message})`)
    return []
  })
}

// 소 전염병 목록은 10건씩 나뉘어 있어 차례로 받는다
async function getCattle() {
  const page = async (n) => {
    const body = new URLSearchParams({
      pageIndex: String(n), turmGubun: '01', occrFromDt: daysBefore(today, DISEASE_DAYS), occrToDt: today,
      dissCl: '', ctprvn: '', signgu: '', lstkspCl: '4120', legalIctsdGradSe: '', // 4120은 소
    })
    return parseKahis(await getText(DISEASE_URLS.kahis, { method: 'POST', body }))
  }
  const first = await page(1)
  if (first.total === null || (first.total > 0 && first.rows.length === 0)) throw new Error('목록 형식이 아님')
  const rows = [...first.rows]
  for (let n = 2; n <= Math.min(first.pages, 60); n++) rows.push(...(await page(n)).rows)
  return rows
}
async function getFmd() {
  const [data, board] = await Promise.all([
    getText(DISEASE_URLS.fmdData, {}, 'euc-kr').then(parseFmdData),
    getText(DISEASE_URLS.fmdBoard),
  ])
  if (data.length === 0) throw new Error('목록 형식이 아님')
  const links = [...new Set([...board.matchAll(/href="(\/bbs\/FMD-AI2\/395\/\d+\/artclView\.do)/g)].map((m) => m[1]))].slice(0, 5)
  for (const link of links) {
    const release = parseFmdRelease(await getText(new URL(link, DISEASE_URLS.fmdBoard)))
    if (release) return mergeFmd(data, release)
  }
  return data
}

// 낙농진흥회 통계: 연도별 생산비, 지난해와 올해 유대, 최근 두 해 달마다 짠 우유
async function getEconomy() {
  const year = Number(today.slice(0, 4))
  const [cost, pay, milk] = await Promise.all([
    getText(ECONOMY_URLS.cost).then(parseCost),
    getText(ECONOMY_URLS.pay(year - 1, year)).then((html) => yearMeans(parseMonths(html, '전국'))),
    getText(ECONOMY_URLS.milk(year - 2, year)).then((html) => parseMonths(html, '전체')),
  ])
  if ([cost, pay, milk].some((v) => Object.keys(v).length === 0)) throw new Error('표 형식이 아님')
  return [{ cost, pay, milk }]
}

const RSS = /<rss|<rdf/i
const from = monthsBefore(today, HISTORY_MONTHS)
const PARSE = { fx: parseFx, corn: parseFred, soymeal: parseFred, dairy: parseFao }
const [news, videos, overseas, market, disease, economy, oldNews, oldVideos, oldHistory, oldDisease] = await Promise.all([
  collect(NEWS_SOURCES, async ({ name, url }) => parseFeed(await getXml(url, RSS), name)),
  collect(YOUTUBE_CHANNELS, async ({ id }) => parseVideos(await getXml(videoFeedUrl(id), /<feed/i), VIDEO_KEEP)),
  collect(OVERSEAS_SOURCES, async ({ name, url }) => parseOverseas(await getXml(url, RSS), name)),
  collect(MARKET_KEYS.map((key) => ({ name: key, key })), async ({ key }) => {
    const points = PARSE[key](await getText(MARKET_URLS[key](from)))
    if (points.length === 0) throw new Error('값이 없음')
    return points
  }),
  collect([{ name: '소 전염병', key: 'cattle', get: getCattle }, { name: '구제역', key: 'fmd', get: getFmd }], ({ get }) => get()),
  collect([{ name: '생산비·유대' }], getEconomy),
  load('news.json', { updated: null, items: [] }),
  load('videos.json', { items: [] }),
  load('history.json', { items: [] }),
  load('disease.json', { parts: {} }),
])

if (news.length > 0) {
  const items = mergeNews(news.flatMap(([, list]) => list), oldNews.items, today, NEWS_KEEP_DAYS)
  await save('news.json', { updated: today, items })
  console.log(`동향 기사 ${items.length}건 (${today})`)
} else {
  await save('news.json', oldNews)
  console.warn('기사를 하나도 못 받아서 전에 모은 것을 그대로 씁니다.')
}

const freshVideos = Object.fromEntries(videos.map(([i, list]) => [YOUTUBE_CHANNELS[i].id, list]))
const videoItems = YOUTUBE_CHANNELS.flatMap(({ id }) => {
  const old = (oldVideos.items ?? []).filter((v) => v.channel === id)
  return mergeVideos((freshVideos[id] ?? []).map((v) => ({ ...v, channel: id })), old, VIDEO_KEEP)
})
await save('videos.json', { items: videoItems })
console.log(`영상 ${videoItems.length}개`)

if (overseas.length > 0) await save('overseas.json', { updated: today, items: overseas.flatMap(([, list]) => list) })

// 못 받은 지표는 전에 받은 값을 날짜와 함께 그대로 둔다
const points = Object.fromEntries(market.map(([i, list]) => [MARKET_KEYS[i], list]))
const history = MARKET_KEYS.flatMap((key) => {
  const grain = key === 'corn' || key === 'soymeal'
  const list = grain ? points[key] && points.fx && toWonPerKg(points[key], points.fx) : points[key]
  return list?.length ? { key, points: pack(list) } : oldHistory.items.find((m) => m.key === key) ?? []
})
await writeFile(join(dir, 'history.json'), JSON.stringify({ updated: today, items: history }))
console.log(`지표 ${history.length}개`)

if (economy.length > 0) await save('economy.json', { updated: today, ...economy[0][1][0] })

// 못 받은 쪽은 전에 받은 것을 그 날짜와 함께 그대로 둔다
const parts = { ...oldDisease.parts }
for (const [i, rows] of disease) parts[['cattle', 'fmd'][i]] = { updated: today, items: groupCases(rows, today) }
await save('disease.json', { parts })
console.log(`발생 지역 ${Object.values(parts).reduce((sum, p) => sum + p.items.length, 0)}곳`)

// 전부 실패하면 자동 갱신이 실패로 표시되게 한다. 사이트를 켜거나 만드는 일은 막지 않는다.
if (process.env.DATA_DIR && (news.length === 0 || videos.length === 0)) process.exitCode = 1
