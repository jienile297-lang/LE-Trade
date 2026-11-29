<script setup lang="ts">
// Page header: the LE.trade wordmark, and in the top-left corner the status bar
// (Profile; on the trade page the league day the market is on and the divine rate).
import { computed } from 'vue'
import LoginDialog from './LoginDialog.vue'
import { chooseProfile, requireProfile, session } from './session'
import { BI_MODE, ZH_MODE } from '../cn/lang'
import { cnName } from '../cn/data'

/** Chinese on top, the English word in brackets, in the two Chinese modes. */
const L = (zh: string, en: string) => (ZH_MODE ? (BI_MODE ? `[]` : zh) : en)

const props = defineProps<{ page: 'trade' | 'inventory' | 'wealth' }>()
const emit = defineEmits<{ showSales: [] }>()

/** The league day shown: the day the market is on now (whole days, as the game counts them). */
const leagueDay = computed(() => Math.max(1, Math.floor(session.state?.day ?? Number(session.state?.phase.leagueDay ?? 1))))

/** "League day:" is built here, so it carries its own Chinese. */
const dayLabel = computed(() => {
  const zh = '赛季第几天：'
  return ZH_MODE ? (BI_MODE ? `${zh}[LEAGUE DAY:]` : zh) : 'League day:'
})
/** The name under the wordmark: the product stays, its tagline follows the language. */
const tagline = computed(() => (ZH_MODE ? (BI_MODE ? 'LOCALEXILE 市场' : '本地市场') : 'Market of LocalExile'))
/** The tooltip on the league day, in the language of the page. */
const dayTitle = computed(() =>
  ZH_MODE
    ? '市场当前处于赛季第几天（游戏内用 /letrade day 调整）'
    : 'The day of the league the market is on now (in game: /letrade day moves it)',
)
/** "Back to Trade" leads out of the account pages, so it carries its own Chinese too. */
const backLabel = computed(() => (ZH_MODE ? (BI_MODE ? '返回交易[BACK TO TRADE]' : '返回交易') : 'Back to Trade'))

/** The status bar is drawn here, so its few words are translated here as well. */
const WORDS = {
  loggedIn: ['已登录为', 'Logged in as'],
  inGame: ['（游戏内）', '(in game)'],
  logIn: ['登录', 'Log in'],
  chooseProfile: ['选择档案', 'Choose profile'],
  profileTitle: ['切换档案', 'Change profile'],
  profileTitleGame: ['你在本机游戏中的角色', 'Your character in game on this computer'],
} as const
const t = (k: keyof typeof WORDS) => L(WORDS[k][0], WORDS[k][1])

/** "1 Divine = 177c", with the currency named in the language of the page. */
const rate = computed(() => {
  const c = Math.round(session.state?.rates.divine ?? 0)
  return ZH_MODE ? `${BI_MODE ? '1 神圣石[1 DIVINE]' : '1 神圣石'} = ${c} 混沌石` : `1 Divine = ${c}c`
})
/** The item a market event is about, in Chinese when the dictionary knows it. */
const target = (name: string) => (ZH_MODE ? cnName(name) : name)

void props
void target
</script>

<template>
  <header class="masthead">
    <div class="status-bar">
      <div class="status-row">
        <template v-if="session.profile">
          <span>{{ t('loggedIn') }} <a href="#" class="status-profile" :title="session.fromGame ? t('profileTitleGame') : t('profileTitle')" @click.prevent="chooseProfile()">{{ session.profile }}</a><span v-if="session.fromGame" class="status-game"> {{ t('inGame') }}</span></span>
        </template>
        <a v-else href="#" @click.prevent="requireProfile()">{{ session.auth ? t('logIn') : t('chooseProfile') }}</a>
      </div>
      <div class="status-row status-row-small">
        <template v-if="page === 'trade' && session.state">
          <span :title="dayTitle">{{ dayLabel }} <b class="status-day">{{ leagueDay }}</b></span>
          <span>{{ rate }}</span>
        </template>
        <template v-if="page === 'wealth'">
          <a href="/trade">{{ backLabel }}</a>
          <span v-if="session.state">{{ rate }}</span>
        </template>
        <template v-if="page === 'inventory'">
          <a href="/trade">{{ backLabel }}</a>
          <a href="#" @click.prevent="emit('showSales')">Sales ({{ session.data?.sales.length ?? 0 }})</a>
        </template>
      </div>
    </div>
    <a class="wordmark" href="/trade" title="LE.trade">
      <span class="wordmark-crest" aria-hidden="true" />
      <span class="wordmark-title">LE<span class="wordmark-dot">.</span>trade</span>
      <span class="wordmark-sub">{{ tagline }}</span>
    </a>
    <LoginDialog v-if="session.loginOpen" />
  </header>
</template>

<style>
.masthead { position: relative; height: 168px; display: flex; align-items: center; justify-content: center; }
.masthead::before {
  /* horizon glow behind the wordmark */
  content: ''; position: absolute; left: 10%; right: 10%; top: 20px; height: 140px; pointer-events: none;
  background: radial-gradient(ellipse at 50% 55%, rgba(200, 166, 90, 0.16), transparent 65%);
}
.status-bar {
  position: absolute; left: 0; top: 0; z-index: 2; padding: 4px 14px 6px; min-width: 300px;
  background: linear-gradient(90deg, rgba(0, 0, 0, 0.85), rgba(0, 0, 0, 0.55) 80%, transparent);
  font-size: 12px; color: #8b7a5e;
}
.status-row { display: flex; gap: 14px; align-items: center; min-height: 18px; }
.status-row-small { font-family: var(--font-caps); font-size: 14px; }
.status-row a { color: #4aa3df; }
.status-profile { font-weight: bold; }
.status-game { color: #4dc64d; }
.status-day { color: var(--text-light); font-weight: normal; }

.wordmark { position: relative; display: flex; flex-direction: column; align-items: center; text-decoration: none !important; }
.wordmark-crest {
  width: 30px; height: 30px; margin-bottom: 4px; transform: rotate(45deg);
  border: 2px solid var(--gold); box-shadow: 0 0 12px rgba(200, 166, 90, 0.5), inset 0 0 0 5px #000, inset 0 0 0 7px rgba(200, 166, 90, 0.6);
}
.wordmark-title {
  font: 800 64px/1 var(--font-title); letter-spacing: 0.04em;
  background: linear-gradient(180deg, #fff3cf 0%, #e9cf9f 35%, #b48a3c 65%, #6f4f1c 100%);
  -webkit-background-clip: text; background-clip: text; color: transparent;
  filter: drop-shadow(0 2px 0 #000) drop-shadow(0 0 10px rgba(0, 0, 0, 0.9));
}
.wordmark-dot { color: transparent; }
.wordmark-sub { margin-top: 4px; font: 600 15px var(--font-title); letter-spacing: 0.35em; color: #a38d6d; text-transform: uppercase; }
</style>
