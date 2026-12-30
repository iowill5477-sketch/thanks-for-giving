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

const INFO = {
  fx: { name: '원/달러 환율', unit: '원', digits: 0, daily: true, source: '유럽중앙은행' },
  corn: { name: '옥수수 국제값', unit: '원/kg', digits: 0, source: 'IMF·FRED' },
  soymeal: { name: '대두박 국제값', unit: '원/kg', digits: 0, source: 'IMF·FRED' },
  dairy: { name: '세계 유제품 가격지수', unit: '', digits: 1, source: 'FAO' },
}
export const MARKET_KEYS = Object.keys(INFO)

// 가장 최근 값과 한 달 전·1년 전 대비(%), 작은 그림에 쓸 최근 13개월 값
export function indicator(key, points) {
  const last = points.at(-1)
  if (!last) return null
  const at = (n) => {
    const day = monthsBefore(last.date, n)
    const p = points.findLast((x) => x.date <= day)
    // 자료가 비어 있으면 엉뚱한 달과 비교하지 않는다
    return p && p.date >= monthsBefore(day, 1) ? p.value : null
  }
  const pct = (n) => (at(n) === null ? null : Math.round((last.value / at(n) - 1) * 1000) / 10)
  return {
    key,
    ...INFO[key],
    value: last.value,
    date: last.date,
    month: pct(1),
    year: pct(12),
    series: Array.from({ length: 13 }, (_, i) => at(12 - i)).filter((v) => v !== null),
  }
}

export const formatValue = ({ value, digits }) =>
  value.toLocaleString('ko-KR', { minimumFractionDigits: digits, maximumFractionDigits: digits })
export const formatPct = (n) => (n === null ? '자료 없음' : n === 0 ? '그대로' : `${n > 0 ? '▲' : '▼'} ${Math.abs(n).toFixed(1)}%`)
export const formatWhen = ({ date, daily }) =>
  daily ? `${Number(date.slice(5, 7))}월 ${Number(date.slice(8))}일` : `${Number(date.slice(5, 7))}월 평균`
