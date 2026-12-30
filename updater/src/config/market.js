// 환율·국제 곡물값·유제품 가격지수. 모두 공개 통계이고, 계산은 여기서만 한다.
// points는 [{ date: 'YYYY-MM-DD', value }] 오래된 순. 월평균 자료는 그 달 1일로 적는다.

const FRED = 'https://fred.stlouisfed.org/graph/fredgraph.csv?id='
export const MARKET_URLS = {
  fx: (from) => `https://api.frankfurter.dev/v1/${from}..?base=USD&symbols=KRW`,
  corn: (from) => `${FRED}PMAIZMTUSDM&cosd=${from}`,
  soymeal: (from) => `${FRED}PSMEAUSDM&cosd=${from}`,
  dairy: () => 'https://www.fao.org/media/docs/worldfoodsituationlibraries/wfs-library/food_price_indices_data.csv',
}

const valid = (p) => /^\d{4}-\d{2}-\d{2}$/.test(p.date) && Number.isFinite(p.value) && p.value > 0
const sorted = (points) => points.filter(valid).sort((a, b) => a.date.localeCompare(b.date))

export const parseFx = (text) =>
  sorted(Object.entries(JSON.parse(text).rates ?? {}).map(([date, r]) => ({ date, value: r.KRW })))

export const parseFred = (text) =>
  sorted(text.trim().split(/\r?\n/).slice(1).map((line) => {
    const [date, value] = line.split(',')
    return { date, value: Number(value) }
  }))

// 표의 칸 이름에서 Dairy를 찾아 읽는다
export function parseFao(text) {
  const rows = text.split(/\r?\n/).map((line) => line.split(','))
  const head = rows.find((r) => r[0] === 'Date')
  const col = head ? head.indexOf('Dairy') : -1
  if (col < 0) return []
  return sorted(rows.map((r) => ({ date: `${r[0]}-01`, value: Number(r[col]) })))
}

// 달러/톤 월평균을 그 달 평균 환율로 원/kg로 바꾼다. 환율이 없는 달은 뺀다.
export function toWonPerKg(points, fx) {
  return points.flatMap(({ date, value }) => {
    const month = fx.filter((p) => p.date.slice(0, 7) === date.slice(0, 7))
    if (month.length === 0) return []
    const rate = month.reduce((sum, p) => sum + p.value, 0) / month.length
    return [{ date, value: (value * rate) / 1000 }]
  })
}

export function monthsBefore(date, n) {
  const [y, m, d] = date.split('-').map(Number)
  const last = new Date(Date.UTC(y, m - n, 0)).getUTCDate()
  return new Date(Date.UTC(y, m - 1 - n, Math.min(d, last))).toISOString().slice(0, 10)
}

export const HISTORY_MONTHS = 122
const INFO = {
  fx: { name: '원/달러 환율', short: '환율', unit: '원', digits: 0, daily: true, source: '유럽중앙은행' },
  corn: { name: '옥수수 국제값', short: '옥수수', unit: '원/kg', digits: 0, source: 'IMF·FRED' },
  soymeal: { name: '대두박 국제값', short: '대두박', unit: '원/kg', digits: 0, source: 'IMF·FRED' },
  dairy: { name: '세계 유제품 가격지수', short: '유제품', unit: '', digits: 1, source: 'FAO' },
}
export const MARKET_KEYS = Object.keys(INFO)
export const infoOf = (key) => INFO[key]

// 저장은 [날짜, 값] 짝으로 짧게 한다
export const pack = (points) => points.map((p) => [p.date, Math.round(p.value * 10) / 10])
export const unpack = (pairs) => (pairs ?? []).map(([date, value]) => ({ date, value }))

// months 0은 1주일. 월평균 자료는 점이 3개보다 적은 기간을 고를 수 없다.
export const PERIODS = [
  { label: '1주', months: 0 }, { label: '1개월', months: 1 }, { label: '3개월', months: 3 }, { label: '6개월', months: 6 },
  { label: '1년', months: 12 }, { label: '5년', months: 60 }, { label: '10년', months: 120 },
]
export const canUse = (key, period) => INFO[key].daily || period.months >= 3

const startOf = (date, months) =>
  months ? monthsBefore(date, months) : new Date(Date.parse(date) - 7 * 86400000).toISOString().slice(0, 10)

// 끝나는 자리(end)에서 기간만큼 앞을 자른다
export function windowOf(points, months, end = points.length - 1) {
  if (points.length === 0) return []
  const from = startOf(points[end].date, months)
  return points.slice(0, end + 1).filter((p) => p.date >= from)
}
// 기간을 온전히 채울 수 있는 가장 이른 끝자리
export function firstEnd(points, months) {
  const i = points.findIndex((p) => startOf(p.date, months) >= points[0].date)
  return i < 0 ? points.length - 1 : i
}

export const change = (points) =>
  points.length < 2 ? null : Math.round((points.at(-1).value / points[0].value - 1) * 1000) / 10

// 세로축 눈금: 1·2·5 단위로 떨어지는 값 3~5개
export function ticks(min, max) {
  const span = max - min || Math.abs(max) * 0.02 || 1
  const base = 10 ** Math.floor(Math.log10(span / 3))
  const step = [1, 2, 5, 10].map((n) => n * base).find((s) => span / s <= 4)
  const from = Math.floor(min / step)
  const to = Math.max(Math.ceil(max / step), from + 1)
  return Array.from({ length: to - from + 1 }, (_, i) => Number(((from + i) * step).toPrecision(12)))
}

export const formatValue = (value, digits) =>
  value.toLocaleString('ko-KR', { minimumFractionDigits: digits, maximumFractionDigits: digits })
export const formatPct = (n) => (n === null ? '자료 없음' : n === 0 ? '그대로' : `${n > 0 ? '▲' : '▼'} ${Math.abs(n).toFixed(1)}%`)
export const formatDate = (date, daily) =>
  `${date.slice(0, 4)}년 ${Number(date.slice(5, 7))}월 ${daily ? `${Number(date.slice(8))}일` : '평균'}`
