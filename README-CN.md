# LE.trade 中文补丁（简体中文 / 中英双语 / 原版英文）

> 这不是官方项目。本仓库是 [Woofeddd/LE-Trade](https://github.com/Woofeddd/LE-Trade) 的**中文分支**：
> 网页前端（`le-trade/web/src`）全部汉化，外加**服务端的中文名表**（`server/src/domain/cn-names.ts`），
> 让**游戏内置的市集面板也能输中文**。mod 与客户端补丁没有改逻辑。

> **当前版本：0.4.4 中文合并版（2026-12-11）** —— 以官方 0.4.4 为底重新合并中文层，
> 仓库内 `le-trade/mod-runtime/le-trade-bridge/` 与 Release 附件 `le-trade-bridge-0.4.4-zh.zip`
> 内容一致，都是可以直接放进 `Mods/Binaries/` 使用的整合包。

## 这是什么

LE.trade 是给 [LocalExile](https://github.com/LocalExile/LocalExile)（本地版《流放之路》）用的模拟市集：
在浏览器 `http://localhost:3100/` 里搜装备、买装备、看行情。原版界面是纯英文，本项目给它加了中文。

**三种显示模式，导航条最右边一键切换：**

| 按钮 | 效果 |
|---|---|
| `EN` | 完全保持原版英文页面（搜索也只认英文） |
| `中英` | 中文在上、英文原词放进方括号：`搜索物品[SEARCH LISTED ITEMS]`；词缀是「中文在上、英文大写小字在下」两行 |
| `纯中` | 只有中文，页面上不出现任何英文（品牌 `LE.trade`、联盟名 `Allflame`、`PC` 这类标识除外） |

第一次打开跟随浏览器语言：中文浏览器进 `中英`，其他进 `EN`。选过之后记在
`localStorage['le-trade-lang']`，刷新不丢。

## 中文搜索

`中英` 和 `纯中` 模式下，搜索框可以直接打中文：

- 物品框：`法师之血`、`猎首`、`重革腰带`、`神圣石`（通货见下面的限制）
- 词缀筛选框：`生命`、`火焰抗性`、`攻击速度`

原理是前端先把中文反查成服务端认识的英文原文（`法师之血` → `Mageblood`），再发请求。
`EN` 模式不启用这个反查，行为与原版完全一致。

### 游戏内置市集面板也能用中文

游戏里按 `M`（`open_market_browser_panel`）开出来的市集面板，物品名是**自动补全**的：
输入框的候选项来自服务端 `/api/trade/data/items`。汉化客户端会把界面换成中文，但那份候选清单
原来只有英文名，所以中文打进去匹配不到任何一项，选中不了，搜索体里就不带 `name` —— 于是
「输 `裂空者` 出来一堆别的暗金」。

本分支的服务端给这份清单里每个物品**多补一条中文孪生行**（3704 条英中对照），搜索时再把中文
反查回英文去匹配挂单（`englishNames()`）。所以：

- 在面板里打 `裂空者`、`法师之血`、`重革腰带`、`猎首`，下拉会出现中文项，选中后能正常搜到；
- 底材（`重革腰带`）与暗金名一起匹配，暗金不会因为底材同名的白装而被淹没；
- 英文名照旧可用，`EN` 模式行为不变。

**注意：客户端每个登录会话只拉一次这份清单。** 换过服务端之后必须退出游戏重开（或从暂停菜单
「回到角色选择画面」再进），面板才会拿到带中文的新清单。

## 安装

**两步。**

1. 到 [Releases](https://github.com/jienile297-lang/LE-Trade/releases) 下载最新的
   `le-trade-bridge-0.4.4-zh.zip`，解压出来的 `le-trade-bridge` 文件夹整个放到
   `LocalExile\Mods\Binaries\` 下。**更新时建议先删掉旧目录再放进去，不要覆盖**
   （框架已从 120MB 精简到 30MB，覆盖会残留旧文件）。
2. 在 waypoints 设置页面勾上 LECE（LOCALEXILE 客户端扩展），启动游戏，在模组界面勾上
   LE.trade Bridge。装的时候游戏要是正开着，在聊天框打 `/mod_reload le-trade-bridge`。

仓库里的 `le-trade/mod-runtime/le-trade-bridge/` 就是这份整合包（0.4.4 中文合并版）的完整内容，
不想下 zip 也可以直接取这个目录。浏览器打开 `http://127.0.0.1:3100/`，或在游戏里打 `/letrade`。

**回滚**：删掉 `Mods/Binaries/le-trade-bridge/` 这一个文件夹就行，游戏本体文件一个都没动。

**前置条件**：本包按 LocalExile **v0.7.3-beta** 编译，`mod.json` 的
`compatibleClientVersions` 放行 `0.7.3-beta`、`0.7.3-dev`。换了别的版本号，
改 `mod.json` 那一行即可，服务端与前端不受影响。

## 使用教程

### 1. 认识三个页面

| 页面 | 地址 | 干什么 |
|---|---|---|
| 市集 | `/trade` | 搜索别人的挂单、按条件筛选、看价格走势 |
| 背包 | `/account/inventory` | 你在游戏里的装备与仓库，点物品可以挂到市集上卖 |
| 财富 | `/account/wealth` | 仓库 + 背包的总身价、历史曲线、按分类拆分 |

顶部状态条会显示「赛季第几天」和「1 神圣石 = N 混沌石」的当日汇率。

### 2. 搜一件装备

1. 在物品框里打名字（中文或英文都行），下拉里选一项——选中后会自动填好底材和物品类别。
2. 点「显示过滤」展开左侧的筛选面板，常用的几组：
   - **类型过滤**：物品类别、稀有度（传奇 / 稀有 / 魔法 / 普通）
   - **需求**：等级、力量/敏捷/智慧
   - **词缀过滤**：点「+ 添加词缀」，输入 `生命` 之类的中文就能找到对应词缀，再填最小/最大值
3. 点「搜索」，结果按价格排序。鼠标停在物品上会弹出完整浮窗（词缀、物品等级、需求）。
4. 每条结果右侧：`一口价`、卖家名与其「在干什么」（如 `夺宝农场`）、
   `前往藏身处`（在游戏里跑到卖家藏身处买）、`忽略玩家`。

### 3. 买与卖

- **买**：点 `前往藏身处`，游戏里会把你送到卖家的藏身处，找 Faustus 买。
  网页上直接点买只对「在线且允许直购」的挂单有效。
- **卖**：去背包页点物品 → 填价格 → 上架。也可以在游戏里对物品 `Ctrl + 点击` 填价挂到
  Faustus 的商人页签。
- **收钱**：收益在游戏里找 Faustus 领，网页的财富页只做统计。

### 4. 市场新闻与聊天

顶部「市场新闻」会滚动当日的行情事件（某件暗金被削弱、某技能突然火了），点进去能直接搜到相关物品。
右下角「聊天」是同一个服务器上所有玩家的公共频道 + 私聊。

### 5. 换语言

导航条最右边三个按钮，点一下就切，页面会刷新一次（因为服务端返回的 JSON 在到达时就已经翻好了，
要保证「切英文就是原版」只能整页重来）。也可以在地址栏加参数：

- `?lang=en` 原版英文
- `?lang=bi` 中英双语
- `?lang=pure` 纯中文

## 已知限制

1. **搜不到通货**。这个市集的后端只索引装备，`category=currency` 返回 0 条。输入 `神圣石` 会正确
   解析成 `Divine Orb`，但结果仍是 0——不是翻译问题，通货走的是另一套汇率接口（Faustus 的兑换）。
2. **词缀筛选的条目 ID 没翻**。这些是协议数据，翻了会破坏筛选。
3. **宝石与盗贼饰品**能在网页上搜到，但游戏里还不能买（原版限制）。
4. 上游 0.2.2 的全部限制仍然适用，见上游 README。

## 自己构建

```powershell
# 前端
cd le-trade/web
npm install
npm run build       # 产物在 web/dist

# 服务端（含中文名表）
cd ../server
npm install
npx tsc --noEmit    # 必须 exit 0
npm run bundle      # 产物在 server/dist（le-trade-server.mjs + data/ + web/dist）

# mod（要对着你的 LocalExile 目录编译）
cd ../..
dotnet build mod/le-trade-bridge -c Release -p:LocalExileRoot=D:\LocalExile -p:BundleServer=true
```

打完把 `server/dist/*` 覆盖到 `Mods/Binaries/le-trade-bridge/server/`，再 `/mod_reload le-trade-bridge`。
前端单独改的话只覆盖 `server/web/dist/`，不用重启，刷新浏览器即可。

## 改了什么

### 网页前端（`le-trade/web/src`）

| 文件 | 作用 |
|---|---|
| `cn/zh.ts` | UI 词表、双语表、带数字的行规则、前缀规则 |
| `cn/names.json` / `cn/statmap.json` | 词库：底材、词缀名、暗金名（3704 条）；词缀模板（14850 条） |
| `cn/data.ts` | 一个文本节点该显示成什么样；中文反查英文（`enName` / `enWords`） |
| `cn/runtime.ts` | `MutationObserver` + `TreeWalker`，把 DOM 文本与 `title`/`placeholder` 就地改写 |
| `cn/server.ts` | API 出口翻译（筛选器标题、选项文字、物品名） |
| `cn/events.ts` | 市场新闻标题（服务端发的是成品句，按形状匹配再翻） |
| `cn/lang.ts` | 三档语言状态与默认值 |
| `shared/ItemPopup.vue` | 物品浮窗自己画中文+英文双行（Vue 文本节点做不了 CSS 双行） |
| `shared/NavTabs.vue` | 导航条最右边的三档切换按钮 |
| `shared/Masthead.vue` / `shared/LoginDialog.vue` | 顶部状态条与登录对话框的文案 |
| `trade/SearchPanel.vue` | 物品搜索框的中文反查 |
| `trade/StatFilters.vue` | 词缀筛选框的中文匹配 |
| `trade/MarketNews.vue` | 市场新闻 |
| `wealth/WealthApp.vue` | 财富页搜索框 |

### 服务端（`le-trade/server/src`，为了让游戏内置面板认中文）

| 文件 | 改动 |
|---|---|
| `data/cn-names.json`（新增） | 3704 条英中对照，从 `web/src/cn/names.json` 抽出来当服务端词库 |
| `domain/cn-names.ts`（新增） | `CN_NAMES` 英文→中文，`byChinese` 中文→英文（一对多，`召集法杖` 这种重名会全取） |
| `api/trade.ts` | `englishNames()` 反查；`search()` 的 `name` 过滤改成集合匹配并同时比 `baseType`；`itemsResult` 给每个底材/宝石/暗金补一条中文孪生条目 |

其余服务端、mod 源码、客户端补丁均未改逻辑（`mod.json` 只加了中文说明与版本白名单）。

## 许可

上游为 MIT（见 `LICENSE`，若上游未附带则以 [Woofeddd/LE-Trade](https://github.com/Woofeddd/LE-Trade)
为准）。本项目同样以 MIT 发布。LocalExile 与 LE.trade 都不是 Grinding Gear Games 的官方产品。
