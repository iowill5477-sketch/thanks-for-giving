// 연도별 우유 생산비·유대와 쿼터 가격.
// 생산비·유대는 공식 통계이고, 쿼터 가격은 공식 통계가 없어 언론에 나온 값만 모은 추정이다.

const DAIRY = 'https://www.dairy.or.kr/kor/sub05/'
export const ECONOMY_URLS = {
  cost: `${DAIRY}menu_01_2_4.php`,
  pay: (from, to) => `${DAIRY}menu_01_3_3.php?filter=ST1_${from}_01_${to}_12`,
  milk: (from, to) => `${DAIRY}menu_01_3_1.php?filter=ST1_${from}_01_${to}_12_01_0000_K`,
}

// 우유 생산비(원/L). 국가데이터처(옛 통계청) 축산물생산비조사
export const COST = {
  2006: 493, 2007: 509, 2008: 585, 2009: 614, 2010: 641, 2011: 718, 2012: 784, 2013: 807, 2014: 796, 2015: 762,
  2016: 760, 2017: 767, 2018: 775, 2019: 791, 2020: 809, 2021: 843, 2022: 959, 2023: 1003, 2024: 1018, 2025: 1014,
}
// 유대(원/L)와 평균에 든 달 수. 낙농진흥회 원유수취가격 월별 값을 해마다 평균
export const PAY = {
  2006: [722.2, 12], 2007: [728.4, 12], 2008: [772.1, 12], 2009: [846.5, 12], 2010: [840.3, 12], 2011: [895.4, 12],
  2012: [981.4, 12], 2013: [1022.9, 12], 2014: [1088.1, 12], 2015: [1086.0, 12], 2016: [1082.5, 12], 2017: [1075.1, 12],
  2018: [1075.6, 12], 2019: [1081.4, 12], 2020: [1082.7, 12], 2021: [1093.9, 12], 2022: [1115.6, 12], 2023: [1181.0, 12],
  2024: [1245.6, 12], 2025: [1249.8, 12], 2026: [1250.9, 11],
}
export const COST_SOURCES = [
  { name: '우유 생산비(국가데이터처 축산물생산비조사)', link: ECONOMY_URLS.cost },
  { name: '2024·2025년 생산비 발표 기사', link: 'https://www.chuksannews.co.kr/news/article.html?no=271824' },
  { name: '원유수취가격(낙농진흥회)', link: `${DAIRY}menu_01_3_3.php` },
]

// 쿼터 가격(만원/L). 기사에 적힌 값만 넣는다. 기사가 없는 때는 비워 둔다.
const chuksan = (no) => ({ source: '축산신문', link: `https://www.chuksannews.co.kr/news/article.html?no=${no}` })
const afl = { source: '농수축산신문', link: 'https://www.aflnews.co.kr/news/articleView.html?idxno=308422' }
const dairyNews = { source: '낙농진흥회 누리집에 실린 기사', link: 'https://www.dairy.or.kr/kor/sub01/menu_01.html?pmode=view&table_idx=19711' }
const q = (date, value, from, note) => ({ date, value, note, ...from })
export const QUOTAS = {
  진흥회: [
    q('2014-04', 27, chuksan(91532)), q('2014-11', 37.5, chuksan(91532), '37만~38만원'), q('2015-04', 45, chuksan(93903)),
    q('2017-12', 46.5, chuksan(112637)), q('2018-10', 49, chuksan(131304)), q('2019-10', 52, chuksan(212487)),
    q('2020-10', 66.8, dairyNews), q('2021-06', 70, chuksan(249290), '70만원을 넘음'), q('2022-06', 50, chuksan(249290), '50만원 안팎'),
    q('2023-01', 30, chuksan(252752), '30만원 수준, 거래 안 됨'), q('2024-07', 35, chuksan(261920), '35만원 선, 거래 드묾'),
    q('2024-10', 35.8, afl), q('2025-10', 51.7, afl),
  ],
  서울우유: [
    q('2014-04', 36, chuksan(91532)), q('2014-11', 55, chuksan(91532)), q('2015-04', 65, chuksan(93903)),
    q('2018-10', 78, chuksan(131304)), q('2019-10', 64, chuksan(212487), '그 전에는 70만원 안팎'), q('2021-01', 97, chuksan(238476), '90만원 후반'),
    q('2021-06', 100, chuksan(249290), '100만원 가까이'), q('2022-06', 70, chuksan(249290), '70만원 안팎'), q('2023-01', 58, chuksan(252752)),
    q('2024-07', 65, chuksan(261920), '거래 드묾'), q('2025-11', 75, afl, '2025년 값'),
  ],
}

// 낙농진흥회 통계표 한 장을 줄 목록으로 바꾼다
const cells = (html) => [...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((row) =>
  [...row[1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((c) => c[1].replace(/<[^>]*>|&\w+;/g, ' ').replace(/\s+/g, ' ').trim()))
const number = (s) => Number((s ?? '').replace(/,/g, '') || NaN)

export function parseCost(html) {
  return Object.fromEntries(cells(html).filter((r) => /^20\d\d$/.test(r[0])).map((r) => [r[0], number(r[3])]).filter(([, v]) => v > 300 && v < 5000))
}
// 가로로 달이 늘어선 표에서 한 줄을 { '2026-10': 값 }으로 읽는다
export function parseMonths(html, name) {
  const [head, ...rows] = cells(html)
  const row = rows.find((r) => r[0] === name)
  if (!head || !row) return {}
  return Object.fromEntries(head.map((h, i) => [h.match(/(20\d\d)년 (\d\d)월/), number(row[i])])
    .filter(([m, v]) => m && v > 0).map(([m, v]) => [`${m[1]}-${m[2]}`, v]))
}
export function yearMeans(months) {
  const by = Map.groupBy(Object.entries(months), ([month]) => month.slice(0, 4))
  return Object.fromEntries([...by].map(([year, list]) => [year, [Math.round((list.reduce((s, [, v]) => s + v, 0) / list.length) * 10) / 10, list.length]]))
}

// 적어 둔 값에 매일 받은 새 값을 덮어 연도별로 늘어놓는다. 없는 값은 null
export function economyYears(fresh = {}) {
  const cost = { ...COST, ...fresh.cost }
  const pay = { ...PAY, ...fresh.pay }
  return [...new Set([...Object.keys(cost), ...Object.keys(pay)])].sort().map((year) => {
    const both = cost[year] && pay[year]?.[1] === 12
    return { year, cost: cost[year] ?? null, pay: pay[year]?.[0] ?? null, months: pay[year]?.[1] ?? 0, left: both ? Math.round(pay[year][0] - cost[year]) : null }
  })
}
// 1리터에 남는 돈이 그 앞 10년 평균과 견주어 어떤지
export function marginNow(years) {
  const full = years.filter((y) => y.left !== null)
  const now = full.at(-1)
  const before = full.slice(-11, -1)
  const usual = Math.round(before.reduce((s, y) => s + y.left, 0) / before.length)
  const percent = Math.round((now.left / usual - 1) * 100)
  return { year: now.year, left: now.left, usual, percent, level: percent >= 10 ? '많고' : percent <= -10 ? '적고' : '비슷하고' }
}
