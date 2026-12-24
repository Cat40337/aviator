# Aviator

一个使用模拟积分的飞行小游戏。前端采用 React、TypeScript、Vite 和 Zustand，使用 Canvas 2D 绘制飞行轨迹，用 SVG 展示历史倍率。

**当前可独立运行单机演示。** 联机客户端和公共 Protobuf 契约已准备好，Go 多人服务仍在设计阶段。

## 快速开始

安装 Node.js 24 或 26 和 pnpm 12，在仓库根目录执行以下命令。

```sh
cd frontend
pnpm install --frozen-lockfile
pnpm dev
```

打开 [本地演示](http://127.0.0.1:5174/) 或 [直接查看倍率走势](http://127.0.0.1:5174/?trend=1)。演示版的余额、账单和历史保存在当前浏览器中，无需启动数据库或消息服务。

## 检查与构建

在 `frontend/` 目录执行。

| 命令 | 作用 |
| --- | --- |
| `pnpm check` | 校验协议生成物、代码格式、类型和单元测试 |
| `pnpm exec playwright install chromium` | 初次准备浏览器测试环境 |
| `pnpm test:e2e` | 构建演示版并运行浏览器测试 |
| `pnpm build:demo` | 在 `dist-demo/` 生成可独立托管的演示版 |
| `pnpm build` | 在 `dist/` 生成需要配套服务端的联机版 |

## 项目结构

| 路径 | 内容 |
| --- | --- |
| [frontend](frontend/README.md) | 前端源码、开发说明、测试与联机接入约定 |
| [contracts](contracts/proto/public/v1/game.proto) | 浏览器与 Go 服务端共用的 Protobuf 协议 |
| [backend](backend/ARCHITECTURE.md) | 服务端架构草案、依赖清单、数据库和本地容器配置 |
| [aviator.html](aviator.html) | 原始单文件演示，保留用于迁移对照 |
| [serve-local.mjs](serve-local.mjs) | 原始单页的本地预览服务 |

后端设计另见 [工程目录与模块职责](backend/PROJECT_LAYOUT.md) 和 [通信与安全设计](backend/PROTOCOL_SECURITY.md)。Compose 中的默认凭据和明文连接仅供本机开发。
