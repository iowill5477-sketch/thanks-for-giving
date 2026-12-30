// 유튜브 채널의 새 영상 목록(RSS)을 읽는 규칙. 화면에는 사진·제목·날짜만 쓴다.
import { field, koreanDate } from './news.js'

export const videoFeedUrl = (channelId) => `https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`

export function parseVideos(xml, keep) {
  return [...xml.matchAll(/<entry[\s>][\s\S]*?<\/entry>/g)]
    .flatMap(([entry]) => {
      const id = field(entry, 'yt:videoId')
      const title = field(entry, 'title').replace(/\s*#shorts\s*$/i, '')
      const date = koreanDate(field(entry, 'published'))
      return /^[\w-]{11}$/.test(id) && title && date ? [{ id, title, date }] : []
    })
    .slice(0, keep)
}

// 새로 받은 목록에 전에 모은 영상을 이어 붙인다. 유튜브는 최근 것만 주므로 지난 영상은 모아 둔 것을 쓴다.
// 새 목록이 다루는 기간인데 거기에 없는 영상은 지워진 것으로 보고 뺀다.
export function mergeVideos(fresh, old, keep) {
  if (fresh.length === 0) return old
  const ids = new Set(fresh.map((v) => v.id))
  const oldest = fresh.reduce((min, v) => (v.date < min ? v.date : min), fresh[0].date)
  return [...fresh, ...old.filter((v) => !ids.has(v.id) && v.date < oldest)].slice(0, keep)
}
