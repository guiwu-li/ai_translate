# 免费翻译服务端接口约定

## 1. 当前状态

本文档保留为后续扩展参考。

当前产品方向已经调整为：

- MVP 只做 `纯前端 + 用户自定义大模型`
- `免费翻译` 不属于当前首期范围
- 当前版本不依赖该文档中的服务端接口

也就是说，这份文档不是当前 MVP 的必需设计，而是未来如果要增加“平台免费翻译”时可以继续沿用的接口草案。

---

## 2. 什么时候再启用这份文档

只有在以下目标成立时，才建议重新启用本方案：

- 平台希望提供开箱即用的免费翻译
- 平台希望统一承担翻译成本
- 平台需要做限流、缓存、配额控制
- 平台需要隐藏供应商密钥

---

## 3. 后续扩展方向

如果未来恢复“免费翻译”方案，建议服务端提供两条接口：

- `POST /api/translate/blocks`
- `POST /api/translate/selection`

服务端职责建议包括：

- 基于匿名安装 ID 的限流
- 翻译结果缓存
- 上游翻译 provider 适配
- 统一错误结构返回

---

## 4. 备注

当前项目中的 `free-engine` 相关代码可以继续保留为实验性或预留实现，但它不应再被视为当前 MVP 的产品范围核心。

当前 MVP 的主设计文档请优先参考：

- [mvp-technical-plan.md](/Users/guiwu/claude/translate/docs/mvp-technical-plan.md)
- [mvp-first-phase-tasks.md](/Users/guiwu/claude/translate/docs/mvp-first-phase-tasks.md)
