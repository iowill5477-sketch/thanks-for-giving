// 홀로그램 소: 9과목과 바깥 환경을 상·중·하로 매기고, 그 평균으로 표정을 정한다.
// 등급은 매일 아침 에이전트가 기사와 통계를 읽고 매긴 추정이다(brief.json의 cow).
// at은 소 몸에서 그 과목을 가리키는 자리(앞쪽 x, 위 y, 옆 z), side는 이름표를 놓는 쪽
export const SUBJECTS = [
  { name: '경영', side: 'left', at: [-0.25, 0.66, 0] },
  { name: '번식생리', side: 'left', at: [-1.02, 0.45, 0.22] },
  { name: '분뇨', side: 'left', at: [-1.3, -0.1, 0] },
  { name: '영양사양', side: 'left', at: [-0.15, 0.1, 0.46] },
  { name: '가축생산', side: 'left', at: [-0.45, -0.32, 0.18] },
  { name: '유전육종', side: 'right', at: [1.1, 1.03, 0] },
  { name: '사료', side: 'right', at: [1.7, 0.4, 0.14] },
  { name: '위생방역', side: 'right', at: [0.62, 0.15, 0.38] },
  { name: '초지', side: 'right', at: [0.57, -0.9, 0.26] },
]
export const OUTSIDE = ['곡물·환율', '유대', '계절·생산량', '시장·수입']
export const ITEMS = [...SUBJECTS.map((s) => s.name), ...OUTSIDE]
export const GRADES = { 상: 1, 중: 0, 하: -1 }
export const TRENDS = { 오름: '▲ 나아지는 중', 그대로: '― 그대로', 내림: '▼ 나빠지는 중' }
export const COW_LIMITS = { reason: 120, summary: 120 }
const KEEP_DAYS = 400 // 한 해에 한 번 나오는 통계도 근거로 쓴다

export const MOODS = {
  smile: { name: '웃는 소', ease: '벌기 쉬운 때' },
  calm: { name: '무표정한 소', ease: '벌기가 쉽지도 어렵지도 않은 때' },
  cry: { name: '우는 소', ease: '벌기 어려운 때' },
}

export function checkCow(raw, today) {
  const problems = []
  const fair = (s, max) => typeof s === 'string' && /[가-힣]/.test(s) && s.length <= max && !/[<>]/.test(s)
  const items = ITEMS.flatMap((name) => {
    const found = (Array.isArray(raw?.items) ? raw.items : []).filter((v) => v?.name === name)
    const v = found[0]
    const why = !v ? '평가가 없음'
      : found.length > 1 ? '평가가 두 번 있음'
      : !Object.hasOwn(GRADES, v.grade) ? '등급이 상·중·하가 아님'
      : !Object.hasOwn(TRENDS, v.trend) ? '흐름이 오름·그대로·내림이 아님'
      : !fair(v.reason, COW_LIMITS.reason) ? `이유가 한국어 ${COW_LIMITS.reason}자 이내가 아님`
      : typeof v.link !== 'string' || !/^https:\/\/[^\s"'<>]+$/.test(v.link) ? '링크가 https 주소가 아님'
      : typeof v.source !== 'string' || !v.source.trim() || v.source.length > 30 ? '출처가 없음'
      : !/^\d{4}-\d{2}-\d{2}$/.test(v.date ?? '') || !(Date.parse(v.date) <= Date.parse(today)) ? '날짜가 이상함'
      : Date.parse(today) - Date.parse(v.date) > KEEP_DAYS * 86400000 ? `${KEEP_DAYS}일 넘은 근거`
      : ''
    if (why) problems.push(`소 평가 ${name}: ${why}`)
    return why ? [] : [v]
  })
  const summary = fair(raw?.summary, COW_LIMITS.summary) ? raw.summary : ''
  if (!summary) problems.push(`소 평가 한 줄 요약이 한국어 ${COW_LIMITS.summary}자 이내가 아님`)
  return { items, summary, problems }
}

// 상 +1, 중 0, 하 -1의 평균이 0.25 이상이면 웃고 -0.25 이하면 운다. 평가가 열 개는 있어야 표정을 정한다
export function moodOf(items) {
  if (items.length < 10) return null
  const mean = items.reduce((sum, v) => sum + GRADES[v.grade], 0) / items.length
  return { mean, key: mean >= 0.25 ? 'smile' : mean <= -0.25 ? 'cry' : 'calm' }
}
