// 신문사 기사와 유튜브 새 영상 목록을 받아 public/data에 모은다.
// 사이트를 켜거나 만들 때, 그리고 깃허브에서 매일 아침 자동으로 돈다(이때는 DATA_DIR로 저장할 곳을 받는다).
// 못 받은 곳이 있어도 전에 모은 것은 그대로 둔다.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { NEWS_KEEP_DAYS, NEWS_SOURCES, VIDEO_KEEP, YOUTUBE_CHANNELS } from '../src/config/media.js'
import { koreanDate, mergeNews, parseFeed } from '../src/config/news.js'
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

async function getXml(url, format) {
  const res = await fetch(url, { signal: AbortSignal.timeout(12000) })
  if (!res.ok) throw new Error(`응답 ${res.status}`)
  const xml = await res.text()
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

const [news, videos, oldNews, oldVideos] = await Promise.all([
  collect(NEWS_SOURCES, async ({ name, url }) => parseFeed(await getXml(url, /<rss|<rdf/i), name)),
  collect(YOUTUBE_CHANNELS, async ({ id }) => parseVideos(await getXml(videoFeedUrl(id), /<feed/i), VIDEO_KEEP)),
  load('news.json', { updated: null, items: [] }),
  load('videos.json', { items: [] }),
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

// 전부 실패하면 자동 갱신이 실패로 표시되게 한다. 사이트를 켜거나 만드는 일은 막지 않는다.
if (process.env.DATA_DIR && (news.length === 0 || videos.length === 0)) process.exitCode = 1
