// Market news comes from the server's events.json: the headline arrives already filled in ("Patch notes:
// Mageblood is getting nerfed, holders are dumping it"), so the Chinese is matched on the shape of the
// line and the item's name is put back in Chinese.
import { cnName } from './data'
import { BI_MODE, ZH_MODE } from './lang'

/** The kind of event, as the news strip prints it. */
const LABELS: [string, string][] = [
  ['Nerf', '削弱'],
  ['Build spike', '热门构筑'],
  ['Skill spike', '技能热潮'],
  ['Supply flood', '供给洪水'],
  ['Meta shift', '环境变化'],
]

/** One rule per headline in events.json; $1 is the item the news is about. */
const RULES: [RegExp, string][] = [
  [/^Patch notes: (.+) is getting nerfed, holders are dumping it$/, '补丁说明：$1 被削弱，持有者正在抛售'],
  [/^GGG announces changes to (.+): prices are falling$/, 'GGG 公布了 $1 的改动：价格在下跌'],
  [/^A popular streamer's build uses (.+): everyone wants one$/, '某位热门主播的构筑用了 $1：人人都在找'],
  [/^(.+) builds are all over the forums$/, '论坛上到处都是 $1 的构筑'],
  [/^A league starter guide recommends (.+): demand is surging$/, '一篇赛季起始攻略推荐了 $1：需求在暴涨'],
  [/^(.+) is the build of the week$/, '$1 是本周的主流构筑'],
  [/^A new (.+) setup clears everything: the gem is in demand$/, '新的 $1 组合能清空一切：技能石供不应求'],
  [/^A farming strategy drops (.+) by the dozen: the market is flooded$/, '有一种刷法能成打地掉 $1：市场被灌满了'],
  [/^Everyone is running the content that drops (.+)$/, '所有人都在刷掉 $1 的内容'],
  [/^(.+) builds are the meta this week: gear for them sells fast$/, '本周 $1 的构筑是主流：配套装备卖得很快'],
  [/^Top racers switched to (.+) builds$/, '顶尖玩家都换成了 $1 的构筑'],
]

/** 中文[ENGLISH] in the bilingual mode, the bare Chinese in 纯中文, the original in English. */
function shape(zh: string, en: string): string {
  return BI_MODE ? `${zh}[${en.toUpperCase()}]` : zh
}

export function eventLabel(en: string): string {
  if (!ZH_MODE) return en
  const hit = LABELS.find(([k]) => k === en)
  return hit ? shape(hit[1], en) : en
}

export function eventHeadline(en: string): string {
  if (!ZH_MODE) return en
  for (const [re, tpl] of RULES) {
    const m = re.exec(en)
    if (!m) continue
    // the game's own Chinese for the item, so the line reads as one sentence
    return shape(tpl.replace(/\$1/g, cnName(m[1])), en)
  }
  return en
}
