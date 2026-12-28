# 更新日志

本项目遵循 [语义化版本](https://semver.org/lang/zh-CN/)。每个版本标注**实测通过的 DSH 宿主版本**——
这是判断"要不要跟着官方升级"的唯一依据。

## 兼容性对照表

| 插件版本 | 命令行 `dsh web` | 官方桌面端 | 备注 |
|---|---|---|---|
| 1.3.1 | 0.4.0-rc.1 ✅ | 0.4.0-rc.1 ✅ | 修复渲染失败残留 SVG、离线内联引擎启动；修复见 Issue #1 |
| 1.3.0 | 0.1.5-rc.1 ✅ | 0.2.0-rc.2 ✅ | 内联引擎离线兜底 + 加载超时 |
| 1.2.2 | 0.1.5-rc.1 ✅ | 0.2.0-rc.2 ✅ | 双宿主元数据与清理修复 |
| 1.2.1 | 0.1.5-rc.1 ✅ | 未验证 | 流式输出重复渲染修复 |
| 1.2.0 | 0.1.0-rc.8 ✅ | 未验证 | 首个可用版本 |

> 两个宿主在客户端插件契约上完全一致（`dsh-client-modules` / `dsh-client-ui-conversation` /
> `dsh-cordis-client-runner` 已实测比对），因此同一份代码无需分支即可双端运行。

---

## 关于历史版本的 GitHub Release

本仓库的 **tag 是完整的**（`v1.2.0` / `v1.2.1` / `v1.2.2` / `v1.3.0`），
但 **Releases 页面只发布 `v1.3.0` 及以后的版本**。

这是**有意为之**，不需要"补齐"：

- tag 永久保留，随时可 `git checkout v1.2.2`，代码历史不会丢；
- **没有人需要安装旧版**——插件装上最新版即可，不存在回退场景；
- Releases 页面只留正式发版公告，比堆一屏旧版本更好读；
- 完整的逐版本改动记录就是本文件（`CHANGELOG.md`），它才是版本档案。

> 分工：**Releases = 发版公告，CHANGELOG = 完整档案**。
> 若将来确实需要重新分发某个旧版本，再对那个 tag 单独执行
> `node scripts/publish-github-release.mjs <tag>` 即可（脚本会从本文件对应小节取说明）。

---

## [1.3.1] - 2026-12-28

修复 [Issue #1](https://github.com/timedomain1/dsh-mermaid-renderer/issues/1) 报告的两个问题。

### 修复

- **渲染失败时错误占位 SVG 残留在页面底部**：Mermaid 的 `render()` 失败时会把错误 SVG 直接挂到
  `document.body`，卡片重试、并发渲染时这些占位元素会在页面底部累积。
  现在每次渲染都使用独立的临时容器（`position:fixed; inset:0; visibility:hidden`，并保留布局供 Mermaid 测量），
  传入 `mermaid.render(id, text, container)`，并在 `finally` 中移除该容器。
  错误提示、重试按钮和并发图表互不干扰。

- **外部 CDN 不可用时内联引擎启动失败**：`INLINE_ENGINE()` 内的 `var __esbuild_esm_mermaid_nm` 在函数作用域中，
  原实现函数末尾的 `globalThis.__esbuild_esm_mermaid_nm[...]` 读不到它，离线路径因此抛错。
  构建脚本现在把引擎末尾的全局赋值改写成 `return __esbuild_esm_mermaid_nm["mermaid"].default;`，
  `loadInlineEngine()` 直接使用 `INLINE_ENGINE()` 的返回值，不再依赖 `window.mermaid`。

### 测试

- 新增 `scripts/test-render-cleanup.html`：真实浏览器中验证错误卡片、重试、`document.body` 无残留、
  并发渲染期间互不干扰；新增 `scripts/test-offline-engine.html`：CSP 阻断 jsDelivr / unpkg 后验证内联引擎可渲染。
- `scripts/test-inline-engine.mjs` 改为提取并调用生成的 `INLINE_ENGINE()` 函数（与客户端实际调用路径一致），
  不再在全局作用域执行函数体（原测试因此漏掉了离线启动缺陷）。
- 新增 `scripts/run-browser-tests.mjs`：本地 HTTP 服务 + 无头 Chrome/Edge 运行上述两个页面，输出 PASS/FAIL。
- 在真实 DSH `0.4.0-rc.1` Web 界面（无头 Chrome）验证：正常渲染、错误 SVG 清理、重试、并发隔离、
  阻断 CDN 后的离线内联渲染全部通过；普通浏览器另行验证两个回归页全部 PASS。
- 兼容性：`0.4.0-rc.1` 实测通过（命令行 web 与官方桌面端宿主）；`0.1.5-rc.1` / `0.2.0-rc.2` 未复测（1.3.0 时通过）。

> 说明：本修复随包发布，用户正常安装/升级到 1.3.1 即包含，无需额外补丁。

---

## [1.3.0] - 2026-10-11

### 新增

- **离线兜底：内联 Mermaid 引擎**。引擎随 `lib/client.js` 一起分发，断网或网络受限时图表仍可渲染。
  引擎加载顺序变为：`window.__DSH_MERMAID_URL__`（自定义镜像）→ jsDelivr → unpkg → **内联引擎**。
- 引擎末尾自带 `globalThis["mermaid"] = …`，内联后无需额外包装即可被发现。

### 变更

- 外部源加载加入 **8 秒超时**（`CDN_TIMEOUT_MS`），离线时不再等待浏览器默认的长时间超时；
  超时与网络错误一样，继续尝试下一个源。
- 引擎初始化逻辑抽为 `initEngine()`，外部源与内联引擎共用同一套美化默认值。

### 为什么引擎必须内联，而不能作为独立文件按需加载

DSH 每个插件**只暴露一个资产路径 `client.js`**：宿主路由形如
`/plugins/${resource.id}/${resource.fileName}`，而 `fileName` 恒为 `"client.js"`；CLI 侧更是直接硬编码。
`package.json` 里**没有**声明额外静态资源的字段；`dsh.client.external` 只对"已注册为客户端模块的包"生效，
对第三方普通库无效。

所以 3.4 MB 的引擎只能内联进 `client.js`，**会计入该文件的体积**（构建后约 3.43 MB）。
这是当前宿主架构下的取舍，不是实现上的偷懒。若将来官方支持插件附带静态资源，应改为按需拉取。

### 这 3.43 MB 会被反复下载吗？——不会

宿主对插件 bundle 的响应头是 `cache-control: public, max-age=31536000, immutable`，
且 bundle 的 URL 带**内容指纹**（combo revision）。因此：

| 场景 | 是否重新传输 |
|---|---|
| 不升级插件、反复打开或重启宿主 | **否**——URL 未变，浏览器（含 Electron）直接用强缓存 |
| 升级插件（内容变化 → 指纹变化） | 是，仅一次；之后再次缓存 |
| 清空浏览器缓存 / 换浏览器 | 是，仅一次 |
| 桌面端（Junction 链接到本机源码） | 不经过网络，从本机磁盘读取 |

注意：插件的 bundle 位于启动清单的 `application` 预加载批次，**与 `dsh.client.immediately` 无关**——
`immediately` 决定的是"何时物化（执行）factory"，不是"何时下载"。因此每个客户端插件的 bundle
都会随页面启动被请求一次，随后由缓存接管。

> 设计权衡记录（2026-10-11）：曾考虑加一个"CDN 优先 / 内联优先"开关来减小首屏体积，**最终否决**——
> 开关本身会变成需要长期维护的配置项，而缓存在实际使用中已把代价摊薄到可忽略；
> 保持"默认离线可用"这一单一行为更简单可靠。

### 工程

- 引入构建步骤：`lib/client.src.js`（可手改的模板）+ `.vendor/mermaid.min.js`（已提交，构建可离线复现）
  → `scripts/build-client.mjs` → `lib/client.js`（**生成物，请勿手改**）。
- `node scripts/build-client.mjs --check` 校验生成物是否与模板+引擎一致。
- `node scripts/test-inline-engine.mjs`：在全局作用域执行内联引擎，验证 `globalThis.mermaid`、
  `initialize()`、`render()` 可用（改动引擎或升级 mermaid 后必须运行）。

---

## [1.2.2] - 2026-10-11

### 新增

- 清单声明 `dsh.client.immediately: true`：客户端 bundle 随页面启动即物化，不再依赖宿主按需加载。
- 清单声明 `dsh.client.inject: ["@deepseek-ai/dsh-client-ui-conversation"]`：插件在会话界面就绪后才激活，
  消除开机阶段"界面尚未挂载就开始扫描 DOM"的竞态（此前依赖 2 秒轮询兜底）。
  两者均对齐官方 `templates/decoration` 模板，且经实测在 0.1.5-rc.1 与 0.2.0-rc.2 上都被支持。

  > **关于 `inject` 与"停靠"的关键区别**（避免将来误改）：
  > `dsh.client.inject` 的字符串是**客户端插件包名**，运行时仅用于在 `graphRows` 中查找另一个客户端插件、
  > 保证加载顺序；查不到时直接跳过（客户端半源码里带 `!== void 0` 守卫），**不会导致插件被停靠**。
  > 与之无关的另一套机制是 **插件代码自身** 声明的 `inject: ["slots", …]`（**服务名**）——那一个才会让
  > 插件在服务缺失时停靠。本插件宿主侧无 `inject`（`lib/index.js` 是空 `apply`），客户端侧也不声明服务依赖。
  > 改动本字段前请先读 `@deepseek-ai/dsh-client-modules/lib/client.js` 中 `arrive` 的实现。

### 变更

- 样式注入、兜底轮询与 DOM 监听合并为单个 `ctx.effect`：插件卸载时样式元素、定时器、监听器一并回收，
  页面不留残余（此前样式注入后无回收路径）。

### 文档

- README 补充双宿主兼容性说明与桌面端安装步骤（应用内「插件」页，支持 Git 仓库地址或本机绝对路径）；
- 移除过期的 `0.1.0-rc.8（web profile）` 版本要求；
- 新增本更新日志与兼容性对照表。

### 已知偏差（有意保留）

官方插件开发规范建议"通过槽位贡献 UI、不要改写组件之外的 DOM、不要向 `document.body` 追加元素"。
本插件在两点上偏离：

1. **改写 `<pre>` 代码块**——官方**没有为代码块内容提供扩展点**（全部 62 个槽位均无法接管 markdown 代码渲染，
   `dsh-client-ui-renderer` 也未暴露 markdown/remark 扩展；官方推荐的 `conversation.chat.node` 用于**新增**消息行）。
   在官方提供代码块渲染扩展点之前，DOM 后处理是唯一可行路径。
2. **独立查看器挂载到 `document.body`**——为避免被聊天区 React 重渲染销毁，浮层挂在 body 上，
   关闭时由 `closeViewer()` 主动移除。

上述两点在官方给出对应扩展点后应当迁移。

---

## [1.2.1] - 2026-08-21

### 修复

- 流式输出期间对"半截图"反复渲染报错：加入渲染防抖（500ms）与空文本保护。

## [1.2.0] - 2026-08-21

### 新增

- 聊天内 Mermaid 代码块自动渲染为「图表 / 代码」卡片；
- 连续放大 / 缩小 / 还原（0.25x–4x），卡片内 Ctrl+滚轮缩放；
- ⛶ 独立查看器：滚轮绕光标缩放、拖拽平移、适应宽度、新标签页打开；
- 全局美化默认值（字号 / 间距 / 连线色 / 曲线），可被单图的 `%%{init}%%` 覆盖；
- Mermaid 引擎按需加载，顺序尝试 `window.__DSH_MERMAID_URL__` → jsDelivr → unpkg。
