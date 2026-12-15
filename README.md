# 循页管理后台 · Xunye Flow Admin

循页（Xunye Flow）Chrome 扩展的配套商业化管理后台与积分 API 服务，基于 **Next.js 15 + PostgreSQL + Prisma 6** 构建。

## 核心功能

- **数据概览 (`/`)**：用户总数、累计充值收入、今日消耗积分、已启用模型数、最近订单与积分流水。
- **用户管理 (`/users`)**：用户搜索、新建用户、封禁/启用、查看扩展连接 Token、手动增减积分（事务落库流水）。
- **积分管理 (`/credits`)**：配置全功能积分消耗标准（AI 对话、工作流执行、定时任务）及每日免费签到赠送额度，查看全站积分流水。
- **订单与套餐 (`/orders`)**：管理充值订单（确认收款并自动发放积分、退款扣回）及扩展端展示的积分购买套餐。
- **模型管理 (`/models`)**：统一维护平台托管大模型（DeepSeek、通义千问、智谱、Kimi、OpenAI、Claude、Gemini 等）、服务端 API Key（界面自动脱敏）及单次扣费积分。
- **扩展对接 API (`/api/ext/*`)**：
  - `GET /api/ext/me`：同步用户积分余额、今日签到状态、扣费规则与明细
  - `POST /api/ext/checkin`：每日免费签到领积分
  - `POST /api/ext/consume`：原子校验余额并扣减积分（余额不足返回 `402`）
  - `GET /api/ext/packages` & `POST /api/ext/orders`：拉取套餐列表与创建积分购买订单
  - `GET /api/ext/models`：获取已启用模型列表（不含密钥）

## 快速启动

```bash
# 1. 启动本地 PostgreSQL
docker compose up -d

# 2. 配置环境变量
cp .env.example .env

# 3. 安装依赖、推送表结构并初始化演示数据
pnpm install
pnpm db:push
pnpm db:seed

# 4. 启动管理后台（默认 http://localhost:3100）
pnpm dev
```

演示用户扩展连接 Token（种子数据自带）：`xy_demo_user_token`
