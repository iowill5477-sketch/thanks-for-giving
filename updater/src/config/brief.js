// 매일 아침 에이전트가 쓰는 요약(public/data/brief.json)을 검사한다.
// 사람이 보지 않고 바로 공개되므로, 규칙에 맞지 않는 항목은 화면에 쓰지 않는다.
import { checkCow } from './cow.js'
import { NATION, REGIONS } from './disease.js'
import { NEWS_CATEGORIES } from './news.js'

export const LIMITS = { title: 60, note: 160, view: 90 }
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

  if (!isDate(raw?.date) || raw.date > today) problems.push('쓴 날짜가 이상함')
  const overseas = pick('해외', raw?.overseas, (v) => {
    if (!korean(v.title, LIMITS.title)) return `제목이 한국어 ${LIMITS.title}자 이내가 아님`
    if (!korean(v.note, LIMITS.note)) return `내용이 한국어 ${LIMITS.note}자 이내가 아님`
    if (!korean(v.view, LIMITS.view)) return `읽는 법이 한국어 ${LIMITS.view}자 이내가 아님`
    return article(v, KEEP_DAYS.overseas)
  }).sort((a, b) => b.date.localeCompare(a.date))
  const domestic = pick('국내', raw?.korean, (v) => {
    if (!NEWS_CATEGORIES.includes(v.category)) return '분야 이름이 틀림'
    if (!korean(v.title, 120)) return '제목이 이상함'
    if (!korean(v.note, LIMITS.note)) return `내용이 한국어 ${LIMITS.note}자 이내가 아님`
    if (v.region !== undefined && ![...REGIONS, NATION].includes(v.region)) return '지역 이름이 틀림'
    return article(v, KEEP_DAYS.korean)
  })
  const cow = checkCow(raw?.cow, today)
  return { overseas, korean: domestic, cow, problems: [...problems, ...cow.problems] }
}
