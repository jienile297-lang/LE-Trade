// Chinese item names: the game's client is Chinese-localised (over the French install), but the market panel that the
// client draws matches its own English name list against our /api/trade/data/items, so a Chinese name never resolves
// and the search never leaves the client. This table (and the two virtual rows added in api/trade.ts) gives it a
// Chinese name to match and a query the server can resolve back to the English one.
//
// Source: web/src/cn/names.json (the same table the web UI uses), copied to src/data/cn-names.json.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { DATA_DIR } from '../paths.ts'

/** English name → Chinese name, both the base types and the uniques we know. */
export const CN_NAMES: Record<string, string> = (() => {
  try {
    return JSON.parse(readFileSync(join(DATA_DIR, 'cn-names.json'), 'utf8')) as Record<string, string>
  } catch {
    // A missing table only costs the Chinese search: everything else keeps working.
    return {}
  }
})()

/** Chinese name → English names, for resolving a Chinese query back. A Chinese name is not always unique (the game
 *  reuses a few), so the value is a list. */
export const byChinese = (() => {
  const map = new Map<string, string[]>()
  for (const [en, zh] of Object.entries(CN_NAMES)) {
    const list = map.get(zh)
    if (list) list.push(en)
    else map.set(zh, [en])
  }
  return map
})()
