// 기사 목록을 읽고 고르는 규칙. 화면에는 제목·신문사·날짜·원문 링크만 쓴다.

export const NEWS_CATEGORIES = ['질병·방역', '사료', '원유·쿼터', '정책·시장']

const DAIRY = /낙농|젖소|착유|우유|우윳값|집유|유가공|유업체|유제품|치즈/
const FEED = /배합사료|사료\s?값|사룟값|사료\s?가격|조사료|풀사료|건초|사일리지|곡물\s?(값|가격)/
const DISEASE = /구제역|럼피스킨|유방염|브루셀라|소\s?결핵/
// 다른 가축만 다룬 기사
const OTHER = /종돈|양돈|돼지|모돈|가금|오리|염소|산란계|양계|육계|계란/
// 행사·기부 같은 홍보성 기사
const PROMO = /장학금|성금|기탁|기부|나눔|봉사|\[동정\]|골든벨|술자리|체험\s?행사/
const MILK_PRICE = /쿼터|원유|우윳값|우유\s?가격|집유|차등가격/

// 제목만 보고 분류한다. 낙농가와 상관없는 기사는 null.
export function categorize(title) {
  if (OTHER.test(title) && !DAIRY.test(title)) return null
  if (PROMO.test(title)) return null
  if (DISEASE.test(title)) return '질병·방역'
  if (FEED.test(title)) return '사료'
  if (!DAIRY.test(title)) return null // "원유"만 있으면 석유 기사일 수 있다
  return MILK_PRICE.test(title) ? '원유·쿼터' : '정책·시장'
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

// 해외 매체는 분류하지 않고 최근 것만 모은다. 날짜가 없는 매체도 있어 빈칸으로 둔다.
export function parseOverseas(xml, source, max = 25) {
  return [...xml.matchAll(/<item[\s>][\s\S]*?<\/item>/g)].slice(0, max).flatMap(([item]) => {
    const link = field(item, 'link').replace(/[?&]utm_[^#]*$/, '')
    const title = field(item, 'title')
    if (!title || !/^https:\/\//.test(link)) return []
    return [{ title, link, date: koreanDate(field(item, 'pubDate') || field(item, 'dc:date')), source }]
  })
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

// 카드에 보여 줄 말. 앞쪽 기사 제목에 많이 나온 순서로 고른다.
const KEYWORDS = [
  '구제역', '럼피스킨', '백신', '유방염', '브루셀라', '결핵', '방역', '배합사료', '조사료', '곡물', '환율', '사료가격',
  '원유', '쿼터', '음용유', '가공유', '차등가격', '우윳값', '서울우유', '낙농진흥회', '유제품', '치즈', '식물성 음료', '수입', '관세', '직불금', '예산',
]
export function keywordsOf(items, max = 3) {
  return KEYWORDS.map((word) => [word, items.filter((n) => n.title.includes(word)).length])
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, max)
    .map(([word]) => word)
}

// 같은 질병 기사는 가장 새 기사 하나로 묶는다. 최신순으로 받은 목록의 순서를 지킨다.
export function groupStories(items) {
  const groups = []
  for (const n of items) {
    const event = n.title.match(DISEASE)?.[0]
    const group = event && groups.find((g) => g.event === event)
    if (group) group.more.push(n)
    else groups.push({ ...n, event, more: [] })
  }
  return groups
}

// 신문 기사와 에이전트가 찾은 기사(picked)를 합쳐 분야를 정한다. 예전 분류로 저장된 기사도 다시 나눈다.
export function newsByCategory(items, picked) {
  const links = new Set(picked.map((n) => n.link))
  const all = [
    ...picked.map((n) => ({ ...n, picked: true })),
    ...items.filter((n) => !links.has(n.link)).map((n) => ({ ...n, category: categorize(n.title) })),
  ].sort((a, b) => b.date.localeCompare(a.date))
  return Object.fromEntries(NEWS_CATEGORIES.map((c) => [c, all.filter((n) => n.category === c)]))
}

// 중심 문장: 에이전트가 고른 기사 → 가장 많이 다룬 소식 → 새 기사 차례
export function leadOf(stories) {
  return stories.find((s) => s.picked) ?? [...stories].sort((a, b) => b.more.length - a.more.length)[0] ?? null
}
