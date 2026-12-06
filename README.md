# Linkly · 短链生成与访问分析

一个从 0 到 1 实现的短链服务：把长链接生成短链，并对每条短链统计点击趋势、设备 / 浏览器 / 访问来源分布与访问明细。

## 功能

- 短链生成：支持自定义短码、标题、过期时间，短码冲突自动提示
- 短链跳转：`GET /:code` 302 跳转，同时记录一次访问（设备、浏览器、系统、来源、IP 哈希）
- 访问分析：今日点击、累计点击、独立访客、按天趋势、设备 / 浏览器 / 来源 Top 榜
- 单链详情：点击趋势、来源分布、最近访问记录
- 链接管理：启用 / 停用、删除、搜索
- 参数校验与统一 JSON 错误响应

## 技术栈

| 层 | 技术 |
| --- | --- |
| 前端 | React 18、TypeScript、Vite、手写 SVG 图表、原生 CSS |
| 后端 | Node.js、Express、TypeScript |
| 存储 | SQLite（better-sqlite3，WAL 模式，预编译语句） |
| 工程 | npm workspaces、TypeScript 严格模式、前后端分离 + 生产环境由后端托管静态资源 |

## 目录结构

```
linkly/
├─ server/            # 后端
│  ├─ src/db.ts       # 建表、索引与数据访问
│  ├─ src/ua.ts       # User-Agent 解析、来源域名提取
│  ├─ src/index.ts    # API、短链跳转、静态托管
│  └─ src/seed.ts     # 演示数据生成
└─ web/               # 前端
   └─ src/
      ├─ App.tsx
      ├─ api.ts
      ├─ components/  # 图表面板、链接表格、创建表单、详情抽屉
      └─ styles.css
```

## 本地运行

```bash
npm install
npm run seed     # 生成演示数据（9 条电商活动短链 / 约 1.2 万次点击）
npm run dev      # 开发模式：前端 http://localhost:5173，接口 3001
```

生产模式：

```bash
npm run build
npm start        # http://localhost:3001
```

重新生成演示数据：`npm run seed -w server -- --force`

## 接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/links` | 创建短链（url、title、slug、expiresAt） |
| GET | `/api/links?q=&page=&size=` | 短链列表（含点击数、最近访问） |
| PATCH | `/api/links/:id` | 启用 / 停用 |
| DELETE | `/api/links/:id` | 删除短链及访问记录 |
| GET | `/api/links/:id/stats?days=` | 单链统计 |
| GET | `/api/overview?days=` | 总览统计 |
| GET | `/:code` | 短链跳转并记录访问 |

## 说明

仓库中的链接与访问数据均为 `seed.ts` 生成的电商大促演示数据（双12 主会场、优惠券、直播预约等），跳转目标为示例地址，不涉及真实业务数据。
