// 아침 요약(brief.json)이 규칙에 맞는지 본다. 틀린 곳이 있으면 알려 주고 실패로 끝낸다.
// 쓰는 법: node scripts/check-brief.mjs site/data/brief.json
import { readFile } from 'node:fs/promises'
import { checkBrief } from '../src/config/brief.js'
import { koreanDate } from '../src/config/news.js'

const today = koreanDate(new Date().toISOString())
const { problems, card, overseas, korean } = checkBrief(JSON.parse(await readFile(process.argv[2], 'utf8')), today)
problems.forEach((p) => console.log(`고칠 것 - ${p}`))
console.log(`카드 ${card ? '있음' : '없음'}, 해외 ${overseas.length}건, 국내 ${korean.length}건`)
if (problems.length > 0) process.exitCode = 1
