# Aviator 前端

React 19、TypeScript、Vite、Zustand、Canvas 2D 和 Protobuf-ES。日常开发从本目录开始。根目录的 `aviator.html` 和 `serve-local.mjs` 保留作迁移对照，不参与新版构建。

## 本地运行

在 `frontend/` 使用 Node.js 24 或 26 和 pnpm 12。首次安装需访问 npm，依赖版本由 `pnpm-lock.yaml` 固定。

```sh
pnpm install --frozen-lockfile
pnpm dev
```

打开 [演示版](http://127.0.0.1:5174/)。默认使用本地模拟服务和模拟积分，无需 Go 进程。用 [直接展开走势图](http://127.0.0.1:5174/?trend=1) 或 [关闭性能监控](http://127.0.0.1:5174/?perf=0) 检查布局。监控仅在本机域名加载。完整页面内存估算依赖浏览器支持和跨源隔离，不能代替进程级测量。

**历史数据**　浏览器按协议、主机与端口隔离数据。新旧端口上的记录彼此独立。若需要接续旧版数据，应先结束旧页面的模拟对局并停掉旧服务，再用 `pnpm dev --port 5173 --strictPort` 在相同来源运行。沿用余额和最近 100 局历史的键，兼容原有 IndexedDB 和更早的本地账单数组。首次迁移只在数据库事务提交后移除旧数组。账单每次最多查询 20 行。数据库受限时仅保留最近 100 笔在内存中。演示版各标签独立模拟，避免同源多标签同时记账。

## 运行与交付

| 命令                                    | 作用                                                   |
| --------------------------------------- | ------------------------------------------------------ |
| `pnpm dev`                              | 运行演示版，默认监听本机 5174                          |
| `pnpm dev:online`                       | 运行联机版，需要同源后端或开发代理                     |
| `pnpm check`                            | 检查协议生成物、格式、ESLint、TypeScript 并运行 Vitest |
| `pnpm format`                           | 统一代码格式，跳过 PB 生成物                           |
| `pnpm proto`                            | 从公共契约重新生成浏览器类型                           |
| `pnpm test:e2e`                         | 构建演示版，使用独立的 5189 端口运行 Playwright        |
| `pnpm build:demo` / `pnpm preview:demo` | 构建并预览可独立运行的 `dist-demo/`                    |
| `pnpm build` / `pnpm preview`           | 构建并预览需后端配合的 `dist/`                         |
| `pnpm build:all`                        | 构建两个版本并检查两种数据源的代码隔离                 |

Playwright 使用独立测试上下文。首次在新机器上可用 `pnpm exec playwright install chromium` 安装对应浏览器。已有 Chromium 时可通过 `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` 指定本机路径。

静态托管选用完整的 `dist-demo/`。联机交付选用 `dist/`，将 `/api/v1` 和 `/ws` 转发到同源服务。请通过 HTTP 服务访问构建目录，直接双击文件不能加载 ES 模块。本工程没有自动覆盖旧站目录或发布公网的步骤。

## 模块边界

- `src/main.tsx` 按 Vite 模式选择一套数据源，启动一次，热更新时释放连接和计时器。
- `src/services/game.ts` 定义两种服务共用的业务对象、命令和计时约定。`src/stores/game.ts` 用 Zustand 保存阶段、余额、注单、摘要和连接状态。UI 按字段订阅。
- `src/engine/` 独立管理画布尺寸、绘制、粒子和动画循环。手机以 60 FPS 为目标，实际帧率取决于设备、刷新率与运行负载。倍率、进度和兑现预览直接订阅动画帧。
- `src/features/` 组织余额、历史、走势图、游戏舞台、下注位、实时统计、账单和本地监控。交互组件采用 CSS Modules，基础主题和沿用的布局按功能拆分。
- `src/mocks/` 实现本地对局与数据持久化。演示版保留模拟大额、调整自动目标、重置余额与账单等操作。
- `src/services/online/` 负责 HTTP、WebSocket、PB 转换、重连、快照和操作回执核对。联机版不生成终局或在本地结算，断线时暂停操作。
- `src/generated/` 是生成代码。修改源文件 [game.proto](../contracts/proto/public/v1/game.proto) 后运行 `pnpm proto`。该公共协议暂定为 v1，尚待 Go 服务端联调。

## 联机对接

本地可以使用 `AVIATOR_BACKEND=http://127.0.0.1:8080 pnpm dev:online`。该变量仅供 Vite 的代理配置读取，实际地址按 Go 服务调整。生产使用 HTTPS 与 WSS，凭据交给同源 Cookie。协议编码不承担加密。不要将服务端密钥写入浏览器配置。

1. `POST /api/v1/session` 建立或续期游客会话，成功返回 204 或 PB 响应。随后按子协议 `aviator.pb.v1` 连接 `/ws`。服务端下发 welcome，客户端发送 join，拿到完整 snapshot 后开放操作。
2. WSS 每条二进制消息一个信封。积分和倍率传整数百分之一，槽位在协议中从 1 开始，时间为 UTC 毫秒。进行中消息仅带起飞时刻和阶段，浏览器按统一增长曲线显示。公开 change 和 summary 共用一组 epoch 与递增 seq，快照携带当前游标，缺号时请求 sync。私有数据独立按账户版本处理。
3. 下注、取消和兑现等待原请求的 receipt。断线后保留本页面正在核对的请求 ID，重连查询 `GET /api/v1/me/commands/{requestId}`，不自动重发积分操作。服务端应给出明确的最终回执。页面刷新后以新快照为准。
4. HTTP 查询 `GET /api/v1/rounds/history?limit=100` 和 `GET /api/v1/me/ledger?end=N&limit=20`。浏览器响应体为 Base64 包装的 PB。账单从第 N 笔向前读取，最新在前。历史按场次去重，HTTP 查询与实时终局合并。
5. 本地联机单元测试使用模拟 PB 响应。真实服务端的会话签发、TLS、时钟精度、持久化和并发结算仍需端到端联调。
