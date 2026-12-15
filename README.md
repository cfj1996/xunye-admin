# 循页管理后台 · Xunye Flow Admin

循页（Xunye Flow）Chrome 扩展的配套商业化管理后台与积分/模型代理服务，基于 **Next.js 15 + PostgreSQL + Prisma 6** 构建。

## 默认管理员账号

- 登录地址：`http://localhost:3100/login`
- 账号：`admin`
- 密码：`123456`
- 数据库初始化**不包含任何测试用户、测试订单、测试套餐或测试模型**，模型与积分套餐均由管理员按需在后台自行添加。

## 核心功能

- **管理员登录与鉴权 (`/login`)**：基于签名 HttpOnly Cookie 保护全部后台页面与 `/api/admin/*` 接口。
- **数据概览 (`/`)**：用户总数、累计充值收入、今日消耗积分、已启用模型数、最近订单与积分流水。
- **用户管理 (`/users`)**：用户搜索、新建用户、封禁/启用、查看扩展连接 Token、手动增减积分（事务落库流水）。
- **积分管理 (`/credits`)**：配置全功能积分消耗标准（AI 对话、工作流执行、定时任务）及每日免费签到赠送额度，查看全站积分流水。
- **订单与套餐 (`/orders`)**：管理充值订单（确认收款并自动发放积分、退款扣回）及扩展端展示的积分购买套餐。
- **模型管理 (`/models`)**：自行添加、编辑、启停、设为默认的大模型配置（DeepSeek、通义千问、智谱、Kimi、OpenAI、Claude、Gemini 等），API Key 仅保存在服务端不向插件暴露。
- **系统设置 (`/settings`)**：配置 Google OAuth Client ID（支持插件端 Google 一键登录）、新用户注册赠送积分、即时到账/人工审核模式，以及修改管理员密码。
- **扩展对接 API (`/api/ext/*`)**：
  - `GET /api/ext/auth/config`：获取 Google 登录配置与支付模式
  - `POST /api/ext/auth/register` & `POST /api/ext/auth/login`：插件端注册与账密登录
  - `POST /api/ext/auth/google`：插件端 Google 一键登录（校验 Google ID Token / Access Token）
  - `GET /api/ext/me`：同步用户资料、积分余额、今日签到状态、扣费规则、流水与订单
  - `POST /api/ext/checkin`：每日免费签到领积分
  - `POST /api/ext/consume`：原子校验余额并按模型/动作扣减积分（余额不足返回 `402`）
  - `GET /api/ext/packages` & `GET/POST /api/ext/orders`：拉取套餐列表、创建与查询订单
  - `GET /api/ext/models`：获取已启用云端模型列表（不含密钥）
  - `POST /api/ext/llm/:id/*`：云端模型流式代理接口（自动注入服务端 API Key）

## 快速启动

```bash
# 1. 启动本地 PostgreSQL
docker compose up -d

# 2. 配置环境变量
cp .env.example .env

# 3. 安装依赖、推送表结构并初始化默认管理员（admin / 123456）与基础积分规则
pnpm install
pnpm db:push
pnpm db:seed

# 4. 启动管理后台（默认 http://localhost:3100）
pnpm dev
```
