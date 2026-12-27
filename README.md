# 晞汐的学习台

[学习总入口](https://sarkazcollegewisadel.github.io/med-imaging-exam/learn/)按学科收纳复习资料和练习。各科范围与待补内容见[审阅记录](design/帮学入口与审阅.md)。

## 设计起点

**降低迈出第一步的门槛。** 如果我现在只想想一道题，打开这门课就应该能开始。每多一个要先做的决定，就多了一次退出的机会。

- **一次只学一科。** 顶栏只放本科的入口。跨科日程单独放在总入口的「近期安排」，学完一节就停在这里。
- **先让人想起来一点。** 自测首屏给出一个具体问题。例如「刚进诊室时消毒水味很重，待久了却不明显了。为什么？」心里想一句就能看思路。无需先选模式、填答案或读完整计划。
- **答案留在眼前。** 先解释判断依据，再由学习者决定要不要看完整对照题、翻出处、留着回看或继续下一张。大纲、整套题量、进度和考试信息按需展开。
- **让进度在背后帮忙。** 记住上次的位置，复习时优先挑出想再看的题。首屏不给出欠了几道、还剩几科的提醒。

验收时用手机直接打开一门课。第一屏能否看清问题，点一次能否看到解释，合上页面时能否放心停下？具体交互见[认知负荷与渐进展开规范](design/CODEX_MIGRATION_SPEC.md#L10)。

## 分科学习入口

| 科目 | 仓库目录 | 在线学习 |
|---|---|---|
| 医学影像学 | [阅片工作台](index.html)、[重点阅片](quiz/) | [打开阅片工作台](https://sarkazcollegewisadel.github.io/med-imaging-exam/) |
| 口腔临床药物学 | [pharm/](pharm/) | [打开药物学](https://sarkazcollegewisadel.github.io/med-imaging-exam/pharm/) |
| 临床流行病学 | [epi/](epi/) | [12 月 4 日串讲与四格表](https://sarkazcollegewisadel.github.io/med-imaging-exam/epi/) · [236 道原卷题](https://sarkazcollegewisadel.github.io/med-imaging-exam/epi/quiz.html) |
| 口腔组织病理学 | [oral-finals/](oral-finals/)、[patho/](patho/)、[odontogenic/](odontogenic/) | [打开期末学习台](https://sarkazcollegewisadel.github.io/med-imaging-exam/oral-finals/) · [切片图谱](https://sarkazcollegewisadel.github.io/med-imaging-exam/patho/) |
| 诊断学 | [diagnostics-finals/](diagnostics-finals/) | [打开诊断学](https://sarkazcollegewisadel.github.io/med-imaging-exam/diagnostics-finals/) |
| 习概 | [xigai/](xigai/) | [自测卡与专题大纲](https://sarkazcollegewisadel.github.io/med-imaging-exam/xigai/) |
| 医学心理学 | [psych/](psych/) | [自测卡](https://sarkazcollegewisadel.github.io/med-imaging-exam/psych/final.html) · [总览](https://sarkazcollegewisadel.github.io/med-imaging-exam/psych/) |
| 预防医学 | [premed/](premed/) | [老师视频题](https://sarkazcollegewisadel.github.io/med-imaging-exam/premed/index.html#video) · [只练单选](https://sarkazcollegewisadel.github.io/med-imaging-exam/premed/index.html?mode=single#video) · [配套原题](https://sarkazcollegewisadel.github.io/med-imaging-exam/premed/rapid.html?set=focus) · [七章讲解](https://sarkazcollegewisadel.github.io/med-imaging-exam/premed/index.html#teacher) · [自测卡](https://sarkazcollegewisadel.github.io/med-imaging-exam/premed/final.html) |
| 口腔材料学 | [dental-materials/](dental-materials/) | [打开口腔材料学](https://sarkazcollegewisadel.github.io/med-imaging-exam/dental-materials/) |

[12 月 15–29 日复习日程](https://sarkazcollegewisadel.github.io/med-imaging-exam/learn/december.html)可单独查看。直接打开单科也能开始练习。

[跨设备学习记录](design/跨设备学习记录.md)说明如何复制给 DSH，以及把 iPad、安卓和电脑上的学习记录导入本机 Study Desk。

## 统一设计与更新

全站唯一共享视觉体系为 **Study Desk v3.2**。暖纸与 OLED 暖炭配色、顶栏和折叠组件分别由 [study-desk.css](design/study-desk.css) 与 [study-desk-shell.js](design/study-desk-shell.js) 管理。页面登记在 [pages-manifest.json](design/pages-manifest.json)，由 [apply-study-desk.py](design/apply-study-desk.py) 注入共享资源，供离线页面复用。

1. 在本仓库 `med-imaging-exam` 的对应科目目录内维护大纲、工具和练习，并登记页面、接好学科顶栏与学习总入口。学科内容禁止另建独立 GitHub 仓库或自创一套配色。学习类 Codex 任务统一在「总复习的学习帮助」（`01a20e77`）推进。
2. 更新共享样式或外壳后，运行生成器和校验，再按实测范围提交。
   ```sh
   python design/apply-study-desk.py
   python design/apply-study-desk.py --verify
   git diff --check
   ```

## 医学影像学 · 阅片考试复习

> 长沙医学院 医学影像学（口腔、中医、康复等专业）阅片专项复习材料
> 范围来自学习通 17 份章节 PPT（1,345 页）、两套已批阅作业和本地留存的教师课件《最重要》。
> 作业答案按学习通批阅复核。课件图保留页码，按教师原题、原图注或章节正文给出参考。

### 在线访问（iPad / 手机可直接打开）

- **阅片工作台** → [打开学习台](https://sarkazcollegewisadel.github.io/med-imaging-exam/)
  92 张课件页，已校对出处。按课程重点排列，可按系统或关联平台题点筛选，支持灯箱放大。
- **重点阅片与课件复习** → [22 道重点阅片及 16 道章节回练](quiz/index.html)
  《最重要》22 页全部可练，保留原课件页码。另有 6 道章节 PPT 原有设问和 10 道按章节内容编写的回练。
- **按章节浏览** → [阅片列表.html](阅片列表.html)
  保留原来的全片列表、显示答案开关和复制带答案选项。
- **40 道真题 × 对应片子** → [真题卡片.html](https://sarkazcollegewisadel.github.io/med-imaging-exam/%E7%9C%9F%E9%A2%98%E5%8D%A1%E7%89%87.html)
  平台「阶段性测试一 / 二」各 20 题，题干、选项、平台判分与历史作答原样保留。默认按考试侧重排，可切回原卷。
- **纯文字速记** → [网页阅读](阅片速记.html) · [Markdown 原文](阅片速记.md)

### 怎么用

1. 首轮做《最重要》22 题，顺序为呼吸 7、中枢 6、骨肌 4、泌尿 5。按部位、征象、诊断自测。
2. 第二轮回到 PPT 原有设问与掌握项。先补总论复习题，以及循环正常片、冠心病、二尖瓣狭窄和房间隔缺损。
3. 最后做 40 道平台原题，并回到 92 张工作台整组查漏。作业关联与 PPT 明列要求作为排序依据。

### 内容结构（92 张）

| 系统 | 张数 | 重点 |
|---|---|---|
| 呼吸 | 43 | 肺癌四征（分叶/毛刺/胸膜凹陷/血管集束）、横S征、胸腔积液三量、气胸、支扩印戒征、肺结核三不均匀、阅片陷阱 |
| 骨肌 | 24 | 骨折线、骨膜反应（放射状 vs 层状）、Codman三角、骨软骨瘤、椎间盘突出三型、脱位 |
| 中枢 | 11 | 硬膜外 vs 硬膜下、脑出血、脑梗死分期、DWI、腔隙性梗死 |
| 消化 | 7 | 龛影/憩室/充盈缺损、食管癌、膈下游离气体、牛角型胃 |
| 泌尿 | 4 | KUB 结石、鹿角形结石、输尿管结石 |
| 循环 | 3 | 主动脉夹层、缩窄性心包炎、肺栓塞 |

### 标记说明

- ★ **关联平台题点**（20 张）。平台两套作业本身无嵌图，工作台用教师课件中的相关示例。
- **阅片陷阱**（8 张）：胸大肌、胸锁乳突肌、乳房似肺炎/似胸腔积液、乳头、肋软骨钙化、奇叶、颈肋——看着像病、本质是正常结构或变异
- ⚠️ **非典型影像片**：该页为示意图或照片，已在页面标注

### 来源校对

1. 2026-11-30 核对 40 道学习通原题与 92 张课件页。89 张在本页有图注，另 3 张引用相邻讲解页。集中阅片课件《最重要》按原始 22 页核对。
2. 从 3.2 原 PPT 恢复第 79–81、96 页的图像。第 96 页对应胸膜肥厚、粘连和钙化。阶段题 1-20 已配中枢第 97 页的亚急性晚期血肿，第 98 页独立练慢性期。
3. 平台题仍按原判分。厚壁空洞的 3 mm 边界、常规检查的适用场景、骨膜反应等在对应题后说明课件口径。

### 技术说明

- 单文件 HTML，图片 base64 内嵌，**断网可开**
- 各科帮学页面的设计规范、页面清单和样式更新方法见 [统一设计工作笔记](design/工作笔记.md)。
- 课件图按原页核对。部分原图的病例标识已在页边遮去。

### 声明

本仓库仅供个人学习复习使用。所有影像与文字版权归长沙医学院放射诊断教研室及相关课件作者所有，不用于任何商业用途。
