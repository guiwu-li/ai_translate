# 中英双语浏览器翻译插件 MVP 技术方案

## 1. 文档目的

本文档用于明确浏览器插件 MVP 的技术实现方案，支持后续产品设计、研发拆解与项目启动。

当前 MVP 产品方向：

- 面向中文用户，提供英文网页到中文的双语对照阅读体验
- 页面展示形式为“一段英文，一段中文”
- 当前版本只做 `用户自定义大模型翻译`
- 产品形态为 Chrome / Edge 浏览器插件
- 整体设计风格为简约风、工具型、低干扰

说明：

- `免费翻译` 不纳入当前 MVP 范围
- 当前版本优先验证“网页双语阅读体验 + 自定义模型接入”
- 后端服务不是首期必需项

---

## 2. MVP 目标

MVP 重点解决以下问题：

1. 能稳定识别英文网页正文内容
2. 能在不破坏网页结构的前提下插入中文译文
3. 能让用户通过自定义 OpenAI 兼容模型完成翻译
4. 插件交互简单，首次使用门槛低
5. 页面翻译性能可接受，避免明显卡顿

---

## 3. 技术选型

### 3.1 插件端

- 插件规范：Manifest V3
- 工程框架：WXT
- 语言：TypeScript
- UI 框架：React
- 样式方案：Tailwind CSS + 自定义 CSS Variables
- 状态管理：Zustand
- 本地存储：chrome.storage.local
- DOM 处理：原生 DOM API

### 3.2 服务端

当前 MVP 不要求后端服务。

后端仅在以下场景再考虑引入：

- 平台提供免费翻译
- 平台统一代理用户模型请求
- 做服务端缓存、限流、统计或会员体系

### 3.3 选择理由

- WXT 适合浏览器插件多入口开发，能降低初始化与构建成本
- React 适合 Popup、Options、悬浮控制条等 UI 场景
- Tailwind 方便快速构建简约风界面
- Manifest V3 是 Chrome / Edge 主流插件规范
- 纯前端版本能更快验证产品价值，降低初期开发和运维成本

---

## 4. 整体架构

当前 MVP 采用单层架构：浏览器插件本地完成主要能力。

### 4.1 浏览器插件层

- Popup 弹窗
- Options 设置页
- Content Script 页面注入层
- Background Service Worker
- Shared Core 公共模块

### 4.2 架构关系

```text
用户网页
  ↓
Content Script 扫描正文、提取段落、插入译文
  ↓
Background 统一调度翻译请求、缓存、重试
  ↓
用户自定义大模型接口
```

### 4.3 架构特点

- 不依赖平台后端即可工作
- 用户自己提供模型接口与 API Key
- 插件直接从浏览器调用用户填写的 OpenAI 兼容接口
- 配置与缓存都保存在本地

---

## 5. 插件模块设计

## 5.1 Popup 弹窗

职责：

- 展示当前页面翻译状态
- 一键翻译当前页面
- 展示当前翻译引擎
- 设置“自动翻译此网站”
- 设置“永不翻译此网站”
- 跳转到设置页

设计原则：

- 只放高频操作
- 保持轻量，不承载复杂配置
- 风格简洁、层级清晰

## 5.2 Options 设置页

职责：

- 配置自定义大模型
- 配置双语样式
- 管理网站规则
- 测试模型连接

主要配置项：

- `baseUrl`
- `apiKey`
- `model`
- `systemPrompt`
- `temperature`
- 中文字号
- 行高
- 译文颜色
- 是否显示原文
- 网站规则：
  - 自动翻译列表
  - 永不翻译列表

## 5.3 Content Script

职责：

- 检测页面是否需要翻译
- 扫描正文内容
- 提取英文段落
- 发送翻译请求
- 在页面中插入中文译文
- 管理悬浮控制条
- 监听选中文本翻译
- 监听页面内容变化，适配 SPA

建议子模块：

- `dom-scanner`
- `block-extractor`
- `renderer`
- `selection`
- `page-observer`

## 5.4 Background Service Worker

职责：

- 统一处理来自页面的翻译请求
- 控制请求并发
- 做本地缓存和请求去重
- 调用自定义模型引擎
- 统一错误处理和重试策略

建议子模块：

- `engine-manager`
- `request-queue`
- `cache-manager`
- `message-router`
- `settings-manager`

## 5.5 Shared Core

职责：

- 定义公共类型
- 统一常量
- 统一 prompt
- 文本 hash 计算
- 翻译引擎接口抽象

---

## 6. 翻译引擎设计

建议统一抽象为一个翻译接口：

```ts
interface TranslationEngine {
  id: 'custom'
  translateBlocks(input: TranslateBlocksInput): Promise<TranslateBlocksOutput>
  translateSelection(input: TranslateSelectionInput): Promise<TranslateSelectionOutput>
  testConnection?(): Promise<TestResult>
}
```

### 6.1 当前 MVP：自定义大模型引擎

MVP 先支持 OpenAI 兼容接口。

配置项：

- `baseUrl`
- `apiKey`
- `model`
- `systemPrompt`
- `temperature`

调用策略：

- 由插件直接请求用户填写的接口
- 不经过平台后端

注意事项：

- 用户 API Key 默认仅保存在本地
- 不上传到你的服务端
- 在 UI 中做掩码展示
- 该模式依赖目标接口支持浏览器直连

### 6.2 浏览器直连的限制

纯前端接入大模型时，需要接受以下限制：

- 某些 OpenAI 兼容服务可能存在 CORS 限制
- 某些服务商不希望前端直连
- 浏览器本地存储的 API Key 安全性低于服务端

因此当前 MVP 的定位更适合：

- 高级用户
- 有模型 API 使用经验的用户
- 能自行配置接口的用户

---

## 7. 页面翻译流程

### 7.1 整页翻译流程

```text
1. 用户点击“翻译当前页面”
2. Content Script 扫描候选正文节点
3. 过滤非英文、非正文、过短文本
4. 为每个段落生成 blockId 和 hash
5. 优先读取本地缓存
6. 未命中的段落发给 Background
7. Background 调用用户配置的模型接口
8. 返回结果后由 Content Script 插入中文译文
9. 用户滚动页面时继续增量翻译新区域
```

### 7.2 选中文本翻译流程

```text
1. 用户在页面中选中英文文本
2. Content Script 监听 selectionchange
3. 展示翻译操作气泡
4. 用户点击后发起翻译请求
5. Background 调用自定义模型
6. 将中文结果显示在小浮层中
```

---

## 8. 正文识别与段落提取

MVP 建议采用保守策略：不做整页重排，只做插入式双语翻译。

### 8.1 候选标签

优先提取：

- `p`
- `h1`
- `h2`
- `h3`
- `h4`
- `li`
- `blockquote`
- `figcaption`

默认跳过：

- `pre`
- `code`
- `textarea`
- `input`
- `button`
- `nav`
- `footer`
- `script`
- `style`

### 8.2 过滤规则

- 文本长度达到最小阈值
- 节点可见
- 英文字符占比较高
- 不在可编辑区域中
- 不属于导航、广告、页脚等低价值区域

### 8.3 blockId 生成建议

```text
blockId = hash(url + domPath + normalizedText)
```

### 8.4 主内容区域优先

建议先对候选容器做打分，只处理高价值正文区域：

- 文本总长度越长，分数越高
- `p / li / blockquote` 数量越多，分数越高
- 链接密度太高则降分
- 按钮或导航元素比例高则降分

---

## 9. 译文插入方案

MVP 采用插入式渲染：

- 不替换原文
- 在原英文节点后插入一个中文兄弟节点
- 所有插件注入节点统一使用 `data-bt-*` 标记

示例：

```html
<p data-bt-source="1">Original English paragraph...</p>
<div data-bt-translation="1">对应的中文译文……</div>
```

样式建议：

- 译文位于原文下方
- 默认 `margin-top: 8px`
- 字号略小于原文
- 颜色为中灰
- 避免大面积背景色
- 必要时可使用淡色左边线区分译文

---

## 10. 悬浮控制条方案

悬浮控制条建议放在页面右侧中部，提供轻量操作：

- 开启 / 关闭翻译
- 重新翻译
- 仅英文 / 双语切换
- 显示当前状态

技术建议：

- 使用 Shadow DOM 渲染
- 与原站 CSS 隔离
- 使用 React 或原生 DOM 单独挂载
- 默认半透明，鼠标移入后展开

---

## 11. 缓存方案

MVP 使用本地缓存即可。

### 11.1 本地缓存

存储位置：

- `chrome.storage.local`

作用：

- 避免同一页面反复翻译
- 提高再次访问页面时的响应速度
- 降低用户 API 调用次数

缓存 key 建议：

```text
hash(url + sourceText + modelConfigDigest)
```

---

## 12. 数据结构建议

### 12.1 用户设置

```ts
type AppSettings = {
  autoTranslateSites: string[]
  neverTranslateSites: string[]
  ui: {
    showOriginal: boolean
    translationFontSize: number
    translationLineHeight: number
    translationColor: string
  }
  customEngine: {
    baseUrl: string
    apiKey: string
    model: string
    systemPrompt?: string
    temperature?: number
  }
}
```

### 12.2 页面段落块

```ts
type PageBlock = {
  id: string
  tagName: string
  domPath: string
  sourceText: string
  language: 'en'
  visible: boolean
}
```

### 12.3 翻译结果

```ts
type TranslationResult = {
  blockId: string
  sourceText: string
  translatedText: string
  engine: 'custom'
  cached: boolean
  status: 'success' | 'error'
  errorMessage?: string
}
```

---

## 13. 插件内部通信设计

推荐统一使用消息机制进行模块通信。

建议消息类型：

- `PAGE_TRANSLATE_START`
- `PAGE_TRANSLATE_STOP`
- `PAGE_TRANSLATE_BLOCKS`
- `SELECTION_TRANSLATE`
- `SETTINGS_GET`
- `SETTINGS_UPDATE`
- `ENGINE_TEST_CONNECTION`

这样可以保证：

- Content Script 不直接耦合模型调用细节
- Background 统一处理请求调度
- 后续要增加代理模式时更容易扩展

---

## 14. Prompt 策略

即使做网页翻译，也建议统一使用 prompt 模板，而不是直接裸传文本。

### 14.1 整页翻译 Prompt 原则

- 自然、准确翻译为简体中文
- 保留专有名词、产品名、代码、链接
- 不补充解释
- 输出只包含译文

### 14.2 选中文本翻译 Prompt 原则

- 更适合短句和局部段落
- 语气自然
- 保持上下文语义一致

后续版本可在高级设置中开放自定义 prompt。

---

## 15. 性能优化策略

MVP 重点优化以下方面：

### 15.1 首屏优先

- 先翻译当前可视区域
- 滚动后逐步翻译剩余内容

### 15.2 并发控制

- 同时请求数控制在 `2-4`
- 避免整页一次性发出大量请求

### 15.3 请求去重

- 同一段文本只请求一次
- 已在请求中的 block 复用进行中的 Promise

### 15.4 DOM 更新优化

- 批量插入译文
- 减少频繁 reflow 和 repaint

---

## 16. SPA 与动态页面兼容

现代网站大量使用单页应用，需要兼容以下情况：

- URL 改变但页面未刷新
- 页面正文异步加载
- 滚动时新增内容

建议方案：

- 监听 `history.pushState`
- 监听 `history.replaceState`
- 监听 `popstate`
- 使用 `MutationObserver`
- 对变化做 debounce 处理

---

## 17. 安全与隐私原则

### 17.1 用户数据

- 默认不上传网页全文
- 模型请求直接从浏览器发往用户配置的接口
- 用户设置仅保存在本地

### 17.2 API Key

- 保存在 `chrome.storage.local`
- 设置页中掩码显示
- 不上传到你的服务端

说明：

- 纯前端模式下，本地保存 API Key 的安全性低于服务端
- 当前 MVP 需要在产品中明确这一点

### 17.3 权限最小化

Manifest 权限尽量控制在 MVP 所需范围内：

- `storage`
- `activeTab`
- `scripting`
- `contextMenus`
- `tabs`

Host permissions：

- MVP 可先使用 `<all_urls>`

---

## 18. UI 与视觉规范

产品整体风格为简约风，强调安静、克制、低打扰。

### 18.1 设计 Token

- 背景色：`#FFFFFF`
- 主文本：`#111111`
- 次文本：`#6B7280`
- 边框色：`#E5E7EB`
- 强调色：`#2563EB`

### 18.2 风格原则

- 多留白
- 轻边框
- 弱阴影
- 少图标
- 少装饰
- 少视觉层级

### 18.3 关键页面建议

Popup：

- 宽度控制在约 `360px`
- 主按钮突出
- 其他信息克制展示

设置页：

- 单栏布局
- 分组明确
- 不做后台管理系统风格

悬浮条：

- 小号胶囊形态
- 固定在页面右侧
- 默认半透明

---

## 19. 推荐项目目录结构

```text
src/
  entrypoints/
    background.ts
    content.ts
    popup/
      App.tsx
      index.html
    options/
      App.tsx
      index.html

  components/
    ui/
    popup/
    options/
    overlay/

  content/
    dom-scanner.ts
    block-extractor.ts
    renderer.ts
    selection.ts
    observer.ts

  background/
    engine-manager.ts
    request-queue.ts
    cache-manager.ts
    message-router.ts

  engines/
    custom-openai-engine.ts
    types.ts

  storage/
    settings.ts
    cache.ts
    rules.ts

  shared/
    types.ts
    constants.ts
    hash.ts
    language.ts
    prompts.ts
```

---

## 20. 开发阶段建议

### 第一阶段：插件骨架搭建

- 初始化 WXT 工程
- 建立 Popup / Options / Content / Background 四个入口
- 完成基础存储与 UI 主题

### 第二阶段：整页双语翻译

- 正文扫描
- 段落提取
- block 标识
- 中文插入式渲染

### 第三阶段：自定义模型接入

- OpenAI 兼容模型
- 测试连接
- 本地缓存
- 错误提示

### 第四阶段：体验完善

- 网站规则
- 悬浮控制条
- 选中文本翻译
- SPA 与动态站点兼容

---

## 21. 风险与应对

### 风险 1：页面结构被破坏

应对：

- 不替换原文
- 采用兄弟节点插入式渲染

### 风险 2：动态网站翻译错乱

应对：

- MutationObserver
- block 去重
- 路由变化监听

### 风险 3：自定义模型跨域失败

应对：

- MVP 明确仅支持允许浏览器直连的 OpenAI 兼容接口
- 后续需要时增加代理模式

### 风险 4：用户 API Key 本地存储存在安全顾虑

应对：

- 默认只保存在本地
- 不上传你的服务端
- 在设置页明确提示

### 风险 5：长网页性能差

应对：

- 首屏优先
- 增量翻译
- 控制并发

---

## 22. 后续扩展方向

当前 MVP 不包含免费翻译后端，但后续可以扩展为：

- 平台免费翻译
- 代理模式
- 服务端缓存
- 用户体系
- 配额与会员

这部分不影响当前纯前端 MVP 的成立。

---

## 23. 技术结论

当前最推荐的实现路径：

- 插件端：`WXT + React + TypeScript + Tailwind + Zustand`
- 架构方式：`Content Script + Background 调度`
- 翻译能力：`用户自定义 OpenAI 兼容模型`
- 页面翻译方式：`保守插入式，不替换原文`
- 数据存储：`全部本地`
- UI 风格：`轻量、简约、低打扰`

这条路线的优点是：

- 无需后端即可启动
- 开发速度快
- 初期成本低
- 更适合快速验证产品体验
