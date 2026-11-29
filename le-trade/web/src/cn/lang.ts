// Which language the UI shows. Kept in localStorage so it survives a reload, and exported as a ref so
// the Vue components that draw their own labels (ItemPopup, NavTabs) can follow a change immediately.
//
//   pure  纯中文: 搜索物品            / +30 力量                    (no English anywhere)
//   bi    中英双语: 搜索物品[SEARCH LISTED ITEMS] / +30 力量 / +30 TO STRENGTH
//   en    the original page, exactly as LE.trade ships it (nothing is translated at all)
import { ref } from 'vue'

export type Lang = 'pure' | 'bi' | 'en'

const KEY = 'le-trade-lang'

/** The three modes, in the order the switch shows them. */
export const MODES: Lang[] = ['en', 'bi', 'pure']

export const LABEL: Record<Lang, string> = { en: 'EN', bi: '中英', pure: '纯中' }
const TITLE_ZH: Record<Lang, string> = {
  en: '英文：完全保持原版页面',
  bi: '中英双语：中文在上，英文原词放在括号里',
  pure: '纯中文：只显示中文，不出现英文',
}
const TITLE_EN: Record<Lang, string> = {
  en: 'English, the original page',
  bi: 'Bilingual: Chinese on top, the English word in brackets',
  pure: 'Chinese only, no English anywhere',
}
/** The short hint the Wealth page prints next to its item search box. */
export const SEARCH_HINT: Record<Lang, string> = {
  en: 'The item name, in English. Partial words match.',
  bi: '物品名，中英文都行（中文会先转成英文再搜）。',
  pure: '物品名，中文英文都行。',
}

export function read(): Lang {
  // ?lang=en is handy for a link you want to open in English, and it is remembered afterwards
  try {
    const q = new URLSearchParams(location.search).get('lang')
    const mode = norm(q)
    if (mode) {
      localStorage.setItem(KEY, mode)
      return mode
    }
  } catch {
    /* no URL, no storage */
  }
  try {
    const saved = norm(localStorage.getItem(KEY))
    if (saved) return saved
  } catch {
    /* private mode */
  }
  // Nobody has chosen yet, so follow the browser: a Chinese browser gets Chinese, everyone else keeps
  // the page they already know.
  try {
    const tag = (navigator.languages && navigator.languages[0]) || navigator.language || 'en'
    if (/^zh\b/i.test(tag)) return 'bi'
  } catch {
    /* no navigator */
  }
  return 'en'
}

/** The older two-language build stored "cn"; that is what 中英双语 is now. */
function norm(v: string | null): Lang | null {
  if (v === 'en') return 'en'
  if (v === 'cn' || v === 'bi') return 'bi'
  if (v === 'pure' || v === 'zh') return 'pure'
  return null
}

export const lang = ref<Lang>(read())

/** Applies a language and reloads: the page is rebuilt from the server's JSON, so a reload is the honest way. */
export function setLang(v: Lang): void {
  try {
    localStorage.setItem(KEY, v)
  } catch {
    /* private mode */
  }
  lang.value = v
  location.reload()
}

/** The language as it stood when this page started; the API layer translates (or not) with it. */
export const startLang: Lang = lang.value

/** True in both Chinese modes (bilingual and pure). */
export const ZH_MODE = startLang !== 'en'
/** True only when the English has to be shown as well. */
export const BI_MODE = startLang === 'bi'

/** Tooltips follow the chosen mode, so pure 纯中 leaves no English behind. */
export const TITLE: Record<Lang, string> = ZH_MODE ? TITLE_ZH : TITLE_EN
