// 소 전염병 발생 지역. 농장 이름이나 자세한 주소는 저장하지 않고 시·군별 건수만 쓴다.
// 소 전염병은 국가가축방역통합시스템, 구제역은 농식품부 발표에서 받는다.

export const DISEASE_DAYS = 30
export const REGIONS = ['경기', '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주']
export const NATION = '전국'
export const DISEASE_URLS = {
  kahis: 'https://home.kahis.go.kr/home/lkntscrinfo/selectLkntsOccrrncList.do',
  fmdData: 'https://www.mafra.go.kr/FMD-AI2/map/FMD/FMD_data.js',
  fmdBoard: 'https://www.mafra.go.kr/bbs/FMD-AI2/395/artclList.do',
}

// 광역시는 가까운 도에 합친다. 앞에서부터 맞춰 보므로 순서를 바꾸지 않는다.
const PROVINCES = [
  ['경기', /경기|서울(?!우유)|인천/], ['강원', /강원/], ['충북', /충북|충청북도/], ['충남', /충남|충청남도|대전|세종/],
  ['전북', /전북|전라북도/], ['전남', /전남|전라남도/], ['경북', /경북|경상북도|대구/], ['경남', /경남|경상남도|부산|울산/], ['제주', /제주/],
]
// 기사 제목에 도 이름 없이 자주 나오는 시·군. 다른 뜻으로도 쓰이는 이름(예산·장수·진도 등)은 넣지 않는다.
const PLACES = {
  경기: '안성|고양|용인|강화|여주|이천|평택|화성|파주|연천|포천|김포|양주|양평',
  강원: '횡성|홍천|철원|원주|춘천|강릉|평창|양양|인제',
  충북: '청주|충주|진천|괴산|음성군|증평|제천|옥천|보은군',
  충남: '홍성|천안|아산|당진|논산|부여|서산|보령|공주시',
  전북: '정읍|김제|고창|부안|순창|임실|익산|남원|완주',
  전남: '강진|영암|무안|나주|함평|해남|장흥|보성|화순|고흥|순천|곡성|담양|영광군|장성군',
  경북: '예천|안동|영주|상주시|경주|포항|의성|구미|봉화|문경|영천',
  경남: '합천|창녕|함안|산청|거창|양산|밀양|김해|진주|창원|의령',
}

export const provinceOf = (text) => PROVINCES.find(([, re]) => re.test(text))?.[0] ?? null
export const regionOfTitle = (title) =>
  provinceOf(title) ?? Object.entries(PLACES).find(([, names]) => new RegExp(names).test(title))?.[0] ?? null

const strip = (html) => html.replace(/<[^>]*>/g, ' ').replace(/&#?\w+;/g, ' ').replace(/\s+/g, ' ').trim()
const isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s))
export const daysBefore = (date, n) => new Date(Date.parse(date) - n * 86400000).toISOString().slice(0, 10)

// '경기도 양평군 …' → '양평', '대구광역시 북구 …' → '대구'
export function placeOf(address) {
  const [first, second = ''] = address.split(' ')
  if (/광역시|특별시|특별자치시/.test(first) && !/통합/.test(first) && !/군$/.test(second)) return first.slice(0, 2)
  return second.length > 2 ? second.replace(/[시군구]$/, '') : second
}

// 발생 목록 한 쪽. 칸: 병명, 농장명, 소재지, 발생일(진단일), 축종, 두수, 진단기관, 종식일
export function parseKahis(html) {
  const rows = [...html.matchAll(/<tr[^>]*>((?:\s*<td[^>]*class="list_g_line1?"[^>]*>[\s\S]*?<\/td>){8})\s*<\/tr>/g)].flatMap(([, row]) => {
    const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => strip(m[1]))
    const region = provinceOf(cells[2].split(' ')[0])
    const date = cells[3].match(/\(([\d-]+)\)/)?.[1] ?? ''
    if (!region || !isDay(date)) return []
    return [{ disease: cells[0].replace(/병$/, ''), region, place: placeOf(cells[2]), date, count: 1 }]
  })
  const [, total = null, pages = null] = strip(html).match(/전체 : ([\d,]+)건\(\d+쪽\/(\d+)쪽\)/) ?? []
  return { rows, total: total && Number(total.replace(',', '')), pages: pages && Number(pages) }
}

// 농식품부 구제역 지도 자료: 농장마다 한 줄
export const parseFmdData = (text) =>
  [...text.split('/*')[0].matchAll(/\["\d+",\s*"([^"]+)",\s*"(\d{4})\.(\d{2})\.(\d{2})\.?"/g)].flatMap(([, address, y, m, d]) => {
    const region = provinceOf(address.split(' ')[0])
    return region ? [{ disease: '구제역', region, place: placeOf(address), date: `${y}-${m}-${d}`, count: 1 }] : []
  })

// 발표문의 "26년 구제역 발생상황(총 32건): 경기(안성 3, 고양 2), 충북(청주 2)…"
export function parseFmdRelease(html) {
  const text = strip(html)
  const date = text.match(/(\d{4})\.(\d{2})\.(\d{2}) \d{2}:\d{2}/)
  const m = text.match(/(\d) ?(\d) ?년 구제역 발생\s*상황 ?\( ?총 ?(\d+) ?건 ?\) ?: ?((?:[가-힣]+ ?\([^)]*\)[ ,]*)+)/)
  if (!date || !m) return null
  const places = [...m[4].matchAll(/([가-힣]+) ?\(([^)]*)\)/g)].flatMap(([, province, list]) =>
    [...list.matchAll(/([가-힣]+) ?(\d+)/g)].map(([, place, n]) => ({ region: provinceOf(province), place, count: Number(n) })))
  // 적힌 합계와 다르면 잘못 읽은 것이므로 쓰지 않는다
  if (places.some((p) => !p.region) || places.reduce((sum, p) => sum + p.count, 0) !== Number(m[3])) return null
  return { year: `20${m[1]}${m[2]}`, date: date.slice(1, 4).join('-'), places }
}

// 지도 자료에 아직 없는 최근 발생은 발표문의 시·군 합계에서 빼서 찾는다
export function mergeFmd(data, release) {
  if (!release) return data
  const extra = release.places.flatMap(({ region, place, count }) => {
    const known = data.filter((d) => d.date.startsWith(release.year) && d.region === region && d.place === place).length
    return count > known ? [{ disease: '구제역', region, place, date: release.date, count: count - known }] : []
  })
  return [...data, ...extra]
}

// 최근 것만 병·시군별로 묶는다
export function groupCases(rows, today) {
  const from = daysBefore(today, DISEASE_DAYS)
  const groups = new Map()
  for (const r of rows) {
    if (r.date < from || r.date > today) continue
    const key = `${r.disease}|${r.region}|${r.place}`
    const g = groups.get(key)
    if (!g) groups.set(key, { ...r })
    else {
      g.count += r.count
      if (r.date > g.date) g.date = r.date
    }
  }
  return [...groups.values()].sort((a, b) => b.date.localeCompare(a.date) || b.count - a.count)
}

export const LEVELS = [
  { key: 'ok', name: '발생 없음' },
  { key: 'watch', name: '결핵·브루셀라 등' },
  { key: 'warn', name: '럼피스킨' },
  { key: 'danger', name: '구제역' },
]
export const levelOf = (disease) => (disease === '구제역' ? 3 : disease === '럼피스킨' ? 2 : 1)

// 지역마다 가장 심한 병으로 소의 상태를 정한다
export const regionStates = (items) =>
  Object.fromEntries(REGIONS.map((region) => {
    const cases = items.filter((i) => i.region === region)
    const diseases = [...new Set(cases.map((c) => c.disease))]
      .map((name) => {
        const list = cases.filter((c) => c.disease === name)
        return { name, count: list.reduce((sum, c) => sum + c.count, 0), date: list.map((c) => c.date).sort().at(-1), places: list.map((c) => `${c.place} ${c.count}`) }
      })
      .sort((a, b) => levelOf(b.name) - levelOf(a.name) || b.count - a.count)
    return [region, { level: LEVELS[Math.max(0, ...diseases.map((d) => levelOf(d.name)))].key, diseases }]
  }))
