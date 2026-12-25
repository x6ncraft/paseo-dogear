<div align="center">
  <img src="assets/icon.png" width="84" height="84" alt="Dogear · 折角" />
  <h1>Dogear · 折角</h1>
  <p><strong>被打断的会话，留个折角 · Paseo 多主机会话跟进侧栏</strong></p>
  <p>
    <a href="https://github.com/x6ncraft/paseo-dogear/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/x6ncraft/paseo-dogear/ci.yml?branch=main&style=flat-square&label=CI&color=033F39&labelColor=18181b" alt="CI" /></a>
    <a href="https://github.com/x6ncraft/paseo-dogear/releases"><img src="https://img.shields.io/github/v/release/x6ncraft/paseo-dogear?style=flat-square&color=033F39&labelColor=18181b" alt="Release" /></a>
    <a href="https://paseo.sh/plugins/x6ncraft/dogear"><img src="https://img.shields.io/badge/Paseo-%3E%3D0.22.4-FE6301?style=flat-square&labelColor=18181b" alt="Paseo >=0.22.4" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-033F39?style=flat-square&labelColor=18181b" alt="MIT License" /></a>
    <img src="https://img.shields.io/badge/platforms-Desktop%20%C2%B7%20Web%20%C2%B7%20iOS%20%C2%B7%20Android-27272a?style=flat-square&labelColor=18181b" alt="Platforms: Desktop · Web · iOS · Android" />
  </p>
  <p>
    <a href="README.md">English</a> · <strong>简体中文</strong>
    &nbsp;&nbsp;|&nbsp;&nbsp;
    <a href="https://paseo.sh/plugins/x6ncraft/dogear">官方插件市场</a> · <a href="#安装">安装</a> · <a href="#核心特性">核心特性</a> · <a href="#多主机共用">多主机共用</a> · <a href="#隐私与安全边界">隐私与安全边界</a> · <a href="#设计与打磨">设计与打磨</a> · <a href="CHANGELOG.md">更新日志</a>
  </p>
</div>

<p align="center">
  <img src="docs/hero-zh-CN.png" width="100%" alt="Dogear · 折角 —— 看过，不等于办完。点开回复，会话仍留在待处理；想晚点再看，就留个折角。" />
</p>

在 Paseo 里同时开好几个 Agent 干活时，经常点开一条回复刚扫了两眼，就被消息、电话或另一个窗口打断；等切回来，未读小圆点已经消失，那条只看了一半的会话也就顺手忘在了脑后。**Dogear · 折角** 把「点开看过」和「真正处理完」拆开，将已连接主机上的会话汇总到同一个侧栏里：点开回复不会把它从 **待处理** 清掉，直到你设为 **稍后处理** 或 **标为完成**。

| | |
| --- | --- |
| **看过 ≠ 处理完**<br/>点开阅读、改名或重开已关闭标签页恢复历史时，会话都稳留原栏，每条标记只针对当前这一轮。 | **待输入与待授权置顶**<br/>提问、计划确认（**待输入**）与权限请求（**待授权**）自动置顶高亮，即便设了稍后或是隐藏子会话也会浮出。 |
| **全程连续计时**<br/>**进行中** 从发出请求起连续计时，跨子会话等待与中途补充指令均不归零；空转心跳不会误占活跃态。 | **定时任务自动回队列**<br/>定时运行产生新完成提醒后，会自动从 **已完成** 或 **稍后** 回到 **待处理**，点开看一眼也不会消失。 |
| **稳态不乱跳 · 整行直拖**<br/>默认按 **入队顺序** 稳态排列，点开查看绝不乱跳；桌面端直接拖动分组或会话整行（或按 `Alt+↑/↓`）即可手动调序。 | **多端同步 · 零正文读取**<br/>服务端仅 7 行设置注册代码，手机与电脑共用处理状态和排序，不读任何聊天正文、不发外网请求。 |

## 安装

客户端与主机端均需 Paseo `0.22.4` 或更新版本（目标主机需开启插件开关）。

直接从 [Paseo 官方插件市场](https://paseo.sh/plugins/x6ncraft/dogear) 安装（或在 Paseo **设置 → 插件 → 浏览** 中搜索 **Dogear**）：

```bash
paseo plugin add x6ncraft/dogear
```

也可以直接从 GitHub 安装：

```bash
paseo plugin add github:x6ncraft/paseo-dogear
```

启用后，点击侧栏顶部的 **Dogear · 折角** 即可进入，也可从「设置 → 侧栏 → 侧栏视图」或命令中心（`Cmd+K` / `Ctrl+K` 搜「折角」或「待处理」）随时切换；点右上角的向上收起图标即可回到 Paseo 默认侧栏。

## 核心特性

<p align="center">
  <img src="docs/workflow-zh-CN.png" width="100%" alt="轮到谁了？待输入与待授权高亮、进行中实时计时、稍后处理定时返回" />
</p>

### 状态流转、人工介入与定时任务

Dogear 同时结合最近一次用户提问（`lastUserMessageAt`）与 Paseo 完成提醒（`attentionTimestamp`）识别新回合；平时点开阅读、重命名，或是重开已关闭标签页加载历史记录时，都不会让会话乱跳分栏或让父会话短暂闪入「进行中」。

| 事件 | 所在分栏 |
| --- | --- |
| 现有或刚答完、本轮尚未标记的会话 | **待处理** |
| 点开阅读、重命名或重开已关闭的标签页 | 保持原栏不变 |
| Agent 正在运行、执行后台任务，或在等同一工作区内的子会话 | **进行中**（右侧实时显示连续耗时） |
| 等待回答问题或确认计划（**待输入**）、等待权限批准（**待授权**） | **待处理**（高亮置顶，即便原本在「稍后」或是隐藏子会话也会浮出） |
| 设为 **稍后处理** 并选定返回时间 | 暂入 **稍后**，到点自动放回 **待处理** |
| 将本轮 **标为完成** | **已完成**（不改动 Paseo 原生已读状态） |
| 继续追问，或定时任务跑完产生新回复 | 运行时进入 **进行中**，完成后自动回到 **待处理** |

- **卡住等人的事绝不漏掉**　只要 Agent 在等你回答问题、确认计划（**待输入**）或批准命令权限（**待授权**），会话都会回到 **待处理** 前排并以琥珀色左缘高亮，连平时折叠隐藏的子会话也会自动浮出；回应之前完成与稍后按钮自动锁定，防止误消。
- **连续任务计时与子会话联动**　**进行中** 从你发出任务起算，等待子会话与中途补充指令均接着计时；已标为完成或稍后的任务自动运行、或无用户提问的子会话则按本次运行起点计时。同工作区子会话运行时父会话保持在 **进行中**（即使子会话已隐藏）；跨工作区子会话仅在 Paseo 明确报告等待时才联动父会话。
- **定时任务友好**　收到 Paseo 的新完成提醒后，即使原本在 **已完成** 或 **稍后**，会话也会自动回到 **待处理**，点开看过依然保留。仅开启心跳而无实际任务运行的会话不会常驻 **进行中**。若定时任务配置为每次新建会话，请关闭 **Archive on finish**（完成后归档），以便工作区留在侧栏继续跟进。

### 分组、稳态排序与自由拖拽

<p align="center">
  <img src="assets/sidebar-zh-CN.png" width="100%" alt="Dogear 中文界面：按工作区分组与显示菜单" />
</p>

点右上角的 **显示** 可按当前设备习惯调整视图（桌面端支持连续点选多项，点外部或按 `Esc` 收起）：

- **分组**　默认按 **工作区** 单行 `30px` 紧凑展示（多主机并列时自动标明主机，收起分组时显示条数）；也可切为按 **项目** 分组（未归属项目的会话列在 **无项目** 下）或 **不分组**。
- **排序**
  - **入队顺序**（默认）　按提问时间、「稍后」到期时间或定时任务完成时间稳态排列，点开看一眼或改名绝不乱跳。
  - **最近活跃**　按最近活动时间排列。两种自动排序均优先展示待输入、待授权与出错会话，并将 **稍后** 页按最早到期时间排列。
  - **手动**　桌面端直接拖动任意工作区标题、项目标题或会话整行（或聚焦后按 `Alt+↑/↓`），首次移动即自动冻结当前顺序并切为「手动」，工作区与项目的分组顺序各自独立保存；手机端切到「手动」后，点会话旁「…」即可 **置顶**、**上移** 或 **下移**。
- **主机与子会话**　多主机时可在 **主机** 下按单台设备筛选（内联显示连接状态；离线提示与重试入口均对齐侧栏网格，主机较多时列表自动限高不遮挡重试按钮）。勾选 **显示子会话** 可展示同工作区内父会话仍在的子会话；跨工作区、跨主机或父会话已归档的会话默认直接显示。

### 悬停透视、输入框胶囊与 8 秒撤销

<p align="center">
  <img src="assets/actions-zh-CN.png" width="100%" alt="悬停说明、深色模式与底部 8 秒撤销确认条" />
</p>

- **零噪音悬停卡片**　桌面端在工作区标题上停顿可查看项目、主机、Git 分支与目录；在会话标题上停顿可查看完整标题、模型、主机、目录及待处理请求的标题，无需把元数据平铺在列表行里抢视线。
- **8 秒撤销与输入区胶囊**　侧栏每次更改状态都会在底部保留 8 秒带版本校验的 **撤销** 条。安装插件那台主机上的会话还会在聊天输入框上方显示 Dogear 状态胶囊；其他主机的会话直接在侧栏操作即可。

## 多主机共用

> [!TIP]
> **推荐拓扑：只在一台常在线的主机上安装一次。**
> 将 Dogear 装在你的主力桌面机或常驻服务器上，让笔记本和手机都连接这台主机并信任插件。侧栏会自动汇总当前设备已连接的**所有在线主机**上的会话，同时让所有设备共用同一份 **稍后**、**已完成** 记录与手动排序。

- **无需多机重复安装**　每台安装了 Dogear 的主机各自独立保存记录，彼此不会自动同步。
- **离线表现**　安装 Dogear 的主力主机离线时，Dogear 侧栏暂不可用；其他已连接主机离线时，侧栏只做安静的内联离线提示，不影响其余主机正常跟进。
- **本地时钟计算**　**稍后处理** 的返回时间按执行该操作那台设备的本地时钟计算。

## 隐私与安全边界

Dogear 需要同时跨个人主力机与工作电脑日常运行，因此把信任边界压到了最窄且完全可审计：

| 边界 | 具体行为 |
| --- | --- |
| **服务端仅 7 行代码** | [`index.server.ts`](index.server.ts) 仅调用 `server.registerSettings(board)` 注册 Zod 校验后的配置文档。**无 RPC、无生命周期 Hook、无子进程、无本地文件读写、无任何网络请求。** |
| **只读摘要，不碰正文** | 仅通过 Paseo SDK 读取会话/工作区/项目摘要、主机名、状态、本轮起点、待处理请求类型与标题、`lastUserMessageAt` 及 `attentionTimestamp`，**绝不读取任何聊天记录正文**。 |
| **分层存储** | 安装主机仅保存主机/会话/工作区/项目 ID、提问与提醒时间戳、返回时间、错误标记及手动排序顺序（含其他已连接主机的会话标识）；各设备在本机独立保存分组、排序与筛选偏好。 |
| **零越权修改** | 绝不替你发送消息、批准权限、改动 Paseo 原生已读状态或归档会话。 |

> [!NOTE]
> 按 **主机** 筛选只改变当前列表显示的范围；Dogear 仍通过 Paseo 同步所有在线主机的会话摘要，以确保顶栏计数与到期回归准确无误。

## 设计与打磨

<p align="center">
  <img src="docs/craft-zh-CN.png" width="100%" alt="少些噪音，多些留白：第 4 版 vs 现版 16 / 40 / 16 px 严格对齐网格" />
</p>

这个插件源于在两台 Mac 上同时开八个 Agent 干活时的真实痛点——上线 `v0.3.0` 前，对着实机截图做过多轮不留情面的减法：

- **为高频余光扫视做减法**　早期构建在每条会话下挂了第二行模型名、常驻显示 `已完成 37`、分组间画满分割线、还在每个子工作区前重复贴父项目色块。实机高频扫视证明这些全是干扰注意力的噪音：最终砍掉行内模型名，将工作区视图压缩为 `30px` 单行；隐藏 `0` 计数并永久去掉 `已完成` 总数；删光分割线，改用展开 `12px`、收起 `2px` 的疏密留白自然分区。
- **`16 / 40 / 16 px` 严格双左轴网格**　折叠箭头、项目徽标、降噪后的 `14px` Provider 图标（静态透明度 `0.72`）、顶栏按钮与离线/重试提示统一收束在两条干净的纵轴上，窄至 `238px` 侧栏依然严丝合缝，移动端完整保留 `44pt+` 触控行高。
- **克制的情绪价值**　图标里橙色的书页折角同时也是小狗垂下来的一只折耳（见 [`BRAND.md`](BRAND.md)），在 [`client/brand.ts`](client/brand.ts) 中按 `15–21px` 界面小标与 `42px` 原比例空状态标做了两档光学精修。日常操作按钮与撤销回执全部退回跟随主题的单色图标，把那只闭眼睡觉的小狗专门留给所有待办真正清零的时刻。

<details>
<summary><strong>本地开发与测试</strong></summary>

基于 Node.js `22.18+`、npm 与 Paseo 官方支持的运行时模块（`react`、`react-native`、`@tanstack/react-query`、`zod`、`@getpaseo/plugin`）构建，无构建脚本与第三方运行时依赖。

```bash
npm ci --ignore-scripts
npm run typecheck
npm test
```

在本地源码目录中直接安装并热重载调试：

```bash
paseo plugin install "$PWD" --id dogear
paseo plugin reload dogear
paseo plugin ls dogear
```

如需暂停使用但保留主机上的处理记录，切回默认侧栏后执行 `paseo plugin disable dogear` 即可（执行 `paseo plugin remove dogear` 会一并清除该主机上保存的插件记录）。市场清单说明见 [`OVERVIEW.zh-CN.md`](OVERVIEW.zh-CN.md)，品牌语感与图标规范见 [`BRAND.md`](BRAND.md)。

</details>

---

<p align="center">
  <a href="LICENSE">MIT</a> © <a href="https://github.com/x6ncraft">x6ncraft</a>
</p>
