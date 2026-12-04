# 学习台电脑端适配与近期安排面板实施方案（Study Desk v3.2+）

> **规划与视觉验收**：Antigravity（Gemini 4 Neon High）
> **实施与部署**：Codex
> **目标主仓**：`med-imaging-exam`（`D:\tool\med-imaging-exam-review`，线上 `https://sarkazcollegewisadel.github.io/med-imaging-exam/learn/`）
> **制定日期**：2026-12-04

---

## 一、设计基线与硬约束

1. **沿用 Study Desk v3.2 视觉系统（绝不回退旧版）**
   保持当前已通过视觉验收的 **Claude 暖纸（`#F5F2EB`）× OLED 暖炭（`#1A1816`）× 陶土暖棕（`#C4623F` / `#D97757`）× Apple 弹簧平滑折叠与 `@view-transition`** 风格，不切换配色体系、不重造组件。
2. **数据零改动**
   不修改任何题库 JSON、题目、答案、解析、切片标准名、图片资源或判分逻辑；**绝不加回 `EforGla`**。
3. **跨端兼容门禁**
   - **电脑端（`>= 1024px`，重点验证 `1366×768` 与 `1440×900`）**：首页升级为左日程右学习台双栏工作台，内容最大宽度 `1160px`，**0 横向滚动**，空间舒展不拥挤。
   - **平板与手机端（`< 1024px`，重点验证 `820×1180` 与 `390×844`）**：退化为单栏流式，近期安排面板在 `< 1024px` 默认折叠为紧凑单行摘要，不挤占首屏，**0 横向滚动**。
   - **子页面行宽克制**：刷题页、指南页、切片页在大屏下保持 `--desk-width: 820px`（约 820–900px 居中），避免超长单行增加阅读疲劳；`index.html` 阅片灯箱仅校验 `1366×768` 无横向溢出，不改内部交互逻辑。
4. **范围边界**
   本次电脑端适配代码仅改动 `med-imaging-exam` 仓库。Antigravity 已通过 v3.2 视觉复核，本次连同 3 个医疗外仓已验收的改动一起部署。独立 `study-desk` 按用户要求沿用原版。

---

## 二、首页电脑端（`>= 1024px`）布局与信息架构

### 2.1 双栏网格骨架（`learn/index.html`）

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ 顶栏 (.desk-topbar-inner, max-width: 1160px)                                 │
│ 学习台                    [ 全部 | 刷题 | 看图 | 指南 ]             ☀/☾  ⋯  │
├──────────────────────────────┬───────────────────────────────────────────────┤
│ 左栏 .exam-board (sticky)    │ 右栏 .hub-main                                │
│ minmax(320px, 356px)         │ minmax(0, 1fr)  (~780px @ 1366px)             │
│                              │                                               │
│ 近期安排          7 项待考办 │ ┌───────────────────────────────────────────┐ │
│ ──────────────────────────── │ │ ● 近期推荐 口腔临床药物学·抽查   去刷10题→│ │
│ 1. 12-07 12:30 口腔临床药物学│ └───────────────────────────────────────────┘ │
│    [剩3天]          指南 ↗   │ [ 搜科目、考点或题库…                       ] │
│ 2. 12-07 18:30 口腔技能复赛  │                                               │
│    [剩3天]     ▸ 赛场地点    │ ┌──────────────────┐  ┌──────────────────┐    │
│ 3. 12-08 12:30 流行病学考试  │ │ 口腔临床药物学   │  │ 临床流行病学     │    │
│    [剩4天]          指南 ↗   │ │ [12-07 考]  3项▸ │  │ [12-08 考]  2项▸ │    │
│ 4. 12-09 12:00 医学影像(预计)│ └──────────────────┘  └──────────────────┘    │
│    [剩5天]          灯箱 ↗   │ ┌──────────────────┐  ┌──────────────────┐    │
│ 5. 12-09 14:30 口组病切片    │ │ 医学影像学       │  │ 口腔组织病理学   │    │
│    [剩5天]          题库 ↗   │ │ [12-09 预计] 3项▸│  │ [12-09 考]  3项▸ │    │
│ 6. 12-12 周六  CET-4         │ └──────────────────┘  └──────────────────┘    │
│    [剩8天]      仅提醒       │ ┌──────────────────┐  ┌──────────────────┐    │
│ 7. 时间待定    耳鼻咽喉答辩  │ │ 医学心理学   3项▸│  │ 诊断学与心电 4项▸│    │
│    [待定]                    │ └──────────────────┘  └──────────────────┘    │
│ ──────────────────────────── │ ┌──────────────────┐  ┌──────────────────┐    │
│ ▸ 已考完 · 1 项              │ │ 预防医学     2项▸│  │ 口腔材料学       │    │
│   └ 12-04 口腔材料学 ✓已考完 │ │                  │  │ [✓ 已考完]  2项▸ │    │
│                              │ └──────────────────┘  └──────────────────┘    │
│                              │ [ 封存盒 · 历史版本与补充入口         展开▾ ] │
└──────────────────────────────┴───────────────────────────────────────────────┘
```

### 2.2 精确响应式规则

| 视口宽度 | `.hub-shell` 宽度 | `.hub-workspace` 布局 | `.exam-board` 状态 | `.groups` 科目列数 |
|---|---|---|---|---|
| `>= 1024px`（笔记本/桌面，含 `1366×768`、`1440×900`） | `min(100% - 40px, 1160px)`（同时 `body[data-desk-page="learn"] { --desk-topbar-max: 1160px; }`） | 双栏 `grid-template-columns: minmax(320px, 356px) minmax(0, 1fr); gap: 24px; align-items: start;` | `position: sticky; top: 72px; max-height: calc(100dvh - 96px); overflow-y: auto; overscroll-behavior: contain;` 默认展开（`open`） | 始终双列 `repeat(2, minmax(0, 1fr)); gap: 16px;`（1366px 下每卡宽约 `382px`） |
| `721px – 1023px`（iPad 竖屏 `820×1180`） | `min(100% - 32px, 920px)` | 单栏 `1fr`，`.exam-board` 在顶部 | 默认折叠为单行摘要栏（`近期安排 · 下一场 12-07 口腔药物学（剩 X 天）▾`），点开平滑展开 | 双列 `repeat(2, minmax(0, 1fr)); gap: 16px;` |
| `<= 720px`（手机 `390×844`） | `calc(100% - 24px)` | 单栏 `1fr`，`.exam-board` 在顶部 | 默认折叠为单行摘要栏，点开平滑展开 | 单列 `1fr; gap: 14px;` |

> **关键细节**：
> - 在 `1024px–1180px` 窄桌面下，右栏宽度约 `604px–740px`（每张科目卡约 `294px–362px`）。`.subj-right .subj-hint` 统一精简为 `2 项` / `3 项` / `4 项`（避免长文案挤换行），即可在 `>= 1024px` 稳定保持双列且 0 截断、0 横向滚动。
> - 全部 8 张科目卡依然严格保持 **v3.2 默认全部折叠**，搜索或顶栏按类型筛选时自动平滑展开匹配项。

### 2.3 近期安排清单数据契约（按紧迫度严格排序）

| 序号 | `id` | ISO 时间（`+08:00`） | 显示时间 | 标题 | 跳转链接 / 交互 |
|---:|---|---|---|---|---|
| 1 | `pharm-exam` | `2026-12-07T12:30:00+08:00`（结束 `14:00`） | `12-07 周一 12:30–14:00` | **口腔临床药物学考试** | 主链 `../pharm/index.html`；副链小胶囊 `指南` → `../pharm/guide/index.html` |
| 2 | `skills-semi` | `2026-12-07T18:30:00+08:00` | `12-07 周一 18:30` | **口腔技能大赛复赛** | 无题库页；内嵌平滑折叠 `<details class="exam-subnote">`（摘要 `赛场地点 ▾`），展开显示两行：`穿针引线·肌理重构 · 生科楼 304 / 305` 与 `心手相印·壳上生花 · 生科楼 310 / 311`（零死链） |
| 3 | `epi-exam` | `2026-12-08T12:30:00+08:00`（结束 `14:00`） | `12-08 周二 12:30–14:00` | **流行病学考试** | 主链 `../epi/quiz.html`；副链小胶囊 `指南` → `../epi/index.html` |
| 4 | `imaging-exam` | `2026-12-09T12:00:00+08:00`（结束 `14:00`） | `12-09 周三 12:00–14:00` | **医学影像学考试（预计）** | 主链 `../quiz/index.html`；副链小胶囊 `灯箱` → `../index.html` |
| 5 | `patho-slices` | `2026-12-09T14:30:00+08:00` | `12-09 周三 14:30` | **口组病切片总复习** | 主链 `../patho/index.html`；副链小胶囊 `题库` → `../oral-finals/practice.html` |
| 6 | `cet4` | `2026-12-12T09:00:00+08:00` | `12-12 周六` | **CET-4 大学英语四级** | 纯倒计时提醒项（无链接，不引入 `EforGla`） |
| 7 | `ent-defense` | `tbd: true` | `时间待定` | **耳鼻咽喉头颈外科学小组案例汇报答辩** | 排末位，倒计时徽章固定为 `待定`（无链接） |

- **已考完归档区（绝不放进上面 7 条待考清单）**：
  - 位于 `.exam-board` 最底部，使用默认折叠的 `<details class="exam-done-fold" id="exam-done-fold">`（摘要：`已考完 · 1 项`）。
  - 条目：`12-04 周五 12:30–14:00` · **口腔材料学考试** · 徽章 `✓ 已考完` · 链接 `../dental-materials/`（方便随时回查笔记）。

### 2.4 动态倒计时计算规则（纯离线本地 JS）

在 `learn/index.html` 内联脚本新增 `renderSchedule(now = new Date())`：
1. 以用户本地日历日期（年/月/日，归零至 `00:00:00`）计算自然日差 `diffDays = Math.round((eventDay - today) / 86400000)`：
   - `tbd === true` → 文案 `待定`，`data-urgency="tbd"`（柔灰胶囊）。
   - 若存在 `end` 且 `now > end`（或无 `end` 且 `diffDays < 0`）→ 文案 `已结束`，`data-urgency="past"`（柔灰降低权重）。
   - `diffDays === 0` 且处于 `[start, end]` 之间 → 文案 `进行中`，`data-urgency="now"`（陶土暖色高亮）。
   - 当日已开始且无结束时间 → 文案 `已开始`，`data-urgency="now"`。
   - `diffDays === 0` 且未开始 → 若距开考 `< 24h`，文案 `今天 HH:MM`（`data-urgency="now"`）。
   - `diffDays === 1` → 文案 `明天`，`data-urgency="soon"`（陶土浅底高亮）。
   - `diffDays >= 2 && diffDays <= 3` → 文案 `剩 ${diffDays} 天`，`data-urgency="soon"`。
   - `diffDays >= 4` → 文案 `剩 ${diffDays} 天`，`data-urgency="later"`（中性浅底胶囊）。
2. 同时更新折叠摘要里的「下一场」提示（取第一条未结束且非 `tbd` 的待考项，例如 `下一场：12-07 口腔临床药物学 · 剩 3 天`），并保证 `pageshow` 时重新刷新一次（防止 iPad 后台挂起隔天倒计时陈旧）。
3. 断点同步：使用 `window.matchMedia('(min-width: 1024px)')` 在初始化和断点切换时，将 `#exam-board` 在 `>= 1024px` 设为 `open = true`、在 `< 1024px` 设为 `open = false`（使用 `animate: false` 避免首屏闪动），之后用户手动点开/收起一律走 `StudyDeskShell` 平滑弹簧动画。

---

## 三、逐文件改动清单（严格按顺序执行）

### Step 1 · `design/study-desk.css`
- **新增**两枚状态徽章样式（紧接 `.desk-tag[data-status="legacy"]` 后，同时适配日间暖纸和 OLED 暖炭变量）：
  - `.desk-tag[data-status="done"]`：`background: var(--okbg); color: var(--ok); border: 1px solid var(--ok-line); font-weight: 560;`（用于「✓ 已考完」）
  - `.desk-tag[data-status="tbd"]`：`background: var(--desk-fold); color: var(--desk-muted); border: 1px solid var(--desk-line); font-weight: 520;`（用于「待定」）
- **不动**现有色彩变量、顶栏结构、卡片圆角与动效曲线。

### Step 2 · `learn/index.html`
1. **Head 元信息**：
   - 将 `<meta name="description">` 更新为 `医学影像、诊断学、心电与口腔等学科的复习学习台入口。`（去掉残留的“与英语”）。
2. **页面样式 `<style>` 区块**：
   - 新增 `body[data-desk-page="learn"] { --desk-topbar-max: 1160px; }`。
   - 调整 `.hub-shell` 宽度规则：`>= 1024px` 为 `width: min(100% - 40px, 1160px); padding: 22px 0 56px;`，`<= 720px` 保持 `calc(100% - 24px)`。
   - 新增 `.hub-workspace`、`@media (min-width: 1024px)` 双栏网格、`.exam-board` 卡片样式（暖纸/暖炭背景、`1px solid var(--desk-line)`、`var(--radius-lg)`、轻微阴影 `var(--desk-shadow-xs)`）、`.exam-item` 列表项样式（带紧迫度倒计时胶囊 `[data-urgency]`、主链接 hover 轻浮起与触达反馈、副链小胶囊不喧宾夺主）、`.exam-subnote` 赛场地点折叠样式、`.exam-done-fold` 已考完折叠样式。
   - 在 `>= 1024px` 下隐藏 `.exam-board > summary` 的“展开 ▾”交互提示（保留简洁标题+计数胶囊），在 `< 1024px` 下显示「下一场摘要 + 展开/收起」箭头。
3. **HTML 结构（`<main class="hub-shell">` 内）**：
   - 包裹为 `<div class="hub-workspace">`：
     - 左栏 `<aside aria-label="近期考试与日程">` 内放 `<details class="exam-board" id="exam-board">`（7 条待考清单 + 底部 `<details class="exam-done-fold">` 放 12-04 口腔材料学）。
     - 右栏 `<div class="hub-main">` 内放 `.resume-strip`、`.search-row`、`.groups`、`#archive-box`、`#empty`、`footer.foot`。
   - **默认继续条 `#resume-card` 更新**：
     - 默认文案改为 `<span>近期推荐</span>口腔临床药物学 · 抽查（110 题）`
     - 默认链接改为 `../pharm/index.html`（若用户 `localStorage` 已有 `StudyDeskShell.getLastVisit()` 记录，仍按原逻辑显示「继续上次」）。
   - **8 张科目卡顺序与角标更新**（仍全部默认折叠，绝不默认展开）：
     1. `口腔临床药物学`（`is-priority`，`<span class="desk-tag" data-status="exam">12-07 考</span>`，右提示 `3 项`）
     2. `临床流行病学`（`is-priority`，`<span class="desk-tag" data-status="exam">12-08 考</span>`，右提示 `2 项`）
     3. `医学影像学`（`is-priority`，`<span class="desk-tag" data-status="exam">12-09 预计</span>`，右提示 `3 项`）
     4. `口腔组织病理学`（`is-priority`，`<span class="desk-tag" data-status="exam">12-09 考</span>`，右提示 `3 项`）
     5. `医学心理学`（右提示 `3 项`）
     6. `诊断学与心电`（右提示 `4 项`）
     7. `预防医学`（右提示 `2 项`）
     8. `口腔材料学`（移除 `is-priority`，角标改为 `<span class="desk-tag" data-status="done">✓ 已考完</span>`，右提示 `2 项`）
4. **内联 `<script>` 区块**：
   - 完整保留原有 `filter()`、类型筛选、`StudyDeskShell.setDetailsOpen`、`getLastVisit()` 逻辑。
   - 新增 `renderSchedule()` 与 `syncBoardResponsive()`（含 `matchMedia('(min-width: 1024px)')` 与 `pageshow` 刷新）。

### Step 3 · `design/apply-study-desk.py`
- 运行 `python design/apply-study-desk.py`（确保更新后的 `design/study-desk.css` 内联同步到 `learn/index.html` 与需要同步的离线单文件页），并执行 `python design/apply-study-desk.py --verify` 确认全仓通过。

### Step 4 · `design/verify-desk-v3.mjs`
- 扩充自动化验收检查项（`verifyDesktopHub(page, base)`）：
  1. **多视口无溢出**：对 `learn/index.html` 实测 `1366×768`、`1440×900`、`820×1180`、`390×844`，对 `index.html`（阅片灯箱）及代表刷题/切片页抽查 `1366×768`，均断言 `document.documentElement.scrollWidth <= window.innerWidth` 且 0 console error / 0 pageerror。
  2. **电脑端双栏几何断言（`1366×768`）**：
     - `#exam-board` 处于展开态且 `getBoundingClientRect().right < hubMain.getBoundingClientRect().left`（严格左右并排无重叠）。
     - `#main-groups .subject-drawer` 前两张卡片 `top` 相同且第二张在第一张右侧（右栏仍保持双列卡片）。
     - 8 张 `.subject-drawer` 初始全部折叠（`!open`）。
  3. **手机端折叠断言（`390×844`）**：
     - `#exam-board` 初始折叠（`!open`），点击摘要后平滑展开显示 7 条待考项，且 0 横向溢出。
  4. **近期安排数据与链接完整度断言**：
     - 待考列表恰好 7 条，顺序严格匹配：`口腔临床药物学` → `口腔技能大赛复赛` → `流行病学` → `医学影像学` → `口组病切片` → `CET-4` → `耳鼻咽喉头颈外科学`；
     - `口腔材料学` 不在待考列表内，而位于 `#exam-done-fold`（默认折叠）且标有 `✓ 已考完`；
     - 点击 `口腔技能大赛复赛` 的赛场地点折叠，可见 `生科楼 304 / 305` 与 `生科楼 310 / 311`；
     - 清单内所有 `<a href>` 经 `fetch` 校验均返回 HTTP 200（零死链）；
     - `#resume-link` 默认 `href` 指向 `../pharm/index.html` 而非已考完的 `dental-materials`。

---

## 四、一次性验证与多仓提交部署门禁（不可中途停工）

1. **本地全门禁**：
   - `python design/apply-study-desk.py --verify` → `exit 0`
   - `node design/verify-desk-v3.mjs --no-screenshots`（及必要自查）→ `exit 0`
   - 逐项核对题库与图片未产生任何 diff。
2. **清理临时截图目录**：
   - 删除未跟踪的 `D:\tool\med-imaging-exam-review\_qa_v3\`（避免把 160+ PNG 提交进仓库）。
3. **一次性提交并推送 4 个医疗仓库（使用 `git -c http.sslBackend=openssl push origin main`）**：
   - `med-imaging-exam`（`D:\tool\med-imaging-exam-review`）：提交 v3.2 全量迁移 + 本次电脑端适配 + `design/DESKTOP_ADAPTATION_PLAN.md`（**排除**未跟踪 `AGENTS.md`）。
   - `diagnostics-atlas`：提交已过审的 v3.2 改动并推送。
   - `xinxiang-ecg-learning`：提交已过审的 v3.2 改动并推送（确保 GitHub Pages 构建通过）。
   - `deepseek-quick-drill`：仅提交已过审的 v3.2 前端改动并推送（**严禁触碰或暂存**未提交的 0.6.3 Java WIP 文件）。
   - `EforGla`：保持彻底排除、不改动、不推送。
4. **验收回传**：
   - 全部推送后抽检 `https://sarkazcollegewisadel.github.io/med-imaging-exam/learn/` 线上可访问；
   - 回写 `quad_ack`，记录改动文件清单、4 仓 commit SHA 和线上页面。
