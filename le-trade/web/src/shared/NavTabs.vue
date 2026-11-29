<script setup lang="ts">
// The tab strip under the header: Search, Inventory and Wealth on the left; History, Settings and About on the right.
import { computed } from 'vue'
import { requireProfile, session } from './session'
import { lang, setLang, LABEL, MODES, TITLE } from '../cn/lang'
import Icon from './Icon.vue'

defineProps<{ active: string; searchHref: string }>()
const emit = defineEmits<{ tab: [tab: string] }>()

/** Three buttons, the current one pressed: 中英 纯中 EN. */
const buttons = computed(() => MODES.map(v => ({ v, label: LABEL[v], title: TITLE[v], on: lang.value === v })))

async function inventory(e: MouseEvent) {
  e.preventDefault()
  if (!(await requireProfile())) return
  location.href = `/account/inventory?profile=${encodeURIComponent(session.profile)}`
}
async function wealth(e: MouseEvent) {
  e.preventDefault()
  if (!(await requireProfile())) return
  location.href = `/account/wealth?profile=${encodeURIComponent(session.profile)}`
}
function side(e: MouseEvent, tab: string) {
  e.preventDefault()
  emit('tab', tab)
}
</script>

<template>
  <nav class="nav-tabs">
    <ul class="nav-group">
      <li :class="{ active: active === 'search' }">
        <a :href="searchHref" @click="side($event, 'search')"><Icon name="search" class="nav-icon" />Search Listed Items</a>
      </li>
      <li :class="{ active: active === 'inventory' }"><a href="/account/inventory" @click="inventory"><Icon name="bag" class="nav-icon" />Inventory</a></li>
      <li :class="{ active: active === 'wealth' }"><a href="/account/wealth" @click="wealth"><Icon name="coins" class="nav-icon" />Wealth</a></li>
    </ul>
    <ul class="nav-group">
      <li :class="{ active: active === 'history' }"><a href="/trade/history" @click="side($event, 'history')"><Icon name="history" class="nav-icon" />History</a></li>
      <li :class="{ active: active === 'settings' }"><a href="/trade/settings" @click="side($event, 'settings')"><Icon name="settings" class="nav-icon" />Settings</a></li>
      <li :class="{ active: active === 'about' }"><a href="/trade/about" @click="side($event, 'about')"><Icon name="about" class="nav-icon" />About</a></li>
    </ul>
    <div class="nav-langs">
      <button v-for="b in buttons" :key="b.v" type="button" class="nav-lang" :class="{ 'nav-lang-on': b.on }"
        :title="b.title" :aria-pressed="b.on" @click="b.on || setLang(b.v)">{{ b.label }}</button>
    </div>
  </nav>
</template>

<style>
.nav-tabs { display: flex; justify-content: space-between; border-bottom: 1px solid var(--brown-border); background: linear-gradient(180deg, transparent, rgba(0, 0, 0, 0.6)); }
.nav-group { display: flex; margin: 0; padding: 0; list-style: none; }
.nav-group a {
  display: flex; align-items: center; gap: 7px; height: 32px; padding: 5px 12px;
  color: var(--text-light); font-family: var(--font-caps); font-size: 16px; text-decoration: none !important;
  border: 1px solid transparent; border-bottom: 0;
}
.nav-group a:hover { background: rgba(90, 56, 6, 0.45); }
.nav-group li.active a { background: var(--brown-bg); border-color: var(--brown-border); }
.nav-icon { width: 16px; height: 16px; }
.nav-langs { display: flex; align-self: center; gap: 4px; margin: 0 12px 0 4px; }
.nav-lang {
  padding: 2px 8px; min-width: 40px;
  color: var(--text-light); font-family: var(--font-caps); font-size: 15px; cursor: pointer;
  background: rgba(90, 56, 6, 0.35); border: 1px solid var(--brown-border); border-radius: 3px;
}
.nav-lang:hover { background: rgba(90, 56, 6, 0.7); }
.nav-lang-on { color: var(--text-bright); background: var(--brown-bg); border-color: #c8a45c; box-shadow: inset 0 0 0 1px rgba(200, 164, 92, 0.35); }
</style>
