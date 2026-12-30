// 매일 아침 에이전트가 쓰는 요약(public/data/brief.json)을 검사한다.
// 사람이 보지 않고 바로 공개되므로, 규칙에 맞지 않는 항목은 화면과 카드에 쓰지 않는다.
import { NEWS_CATEGORIES } from './news.js'

export const LIMITS = { headline: 34, point: 62, title: 60, note: 160, view: 90 }
export const POINT_LABELS = ['해외', '원유', '사료', '방역', '정책']
const KEEP_DAYS = { overseas: 45, korean: 120 }

const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s ?? '') && !Number.isNaN(Date.parse(s))
const text = (s, max) => typeof s === 'string' && s.trim() !== '' && s.length <= max && !/[<>]/.test(s)
const korean = (s, max) => text(s, max) && /[가-힣]/.test(s)
const link = (s) => typeof s === 'string' && /^https:\/\/[^\s"'<>]+$/.test(s)

export function checkBrief(raw, today) {
  const problems = []
  const pick = (name, list, rule) =>
    (Array.isArray(list) ? list : []).filter((v, i, all) => {
      const why = rule(v ?? {}) || (all.findIndex((o) => o?.link === v.link) !== i && '같은 링크가 두 번')
      if (why) problems.push(`${name} ${i + 1}번: ${why}`)
      return !why
    })
  const article = (v, days) => {
    if (!link(v.link)) return '링크가 https 주소가 아님'
    if (!text(v.source, 30)) return '출처가 없음'
    if (!isDate(v.date) || v.date > today) return '날짜가 이상함'
    if (Date.parse(today) - Date.parse(v.date) > days * 86400000) return `${days}일 넘은 기사`
    return ''
  }

  const ok = isDate(raw?.date) && raw.date <= today && korean(raw.headline, LIMITS.headline)
  if (!ok) problems.push(`머리말: 날짜가 이상하거나 제목이 없거나 ${LIMITS.headline}자를 넘음`)
  const points = pick('핵심', raw?.points, (v) => {
    if (!POINT_LABELS.includes(v.label)) return `이름은 ${POINT_LABELS.join('·')} 가운데 하나`
    if (!korean(v.text, LIMITS.point)) return `한국어 ${LIMITS.point}자 이내가 아님`
    return article(v, KEEP_DAYS.korean)
  }).slice(0, 4)
  if (points.length < 3) problems.push('핵심이 3개보다 적음')
  const overseas = pick('해외', raw?.overseas, (v) => {
    if (!korean(v.title, LIMITS.title)) return `제목이 한국어 ${LIMITS.title}자 이내가 아님`
    if (!korean(v.note, LIMITS.note)) return `내용이 한국어 ${LIMITS.note}자 이내가 아님`
    if (!korean(v.view, LIMITS.view)) return `읽는 법이 한국어 ${LIMITS.view}자 이내가 아님`
    return article(v, KEEP_DAYS.overseas)
  }).sort((a, b) => b.date.localeCompare(a.date))
  const domestic = pick('국내', raw?.korean, (v) => {
    if (!NEWS_CATEGORIES.includes(v.category)) return '분야 이름이 틀림'
    if (!korean(v.title, 120)) return '제목이 이상함'
    return article(v, KEEP_DAYS.korean)
  })
  // 머리말이나 핵심이 모자라면 추세 카드는 만들지 않고 기사 목록만 쓴다
  const card = ok && points.length >= 3 ? { date: raw.date, headline: raw.headline, points } : null
  return { card, overseas, korean: domestic, problems }
}
