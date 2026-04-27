# 语桥AI轻译

一个面向网页阅读场景的 AI 浏览器翻译扩展。  
核心体验是“原文段落下方插入译文”，尽量不打断阅读流。

## 项目介绍

语桥AI轻译是一个 **纯前端** 的 Chrome/Edge 扩展项目，目标是提供轻量、可配置、可私有化的网页翻译体验：

- 只需要配置目标语言与模型 API Key，即可开始翻译
- 自动识别源语言并翻译到目标语言
- 全页面翻译与选中段落翻译都支持
- 译文直接渲染在原段落下方，便于对照阅读

项目当前定位为 MVP，但已经具备可测试、可发布的完整链路。

## 核心能力

- 多模型接入（OpenAI 兼容 + Anthropic 风格接口）
- 国内外常见服务商预设（如 DeepSeek、MiniMax、Qwen、OpenAI、Gemini 等）
- 页面段落扫描、分块并发翻译、逐段渲染
- 选中多段文本翻译与段落级取消/移除
- 本地缓存与页面翻译记录
- 极简设置页与 Popup 操作面板

## 技术栈

- `WXT`（Chrome Extension MV3）
- `React + TypeScript`
- `Tailwind CSS`

## 快速开始

### 1. 安装依赖

```bash
pnpm install
```

### 2. 本地开发（可选）

```bash
pnpm dev
```

### 3. 构建插件

```bash
pnpm build
```

构建产物目录：

```text
.output/chrome-mv3
```

### 4. 在 Chrome / Edge 加载

1. 打开扩展管理页（`chrome://extensions`）
2. 开启“开发者模式”
3. 点击“加载已解压的扩展程序”
4. 选择 `.output/chrome-mv3`

## 使用说明

1. 打开扩展设置页
2. 选择模型服务商与模型
3. 填写 API Key，点击“保存并测试”
4. 回到网页后点击“翻译全页面”，或直接选中段落翻译

## 安全与隐私

- API Key 保存在浏览器本地存储（`chrome.storage.local`）
- 不依赖自建后端中转服务
- 网页文本会直接发送到你选择的模型服务商进行翻译

## 目录结构

- `src/entrypoints/`：background / popup / options / content 入口
- `src/content/`：网页扫描、区块提取、译文渲染
- `src/background/`：消息路由、缓存与队列调度
- `src/engines/`：模型请求与 Provider 适配
- `src/storage/`：设置、缓存、翻译记录
- `src/shared/`：类型定义、常量、Prompt 与共享工具
- `docs/`：PRD、技术方案与阶段任务文档

## 本地测试页面

```text
examples/test-article.html
```

可直接打开，或运行：

```bash
python3 -m http.server 4173
```

然后访问：

```text
http://localhost:4173/examples/test-article.html
```
