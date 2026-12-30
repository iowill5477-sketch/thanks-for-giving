// 동향·유튜브 설정. 채널이나 신문사를 바꿀 때는 이 파일만 고친다.

// 채널 ID는 UC로 시작하는 24자리. mine: true 인 채널은 "한그로 이야기" 칸에 나온다. 주제 분류는 src/config/topics.js에서 한다.
// ad: 제휴·협찬 링크가 있는 채널은 광고 안내 문구를 적는다. 화면에 "광고" 표시가 붙는다.
export const YOUTUBE_CHANNELS = [
  {
    id: 'UCWi1N4aVyDSWaXKrbGB_ahg',
    name: 'best selling',
    mine: true,
    ad: '쿠팡 파트너스 활동으로 수수료를 받는 영상이 있습니다.',
  },
  { id: 'UCJpzMAy9hA5Ts-rdC6lmEVA', name: '낙농신문' },
  { id: 'UCBhnOYsGd-W7ZpzOw5Qy2Fg', name: '한국낙농육우협회' },
  { id: 'UCdjla8dRVVAi7rjYwE6x0uQ', name: '농협젖소개량사업소' },
]

// 신문사가 직접 내보내는 기사 목록(RSS)
export const NEWS_SOURCES = [
  { name: '축산신문', url: 'https://www.chuksannews.co.kr/data/rss/news.xml' },
  { name: '농수축산신문', url: 'https://www.aflnews.co.kr/rss/allArticle.xml' },
  { name: '팜인사이트', url: 'https://www.farminsight.net/rss/allArticle.xml' },
  { name: '축산경제신문', url: 'https://www.chukkyung.co.kr/rss/allArticle.xml' },
  { name: '한국농정신문', url: 'https://www.ikpnews.net/rss/allArticle.xml' },
  { name: '한국농어민신문', url: 'https://www.agrinet.co.kr/rss/allArticle.xml' },
  { name: '데일리벳', url: 'https://www.dailyvet.co.kr/feed' },
  { name: '라이브뉴스', url: 'https://www.livesnews.com/data/rss/news.xml' },
]

// 해외 낙농 매체(RSS). 사이트에는 바로 나오지 않고, 아침 에이전트가 골라 한국어로 풀이할 때 쓴다
export const OVERSEAS_SOURCES = [
  { name: 'DairyReporter', url: 'https://www.dairyreporter.com/arc/outboundfeeds/rss/' },
  { name: 'eDairy News', url: 'https://en.edairynews.com/feed/' },
  { name: 'Dairy Global', url: 'https://www.dairyglobal.net/feed/' },
  { name: 'farmdoc daily', url: 'https://farmdocdaily.illinois.edu/feed' },
]
// 해외 시장 아래에 거는 국제 기관 바로가기
export const WORLD_LINKS = [
  { name: '국제낙농연맹(IDF)', url: 'https://fil-idf.org/' },
  { name: 'GDT 유제품 경매', url: 'https://www.globaldairytrade.info/en/product-results/' },
  { name: 'FAO 식품가격지수', url: 'https://www.fao.org/worldfoodsituation/foodpricesindex/en/' },
]

export const VIDEO_KEEP = 100 // 채널마다 모아 둘 영상 수
export const VIDEO_PAGE_SIZE = 6 // 한 번에 사진으로 보여 줄 영상 수
export const NEWS_KEEP_DAYS = 60
export const NEWS_PAGE_SIZE = 5
