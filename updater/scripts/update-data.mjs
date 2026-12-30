// 신문사 기사와 유튜브 새 영상 목록을 받아 public/data에 모은다.
// 사이트를 켜거나 만들 때, 그리고 깃허브에서 매일 아침 자동으로 돈다(이때는 DATA_DIR로 저장할 곳을 받는다).
// 못 받은 곳이 있어도 전에 모은 것은 그대로 둔다.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { MARKET_KEYS, MARKET_URLS, indicator, monthsBefore, parseFao, parseFred, parseFx, toWonPerKg } from '../src/config/market.js'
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

async function getText(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(20000) })
  if (!res.ok) throw new Error(`응답 ${res.status}`)
  return res.text()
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

const RSS = /<rss|<rdf/i
const from = monthsBefore(today, 15)
const PARSE = { fx: parseFx, corn: parseFred, soymeal: parseFred, dairy: parseFao }
const [news, videos, overseas, market, oldNews, oldVideos, oldMarket] = await Promise.all([
  collect(NEWS_SOURCES, async ({ name, url }) => parseFeed(await getXml(url, RSS), name)),
  collect(YOUTUBE_CHANNELS, async ({ id }) => parseVideos(await getXml(videoFeedUrl(id), /<feed/i), VIDEO_KEEP)),
  collect(OVERSEAS_SOURCES, async ({ name, url }) => parseOverseas(await getXml(url, RSS), name)),
  collect(MARKET_KEYS.map((key) => ({ name: key, key })), async ({ key }) => {
    const points = PARSE[key](await getText(MARKET_URLS[key](from)))
    if (points.length === 0) throw new Error('값이 없음')
    return points
  }),
  load('news.json', { updated: null, items: [] }),
  load('videos.json', { items: [] }),
  load('market.json', { items: [] }),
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
const marketItems = MARKET_KEYS.flatMap((key) => {
  const old = oldMarket.items.find((m) => m.key === key)
  const grain = key === 'corn' || key === 'soymeal'
  const list = grain ? points[key] && points.fx && toWonPerKg(points[key], points.fx) : points[key]
  return (list && indicator(key, list)) ?? old ?? []
})
await save('market.json', { updated: today, items: marketItems })
console.log(`지표 ${marketItems.length}개`)

// 전부 실패하면 자동 갱신이 실패로 표시되게 한다. 사이트를 켜거나 만드는 일은 막지 않는다.
if (process.env.DATA_DIR && (news.length === 0 || videos.length === 0)) process.exitCode = 1
