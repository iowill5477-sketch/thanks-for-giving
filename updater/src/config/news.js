// 기사 목록을 읽고 고르는 규칙. 화면에는 제목·신문사·날짜·원문 링크만 쓴다.

export const NEWS_CATEGORIES = ['원유·쿼터', '사료', '질병·방역', '낙농 소식']

const DAIRY = /낙농|젖소|착유|우유|우윳값|집유|유가공|유업체/
const FEED = /배합사료|사료값|사료\s?가격|조사료|건초/
const DISEASE = /구제역|럼피스킨|유방염|브루셀라|소\s?결핵/
// 다른 가축만 다룬 기사
const OTHER = /종돈|양돈|돼지|모돈|가금|오리|염소/
const MILK_PRICE = /쿼터|원유|우윳값|우유\s?가격|집유|차등가격/

// 제목만 보고 분류한다. 낙농가와 상관없는 기사는 null.
export function categorize(title) {
  if (OTHER.test(title) && !DAIRY.test(title)) return null
  if (DISEASE.test(title)) return '질병·방역'
  if (FEED.test(title)) return '사료'
  if (!DAIRY.test(title)) return null // "원유"만 있으면 석유 기사일 수 있다
  return MILK_PRICE.test(title) ? '원유·쿼터' : '낙농 소식'
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

function clean(text) {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#(x?)([0-9a-f]+);/gi, (_, hex, n) => String.fromCodePoint(parseInt(n, hex ? 16 : 10)))
    .replace(/&(amp|lt|gt|quot|apos|nbsp);/g, (_, n) => ENTITIES[n])
    .replace(/\s+/g, ' ')
    .trim()
}

export function field(item, name) {
  const m = item.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`))
  return m ? clean(m[1]) : ''
}

// 시간대 표시가 없는 날짜는 한국 시간으로 읽고, 한국 날짜(YYYY-MM-DD)로 돌려준다
export function koreanDate(text) {
  const plain = text.match(/^(\d{4}-\d{2}-\d{2})(?: \d{2}:\d{2}(?::\d{2})?)?$/)
  if (plain) return plain[1]
  const time = Date.parse(text)
  if (Number.isNaN(time)) return null
  return new Date(time + 9 * 3600 * 1000).toISOString().slice(0, 10)
}

export function parseFeed(xml, source) {
  return [...xml.matchAll(/<item[\s>][\s\S]*?<\/item>/g)].flatMap(([item]) => {
    const title = field(item, 'title')
    const link = field(item, 'link')
    const date = koreanDate(field(item, 'pubDate') || field(item, 'dc:date'))
    const category = categorize(title)
    if (!category || !date || !/^https?:\/\//.test(link)) return []
    return [{ title, link, date, source, category }]
  })
}

// 새 기사와 전에 모은 기사를 합친다. 같은 링크·같은 제목은 한 번만, 최신순.
export function mergeNews(fresh, old, today, keepDays) {
  const oldest = new Date(Date.parse(today) - keepDays * 86400000).toISOString().slice(0, 10)
  const seen = new Set()
  return [...fresh, ...old]
    .filter((n) => {
      if (n.date < oldest || seen.has(n.link) || seen.has(n.title)) return false
      seen.add(n.link).add(n.title)
      return true
    })
    .sort((a, b) => b.date.localeCompare(a.date))
}
