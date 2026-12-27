# Study Desk Design System v3 · Codex 批量部署与新项目接入范式

> **分工铁律**：
> - **Antigravity（本范式作者）**负责：视觉审美定调、暖纸/OLED 色彩令牌、交互原型、3 个黄金样板页与最终截图视觉复审。
> - **Codex（GPT-6.2-Sol Max）**负责：严格按本文档与 `design/pages-manifest.json` 逐页机械迁移、保持 100% 题库/答案/判分数据零改动、跑通 `apply-study-desk.py --verify` 与 `verify-desk-v3.mjs` 并产出 `_qa_v3/` 截图供验收。
> - **严禁自由发挥审美**：不要自创配色、不要加渐变光带、不要改圆角/字阶、不要把多按钮塞回页眉。

---

## 一、核心视觉与认知负荷铁律（红线表）

| 维度 | 强制规范（DO） | 严禁项（DO NOT） |
| :--- | :--- | :--- |
| **日间暖纸（iPad）** | 画布 `#F5F2EB`、卡片 `#FCFBF7`、主文 `#292522`、主强调暖陶土 `#C4623F` | 禁止冷蓝灰底 `#F6F8FC`、刺眼纯白 `#FFFFFF` 大底、高饱和科技蓝 `#1B6EF3` |
| **夜间 OLED 暖炭** | 画布 `#1A1816`、卡片 `#23201D`、主文 `#EBE5DB`、主强调 `#D97757` | **禁止纯黑 `#000000`**（OLED 紫黑拖影）、**禁止纯白 `#FFFFFF`**（文字光晕） |
| **医学影像/切片暗室** | `.lightbox` / `.image-area` / 切片容器始终用 `--desk-lightbox-bg`（`#171513`） | 禁止在日间模式下把 X 线/CT/切片底框变成浅色 |
| **判题情绪缓冲** | 答对用鼠尾草绿 `--ok/#387050`；答错用暖珊瑚棕 `--bad/#B05636` + 柔底 | **禁止警报红 `#FF0000` / `#C5221F`**；禁止责备式文案 |
| **极简 App 顶栏** | 单行 52px `.desk-topbar`：左 `‹ 总入口` + 学科名；中 2~3 项 `.desk-segment`；右 `☾/☀` + `⋯` | **禁止在非医学影像学页面的页眉出现「阅片工作台」**；禁止超过 3 个顶栏按钮 |
| **零前置刷题（心流）** | 打开刷题页**第一眼就是第 1 题**；默认 10 题一小轮；筛选折叠进胶囊 | 禁止在第一题上方平铺一排筛选下拉框；禁止默认“全部 200 题一次做完再交卷” |
| **判题停顿与安全网** | **默认答对后也停住看解析**；`答对自动下一题` 开关收在 `⋯` 菜单且**默认关闭**；答对后底部浮岛提供 `有点蒙 · 记错题` | 禁止默认答对自动跳题；禁止把开关散落在题干区制造干扰 |
| **历史旧版封存** | 总入口旧版/重复/补题收在底部 `<details class="archive-box">` 里的按学科 `<details class="archive-jar">` | 禁止把旧版入口和主线入口平铺混排 |
| **克制与渐进展开（v3.1 新增）** | 页面首屏保持留白：大段方法论、统计表、70 行切片总表、章节卡片列表一律收进 `<details class="desk-fold">` 默认折叠，点进去才展开；同学科所有页面的 `.desk-segment` 顺序与标签必须 **100% 一致** | **禁止在 `.desk-topbar` 下方保留重复的 `nav.actions` 按钮条**；禁止重复筛选条；禁止未点击就铺开满屏文字和表格 |
| **数据零污染** | 内嵌题库 JSON、图片 base64、切片名、判分真值**逐字节不得改动** | 禁止删改题干、答案、解析、本地存储 key（保持既有进度不丢） |

---

## 二、三个已验收黄金样板页（唯一真源，直接照抄结构）

Codex 动每一类页面前，**先读对应黄金样板页**，不要凭空写 DOM：

1. **Hub 范式（总入口）**：`learn/index.html`
   - 顶栏：`.desk-topbar`（左 `学习台`，中 `主线 | 只看刷题`，右 `data-desk-theme-toggle` + `⋯` 菜单含 `data-desk-transfer-slot`）。
   - 顶部续学卡：`#resume-card` 自动读 `window.StudyDeskShell.getLastVisit()`。
   - 每行资源必带两类徽章：`.desk-tag[data-kind="quiz|atlas|recall|guide"]` + `.desk-tag[data-status="verified|latest|exam|legacy"]`。
   - 封存盒：`#archive-box` > `.archive-jars` > `.archive-jar`（默认全折）。
2. **Flow-Quiz 范式（所有选择题 / 刷题页）**：`dental-materials/quiz.html`
   - 顶栏：`.desk-topbar`（`‹ 总入口` + 学科名 + 本科 `.desk-segment` + `☾/☀` + `⋯` 弹窗）。
   - `⋯` 弹窗固定 4 组：① `刷题模式（心流单题 | 整卷模拟）`、② `判题节奏（input#pref-auto-advance[data-flow-auto-advance] 默认 unchecked）`、③ `屏幕外观（跟随 | 暖纸 | 暖炭）`、④ `快捷动作（只练历史错题 + data-desk-transfer-slot）`。
   - 顶部进度：`.flow-progress-wrap`（4px 细条 + `第 1 / 10 题` + 右侧筛选折叠胶囊 `#filter-toggle`）。
   - 底部拇指浮岛：`.flow-dock`（左 `‹ 上一题` + `标待复习 / 有点蒙 · 记错题`，右主按钮 `下一题 →`）。
   - 10 题小结：`.flow-summary`（温和得分环 + `趁热重练错题` + `再来下一轮 10 题` + `切整卷看全部解析`）。
   - 键盘支持：`1–5` / `A–E` 选答案，`Space` / `Enter` 下一题，`←` 上一题。
3. **Atlas & Recall 范式（阅片 / 切片 / 图谱 / 翻卡自测页）**：`index.html`
   - 顶栏：`.desk-topbar`（`‹ 总入口` + 学科名 + 同科 `.desk-segment` + `☾/☀` + `⋯`）。
   - 影像/切片容器：`.panel.lightbox` 锁定暗室底色 `--desk-lightbox-bg`，文字与翻卡区使用暖纸/暖炭双主题。

---

## 三、既有 6 仓批量迁移作业顺序（Codex 执行清单）

完整页面元数据、所属范式、同科分段按钮与归档罐子定义全部在 **`design/pages-manifest.json`** 中，**按以下顺序逐批推进，改坏单页即回滚单页**：

### Batch 1 · `med-imaging-exam` 优先考试学科（先做马上要考的）
1. `dental-materials/index.html`（`guide` 范式，对接 `dental-materials/quiz.html` 的分段顶栏）
2. `patho/index.html`（`atlas-recall` 范式，切片图保持暗室底框）
3. `oral-finals/practice.html`（`flow-quiz` 范式）→ `oral-finals/index.html`（`guide`）
4. `psych/practice.html`（`flow-quiz`）→ `psych/terms.html`（`atlas-recall`）→ `psych/index.html`（`guide`）

### Batch 2 · `med-imaging-exam` 其余主线学科
5. `epi/quiz.html`（`flow-quiz`）→ `epi/index.html`（`guide`）
6. `diagnostics-finals/practice.html`（`flow-quiz`）→ `diagnostics-finals/index.html`（`guide`）
7. `quiz/index.html`（`atlas-recall`）→ `真题卡片.html`（`flow-quiz`）
8. `pharm/index.html`、`pharm/mock/index.html`（`flow-quiz`）→ `pharm/guide/index.html`（`guide`）
9. `premed/quiz.html`（`flow-quiz`）→ `premed/index.html`（`guide`）

### Batch 3 · `med-imaging-exam` 封存盒内旧版与补充页
10. `阅片速记.html`、`阅片列表.html`、`patho/lab-review.html`、`odontogenic/index.html`、`oral-finals/plan.html`、`oral-finals/materials.html`、`diagnostics-finals/plan.html`、`diagnostics-finals/materials.html`、`pharm/endodontic/index.html`、`pharm/perio/index.html`、`premed/environment.html`、`psych/guide.html`
    - 只需换上 `.desk-topbar`（加一枚柔和 `历史/补充版` 角标）+ 跑 `apply-study-desk.py` 注入 v3 CSS/Shell，不动原业务逻辑。

### Batch 4 · 其余 5 个学习台仓库（按 `pages-manifest.json` 的 `companion_repos`）
11. `diagnostics-atlas`：替换 3 页 `<style>` 为 v3 暖纸 + OLED 暖炭变量，保留 430KB 内嵌 WebP 与全部交互 JS；图谱画布暗室对比度不降。
12. `xinxiang-ecg-learning`：将 `src/style.css`、`src/anatomy.css`、`src/detail.css` 切到 v3 暖纸/暖炭变量，保持 3D 心脏与 12 导联波形清晰；必跑 `npm test`（16/16）与 `npm run build`。
13. `deepseek-quick-drill`：仅改 `app/assets/index.html` 的 `<style>` 接入 v3 暖纸/暖炭；**绝对不要碰 `probe/src/.../NativeDrillPage.java` 及本地未提交的 0.6.3 进度分享 WIP**。
14. `EforGla`：更新 `styles.css` 令牌与浮层到 v3 暖纸/暖炭，保留教室背景与黑板高对比；必跑 `node --test tests/regression.test.cjs`（19/19）。
15. `study-desk`：更新开源仓 `kb/web/index.html` 末尾覆盖层为 v3 暖纸/暖炭，保持 `#pointer-guide-canvas` 隐藏，同步至本机运行态 `D:\文献\AAA\大三\kb\web\index.html`；必跑 51 项 Python `unittest`。

---

## 四、一次性完整交付与强制验收门禁（禁止中途丢截图打断用户）

**交付铁律**：不要每做完一小批就停下来向用户丢几十张静态截图。请一次性连续完成 **Batch 2 + Batch 3 + Batch 4** 全部剩余迁移，并自行过完下列全部门禁后**直接提交、推送并交付可点击的线上活页链接**（若改动涉及高风险视觉结构，可先通过 `quad-agent-bridge` 发给 Antigravity 复核截图，**不要把 `_qa_v3/` 里的 PNG 列表发给用户**）：

```powershell
# 1. 注入最新 v3.1 CSS 与 Shell（并确保离线单文件自包含）
python D:\tool\med-imaging-exam-review\design\apply-study-desk.py

# 2. 跑契约静态检查（页眉无阅片越权、含 theme toggle、quiz 含 dock 与 auto-advance 开关）
python D:\tool\med-imaging-exam-review\design\apply-study-desk.py --verify

# 3. 跑全量双端（Desktop 1440×900 + iPad 820×1180）+ 双主题 + 跨页点击跳转与无重复导航自动实测
node D:\tool\med-imaging-exam-review\design\verify-desk-v3.mjs --no-screenshots

# 4. 字节核对所有内嵌题库 JSON / 图片数据与迁移前 100% 一致，清理任何临时截图目录，提交并推送 origin/main
```

> **提交前切记**：清理 `_qa_v3/`，绝不把临时截图提交进 Git 仓库；汇报时直接给出**可点开的线上 HTML 页面链接**与简洁改动表。

---

## 五、新项目 / 新学习台从 0 到 1 接入指南（未来所有新课照此执行）

以后不管新建哪一门新课、新刷题站或新独立仓库，**开工前先套这套模板，别从空白 CSS 写起**：

1. **直接复用共享样式与壳层**：
   - 在 `med-imaging-exam` 仓内新建页面：在 `apply-study-desk.py` 的 `PAGES` 和 `design/pages-manifest.json` 登记新页，HTML 只写语义骨架 + 极简局部布局，`<style id="study-desk-theme">` 与 `<script id="study-desk-shell">` 一律由 `apply-study-desk.py` 自动注入。
   - 在独立新仓库新建项目：直接拷贝 `med-imaging-exam/design/study-desk.css` 和 `study-desk-shell.js` 作为底层令牌与主题壳（或将其 CSS 变量段原样粘贴进 `<style>`），并在 `README.md` 标明 `Design System: Study Desk v3`。
2. **HTML `<body` 必写 4 个元属性**（让总入口「继续上次」自动接管）：
   ```html
   <body class="study-page"
         data-desk-page="<唯一ID>"
         data-desk-subject="<学科名>"
         data-desk-title="<页面短标题>"
         data-desk-kind="quiz|atlas|recall|guide">
   ```
3. **顶栏直接复制 `.desk-topbar` 标准骨架**（严禁自创导航栏）：
   ```html
   <header class="desk-topbar" role="banner">
     <div class="desk-topbar-inner">
       <div class="desk-topbar-left">
         <a class="desk-back" href="../learn/index.html"><span aria-hidden="true">‹</span>总入口</a>
         <span class="desk-brand-title">学科名</span>
       </div>
       <div class="desk-topbar-center">
         <nav class="desk-segment" aria-label="学科内切换">
           <a href="index.html">指南</a>
           <span aria-current="page">刷题</span>
         </nav>
       </div>
       <div class="desk-topbar-right">
         <button type="button" class="desk-icon-btn" data-desk-theme-toggle aria-label="切换日间或 OLED 夜间模式"></button>
         <button type="button" class="desk-icon-btn" data-desk-menu-toggle aria-expanded="false" aria-controls="page-popover" aria-label="更多设置">⋯</button>
         <div class="desk-popover" id="page-popover" data-desk-popover hidden>
           <!-- 外观 3 档 +（刷题页加模式/自动切题开关）+ data-desk-transfer-slot -->
         </div>
       </div>
     </div>
   </header>
   ```
4. **总入口登记规则**：
   - 主线页面挂在 `learn/index.html` 对应学科卡片下，必加类型标（`刷题`/`看图`/`背诵`/`指南`）与核验标（`✓ 已核验`/`最新`）。
   - 任何被新版替代的旧页、专项补题、独立日程页，一律移入底部 `#archive-box` 对应学科的 `.archive-jar` 中，**不删文件、不污染主视线**。
5. **收工视觉双检**：
   - Codex 写完逻辑与单测后，务必跑 `verify-desk-v3.mjs` 生成日间暖纸 + OLED 暖炭 + iPad 竖屏截图，交由 Antigravity 做多模态审美复核后再上线。

## 三门非核心课原题速刷（2026-12-20）

仅习概、医学心理学、预防医学接入 `rapid.html`。每科独立维护 `rapid.json`，用 `design/apply-study-desk.py` 将已核对的题目和 `design/rapid/` 下的模板、交互与样式内联。沿用全站外观、导航和动效设置。核心课仍走既有学习路径。

### 练习体验

- 打开就能试第一题。保留原题难度，按需看依据，明确要答案时直接给。错时只指出第一个差别。设置和完整范围按需展开。计数、判分与跳转留在内容流中。
- 支持跳过、随时停和在同一浏览器按科续做。保留页内输入和焦点，答对后自动翻题默认关闭。独立答对、提示后答对、查看答案和待回练分开记录。禁用存储时仍可练习，明确提示无法保存。
- 想继续时就近看出处、切回原卷、做下一组有依据的题。材料用尽明确收尾。末题不等于全做完，未核对题可接着做。不以打卡、惩罚或虚构进度催促。
- 课堂录音只用于安排题型和顺序。保留资料名、卷名、题号或课件页码。速刷合并重复题，原卷保留题次与选项顺序。选项换序按文字核对，禁止照搬字母。
- 判分需有公开答案、明确批阅、可核验同题映射或无冲突的随题附答。参考项、文字题、缺答和原标有疑点的题只自核。个人作答、成绩、账号、录音、私有链接及抓取原件不进入站点和仓库。

### 三科最短复习路线与补充练习

最值得保留的是暖纸和暖炭上清楚的一道原题。题号、出处紧挨题干，选项与操作对齐，答完无需切场。总入口首先给出一次能做的练习，顺序与题量按需展开。每组约 10 题，题组边界保护共享选项与同案小问。步长只用于分组，不代表命题概率。连续翻题不等待入场动画，连按反向仍能接着操作。

- 从 `learn/index.html#short-route` 进入。习概先试期中单选，再接作业多选、判断、填空。医学心理学先做期中共用备选与重现题，保留老师举例的原页入口。预防医学从老师重点的七章原题起步，原来的跨卷重现路线保留。第一组各 10 题，余下按实际数量显示。
- 原题主线只排期中和作业，三科分别为 117、51、231 题。专题和章测需要主动选择，分别另有 189、174、0 题。按原卷查题保留 845 个题次，顺序练习按内容与选项合并为 762 题。主线末尾显示核对结果、未核对项和可选去向，禁止自动进入章测或补充资料。
- `supplement/index.html` 是总入口内的独立项目。三个科目页与原题页复用各自的单一题源和模板，按 `paper.extra` 分开检索、答案表、跳题、错题和标记。按资料保留 475 个题次，去重并排除与原卷重复的题后依次为 3、316、105 题。课件、案例、材料卡均标来源。原例、按课堂题型选练的条目与实际发卷分别说明。
- 浏览器按科目和项目保存原题 ID 与结果。首次读取旧记录，保留旧键。查原卷与顺序练习各自续做。旧课件链接须落到补充页面的同一题。允许随时看答案、跳过、停下或接练不同原题。读过和掌握分开，不根据点击或停留推断答对。没有可核验的下一组就明说，禁止编题、强行连做、惩罚或制造欠账感。
- 验收时在 320、390 像素与桌面窗口检查暖纸、暖炭和减少动态效果。用触屏模拟与键盘直接答题，折叠与跳转不遮挡题干、选项和操作栏。换组再返回，检查页内草稿与当前题。补充目录能从总入口搜索到，返回主线后原有位置与错题数保持不变。核对每个题源的文字、原序选项、答案和首次反馈，再走到组末，确认未核对题没有算成答对。

### 具体例子与验收

- 习概两份作业第 1 题和副本第 8 题的选项次序不同，检查各自答案文字和错题记录。主线按题型入口与专题测验分开，标注填空与作业原空可分开练。同题干但选项改变的两个版本独立判分、独立记错，可连续对照。
- 医学心理学从期中卷（三）第 42 题的共用备选开始。先试 10 道共用备选与 7 道重现题。补充练习内的 25 项含 4 段评估原例、12 条名词和 9 个案例小问。原例结束后能自选接练名词，不重复播放原例。案例草稿回看可见且不写入浏览器存储。评估方法的四段案例对照第八章第 7 页红字位置，检查 PDF 提取顺序与画面顺序的差别。
- 从预防医学全部原题进入跨卷重现，停在期中第 6 题后刷新仍应落在期中第 6 题，不能被同题作业版本替换。七、十四、十五章作业第 23 题和职业卫生第 36 题给出有出处的建议，分别为 A 与 ACD，不计对错。第六章课件第 57、59 页须同时保留原标和核对依据。
- 答案表按原卷题号显示答案文字和本卷字母。允许单独查看建议或分歧题。查表不写作答记录。返回题目时保留原输入。例子包括心理学 5.6 章测第 9 题，按第四章课件第 55 页的“3 岁”选 D，不能套用“1～3 岁”近题的 C。题库与课件有分歧时并列两处口径。缺答案仍须安全降级。
- 心理学题库对照须落在当前可见题干。近题标明差异。带争议标记的课件题回到旧题库也走参考核对，保留原标与附解，不能自动加错题。验收时从《心理学基础（一）》P49 跳回 2022 年暗适应题，选 D 后仍能展开原标 A，再由依据链接回到 P49。
- 交付前跑 `python design/apply-study-desk.py --check`、`python design/apply-study-desk.py --verify`、`node design/verify-desk-v3.mjs`、`python design/rapid/test_rapid.py` 和 `python design/december/test_navigation.py`。检查三科隔离、原卷去重与同题换序、错题回练、跳题、缺数据、窄屏和深浅外观。发布后从总入口回点三科主线、章测与补充项目，核对线上题库与发布版本。

### 预防医学第 9 单元重点梳理（2026-12-27）

保留暖纸、暖炭上清楚的一道原题和答完才出现的一条辨别线索。减少选择和无关信息，保留原卷难度、选项、来源和判分。答错只提示第一处差异。可跳过、停下、原位续做，也可看讲解、核对原卷或接着练下一组。做完有来源的题就说明已到末题，不加打卡、处罚或虚构进度。

- 只在预防医学原题页注入 `design/rapid/premed-focus.json` 的索引。核对讲解时记录单元、分秒、相应题号和补核课件页。讲解顺序与选题顺序分开，禁止用视频标题代替内容核对。例子是 9.1 的物理因素归入第五章，9.3 的比较表对照第六章课件第 236 页。视频、转写、账号及班级信息均留在本机。
- 通过 `?set=focus` 进入，第一组 10 题覆盖七章。只按已核实的期中和作业原卷选题，无直考题就留讲解。选题总数包含在原卷内。填空和无标准答案题只自核。第 22 题保留满分批阅“社会动员”，答后对照 9.1 的 15:27。医保课堂例题单列并先收起步骤。
- 用 `python design/apply-study-desk.py` 生成指南和速刷页。构建校验时间、题号、同题去重、证据类型及首组覆盖。浏览器逐题检查七章首组、后续各组与跳转，答前不泄露答案，错题和标记按当前范围筛选。原卷与重点共享同题记录，分别记住位置。补充练习继续独立。缺少重点索引时仍能按原卷练。
- 验收需在窄屏和桌面检查题干、选项、原题号、讲解时间、展开位置和返回路径，核对考前入口与交卷归档。讲解页有原题可就近练，无题的地方允许直接停下。

### 考期与已考归档

保留暖纸与暖炭上清楚的先后顺序。首屏有一个可做的动作，日期紧随科名。手机收起近期安排时仍显示下一场，打开可核对起止时间。已考资料折叠保留，可搜索、回看、继续原题。保留题目难度与原始出处，按需查看提示，答错先看第一处差别，可跳过、暂停或再练下一组。材料用尽就提示结束。归档不产生答题记录或完成进度。

- 考试安排取自 2026 年 12 月 20 日核对的日历，统一换算为北京时间。只收录学习台已有考试和活动的名称、起止时间及学习入口，不保存日历账号、事件标识、地点、座位和备注。公开页不访问私人日历。
- 习概、医学心理学、预防医学的日期与时间取自 `design/december/plan.json`。其他场次和三科关联键在 `design/exams/events.json`。后续改期在相应源文件更正，重新运行 `python design/apply-study-desk.py` 和验收。生成器给日程、归档和计划页写入相同的时段。`asOf` 供静态快照复现，不固定运行时的时钟。
- 日期按 UTC+8 跨日。到开考时显示进行中，到结束时收进已考。前台使用边界计时，后台回到前台和再次打开时重新判断。科目数、日程数分开计算。口组病实验切片和理论各自归档。活动没有学习页时只计入日程。
- 优先接着尚未结束的科目练。上次练的科目已考完时，保留归档内的继续入口，首页推荐最近一门。12 月 22 日 14:00 习概原题与同科补充一起归档，医学心理学接续。12 月 29 日 14:00 三科路线和补充总入口收起，仍能从原链接定位。次年 1 月 8 日 10:30 之后可查全部归档。日程状态与用户答题记录互不改写。
- 验收用 `python design/exams/test_schedule.py` 和上节回归。固定发布时点的五科布局，再把浏览器时钟移到每场结束和跨年，检查北京时间零点、结束前一毫秒、准点移动、重复唤醒、回拨、搜索、从原链接进入、错题和进度、学习码及存储不可用。检查窄屏与桌面深浅外观。待考数随时间变化，五科只适用于发布快照。
