# 📊 金融数据分析 Agent

一个基于 LangChain.js 构建的智能数据分析 Agent，采用**插件化架构**——工具自动注册、IO 适配器可替换、流式打字机输出。通过自然语言对话完成 CSV 数据加载、统计分析、可视化报表生成和投资推荐。

## 运行方式

```bash
# 🚀 插件化架构（交互式 + 流式输出）
npx tsx 09-data-analytics-agent/src/index.js
```

## Agent 使用指南

### 启动与退出

```bash
# 启动 Agent
npx tsx 09-data-analytics-agent/src/index.js

# 退出：在对话中输入 exit 或 quit
```

启动后 Agent 会自动加载 10 个工具插件，进入交互式对话模式。支持**流式打字机输出**和**多轮上下文记忆**——Agent 能记住你之前说过的话。

### 10 个工具一览

| 工具 | 功能 | 触发方式 |
|------|------|---------|
| `findFile` | 智能搜索项目中的数据文件 | "找一下 xxx 文件"、"有哪些 csv" |
| `loadData` | 加载 CSV 数据（默认或指定路径） | "加载金融数据"、"打开 employees.csv" |
| `dataProfile` | 数据画像（列分析、缺失值、异常值） | "做个数据体检"、"有没有缺失值" |
| `correlation` | 相关性分析（Pearson 系数矩阵） | "哪些列相关性强"、"相关性分析" |
| `aggregate` | 聚合分析（分组统计 Group By） | "按行业汇总"、"按部门统计人数" |
| `trend` | 趋势分析（移动平均、增长率） | "价格趋势"、"月度变化趋势" |
| `analyze` | 统计分析（概览/行业/个股/风险） | "分析科技板块"、"NVDA 怎么样" |
| `visualize` | 生成交互式 HTML 可视化报表 | "生成图表"、"可视化报表" |
| `recommend` | 投资推荐（评分、配置、选股） | "给我投资建议" |
| `exportData` | 数据导出（CSV/JSON） | "导出为 csv"、"导出 json" |

### 工具协作流

```
findFile 搜索文件 → loadData 加载数据 → 存入共享状态 ──────────────────┐
                                                                     ↓
                    ┌──────────┬──────────┬───────────┬──────────┬────┴─────┐
                    ↓          ↓          ↓           ↓          ↓          ↓
               dataProfile  correlation  aggregate   trend    analyze   visualize
               (数据画像)    (相关性)    (聚合统计)  (趋势)   (统计)    (可视化)
                    │          │          │           │          │          │
                    └──────────┴──────────┴───────────┴──────────┴──────────┘
                                              ↓
                                    recommend(推荐) / exportData(导出)
```

> **共享状态机制**：`loadData` 加载的数据会自动存入 `src/state.js`，后续所有分析/可视化/推荐工具直接读取，不需要重复加载。

### 典型对话示例

#### 示例 1：完整金融分析流程

```
👤 你: 加载金融数据，给我一个概览
🤖 Agent: [调用 loadData] 已加载 2510 行数据，10 只股票，4 个行业...

👤 你: 分析科技板块的表现
🤖 Agent: [调用 analyze] 科技板块包含 AAPL、GOOGL、MSFT、NVDA...

👤 你: NVDA 这只股票怎么样
🤖 Agent: [调用 analyze] NVDA 夏普比率 2.51，波动率 32.8%...

👤 你: 评估一下风险，哪个最危险
🤖 Agent: [调用 analyze] 波动率排名：TSLA > NVDA > META...

👤 你: 生成可视化报表
🤖 Agent: [调用 visualize] 已生成 HTML 报表，请在浏览器打开 output/report.html

👤 你: 给我投资建议
🤖 Agent: [调用 recommend] TOP3 推荐：1. NVDA 2. MSFT 3. AAPL...

👤 你: exit
```

#### 示例 2：搜索并加载自定义文件

```
👤 你: 项目里有哪些 csv 文件
🤖 Agent: [调用 findFile] 找到 3 个 CSV 文件：
         📄 /data/financial-portfolio.csv (271.7 KB)
         📄 /data/employees.csv (0.2 KB)
         📄 /data/metrics-exports/metrics.csv (0.3 KB)

👤 你: 加载 employees 那个
🤖 Agent: [调用 loadData] 已加载 employees.csv，4 行 4 列
         列名：name(文本), role(文本), department(文本), email(文本)

👤 你: 分析一下
🤖 Agent: [调用 analyze] 基于 employees 数据进行分析...
```

#### 示例 3：多轮上下文记忆

```
👤 你: 加载金融数据
🤖 Agent: 已加载 2510 行...

👤 你: 科技板块有哪些股票
🤖 Agent: AAPL、GOOGL、MSFT、NVDA...

👤 你: 刚才说的第一个表现怎么样     ← Agent 记住"第一个"是 AAPL
🤖 Agent: [调用 analyze] AAPL 夏普比率 1.82...

👤 你: 和第四个比呢                 ← Agent 记住"第四个"是 NVDA
🤖 Agent: NVDA 的夏普比率 2.51 高于 AAPL 的 1.82...
```

### 可以问什么

| 类别 | 示例提问 |
|------|---------|
| **找文件** | "有没有 json 格式的数据"、"找一下 metrics 相关的文件" |
| **加载数据** | "加载金融数据"、"打开 data/employees.csv" |
| **数据画像** | "做个数据体检"、"有缺失值吗"、"检测异常值"、"有重复行吗" |
| **相关性** | "哪些列相关性强"、"close 和 volume 相关吗" |
| **聚合统计** | "按行业汇总均值"、"按部门统计人数"、"分组求和" |
| **趋势分析** | "价格月度趋势"、"volume 的变化趋势" |
| **概览分析** | "给我数据概览"、"总共有多少条记录" |
| **行业分析** | "对比各行业表现"、"科技板块收益率多少" |
| **个股分析** | "TSLA 怎么样"、"分析一下苹果股票" |
| **风险评估** | "哪只股票风险最高"、"波动率排名" |
| **可视化** | "生成图表"、"做一个报表" |
| **投资建议** | "推荐买哪只"、"给我投资建议" |
| **数据导出** | "导出为 csv"、"把数据导出成 json" |
| **追问** | "详细说说"、"刚才那个再分析一下"、"和上一个比呢" |

### 输出方式

- **终端**：流式打字机效果，实时显示 Agent 思考过程和工具调用
- **HTML 报表**：`output/report.html`，浏览器打开即可查看交互式 Chart.js 图表

## 架构设计

### 三层解耦架构

```
┌─────────────┐     ┌─────────────────┐     ┌──────────────────┐
│  IO 适配器   │ ←→  │  Agent 核心引擎  │ ←→  │  工具插件（自动注册）│
│  (输入/输出)  │     │  (agent.js)      │     │  (tools/*.tool.js) │
└─────────────┘     └─────────────────┘     └──────────────────┘
  可替换                 不需要改               可扩展
  terminal.js            固定逻辑              添加文件即生效
  websocket.js (未来)
  http.js (未来)
```

- **IO 层**：定义用户怎么输入、结果怎么展示（终端 / Web / API）
- **Agent 层**：创建 LLM + 运行交互循环 + 流式事件分发
- **工具层**：每个 `.tool.js` 自包含，registry 自动扫描加载

### � 工具插件机制

每个工具是 `tools/` 下一个独立文件，导出标准格式：

```js
// tools/xxx.tool.js
export default {
  name: "myTool",                         // 工具名称
  description: "做什么用的",               // Agent 根据此描述选择工具
  schema: z.object({ ... }),              // 参数结构（zod 格式）
  execute: async (input) => { return "结果"; } // 执行逻辑
}
```

`registry.js` 启动时自动扫描 `tools/*.tool.js`，无需手动注册。

**添加新工具只需一步**：在 `tools/` 下新建文件，不改任何其他代码。

### 🖥️ IO 适配器机制

所有适配器继承 `BaseIOAdapter`，实现统一接口：

| 方法 | 触发时机 | 用途 |
|------|---------|------|
| `start(info)` | Agent 启动 | 显示欢迎信息、建立连接 |
| `getInput()` | 每轮对话 | 获取用户输入（返回 `null` 退出） |
| `onToken(token)` | LLM 每产生一段文字 | 流式输出（打字机效果） |
| `onToolStart(name)` | Agent 调用工具 | 显示"正在使用 xxx 工具" |
| `onToolEnd(name)` | 工具执行完毕 | 可选：显示工具结果 |
| `onResponseEnd()` | 一次回答完成 | 换行、分隔 |
| `onError(error)` | 出错 | 显示错误信息 |
| `end()` | Agent 退出 | 释放资源、打印总结 |

**切换交互方式只需一步**：在 `src/index.js` 中替换适配器：

```js
// 当前：终端交互
const io = new TerminalIOAdapter();

// 未来扩展示例：
// const io = new WebSocketIOAdapter({ port: 8080 });
// const io = new HttpSSEAdapter({ port: 3000 });
// const io = new FileIOAdapter({ input: "questions.txt", output: "answers.md" });
```

### 🌊 流式输出（Streaming）

使用 `agent.streamEvents()` 实现打字机效果：

```js
// 异步迭代事件流，每个 token 实时输出
for await (const event of agent.streamEvents(input, { version: "v2" })) {
  if (event.event === "on_chat_model_stream") {
    io.onToken(event.data.chunk.content);  // 逐字输出
  }
  if (event.event === "on_tool_start") {
    io.onToolStart(event.name);             // 工具调用通知
  }
}
```

## 涉及的核心能力

### 🤖 Agent 自主决策（ReAct 模式）

```
用户提问 → LLM 思考(Thought) → 选择工具(Action) → 执行工具 → 观察结果(Observation) → 最终回答
```

- `createAgent()` 一行创建，内置 ReAct 循环
- LLM 根据 `description` + `schema` 自主选择工具
- 不需要 `if/else` 路由，Agent 自己决策

### 📁 CSV 数据处理

- 纯 Node.js `fs` 读取，零外部依赖
- 手写 CSV 解析器，正确处理引号字段
- 支持按 ticker / sector / 日期范围动态过滤
- 数据缓存机制，多次调用不重复读文件

### 📐 统计分析

| 分析模块 | 计算指标 |
|---------|---------|
| 概览统计 | 平均/中位数收益率、波动率(σ)、价格范围、成交量 |
| 行业分析 | 各行业的收益率、波动率、PE、市值对比 |
| 个股分析 | 夏普比率、52周高低价、股息率、风险等级 |
| 风险评估 | 最大回撤(Max Drawdown)、波动率排名、亏损天数占比 |

关键公式：
- **夏普比率** = (平均收益 - 无风险利率) / 波动率 × √252
- **最大回撤** = (峰值 - 谷值) / 峰值
- **波动率** = 日收益率的样本标准差

### 📊 可视化报表（HTML + Chart.js）

生成独立 HTML 文件，包含 5 种交互式图表：

| 图表类型 | 展示内容 |
|---------|---------|
| 📊 柱状图 | 各股票平均日收益率对比 |
| 📈 折线图 | 10 只股票 12 个月的价格走势 |
| 🥧 环形饼图 | 行业市值占比分布 |
| 📉 散点图 | 风险(波动率) vs 收益的关系 |
| 📋 表格 | 关键指标汇总（夏普、PE、风险等级徽章） |

特点：深色主题、响应式布局、悬停交互、无需构建工具。

### 💡 投资推荐引擎

综合评分公式：

```
综合得分 = 夏普比率 × 40% + 收益率 × 25% + 低回撤 × 20% + 股息率 × 15%
```

输出内容：
- 🏆 **TOP 3 推荐** — 风险调整后综合排名最高的股票
- ⚠️ **表现较差** — 建议减仓的标的
- 🏭 **行业配置** — 超配/中性/低配信号
- 💰 **收益型选股** — 高股息标的
- 🛡️ **防御型选股** — 低波动标的
- 🚀 **成长型选股** — 高风险但夏普为正的标的

## 项目结构

```
09-data-analytics-agent/
├── src/                                     ← 源码目录
│   ├── index.js                             ← 🚀 入口（加载工具→选适配器→启动）
│   ├── agent.js                             ← Agent 核心引擎（LLM + 流式循环）
│   ├── state.js                             ← 共享状态管理（工具间数据传递）
│   ├── io/                                  ← IO 适配器层
│   │   ├── base.js                          ← 适配器接口定义（8 个方法）
│   │   └── terminal.js                      ← 终端适配器（readline + 打字机流式输出）
│   ├── tools/                               ← 工具插件层（自动注册）
│   │   ├── registry.js                      ← 自动扫描 *.tool.js
│   │   ├── file-finder.tool.js              ← 智能文件搜索工具
│   │   ├── load-data.tool.js                ← 数据加载工具
│   │   ├── data-profile.tool.js             ← 数据画像工具（缺失值/异常值/重复行）
│   │   ├── correlation.tool.js              ← 相关性分析工具（Pearson 矩阵）
│   │   ├── aggregate.tool.js                ← 聚合分析工具（Group By 分组统计）
│   │   ├── trend.tool.js                    ← 趋势分析工具（移动平均/增长率）
│   │   ├── analyze.tool.js                  ← 统计分析工具（金融专用）
│   │   ├── visualize.tool.js                ← 报表生成工具
│   │   ├── recommend.tool.js                ← 投资推荐工具
│   │   └── export-data.tool.js              ← 数据导出工具（CSV/JSON）
│   └── lib/                                 ← 共享业务逻辑库
│       ├── csv-loader.js                    ← CSV 解析与数据加载
│       ├── data-profile.js                  ← 数据画像（列分析/缺失值/异常值）
│       ├── correlation.js                   ← Pearson 相关系数计算
│       ├── aggregation.js                   ← 分组聚合（count/sum/mean/min/max）
│       ├── trend.js                         ← 时序趋势（移动平均/环比增长率）
│       ├── export.js                        ← 数据导出（CSV/JSON 文件写入）
│       ├── statistics.js                    ← 统计计算（概览/行业/个股/风险）
│       ├── report-generator.js              ← HTML 可视化报表生成
│       └── recommendation.js                ← 投资推荐引擎
├── data/                                    ← 数据文件
│   ├── financial-portfolio.csv              ← 金融投资组合数据
│   └── employees.csv                        ← 示例员工数据
├── output/
│   └── report.html                          ← 生成的可视化报表
└── README.md
```

数据文件：`data/financial-portfolio.csv`（2510 行，10 只美股，12 个月日度数据）

## 扩展指南

### 添加新工具

在 `src/tools/` 下新建 `xxx.tool.js`，无需改任何其他文件：

```js
// src/tools/correlation.tool.js
import * as z from "zod";
import { loadFinancialData } from "../lib/csv-loader.js";

export default {
  name: "correlation",
  description: "计算股票之间的收益率相关性",
  schema: z.object({
    tickerA: z.string().describe("第一只股票"),
    tickerB: z.string().describe("第二只股票"),
  }),
  execute: async (input) => {
    // 你的分析逻辑
    return "相关性分析结果...";
  },
};
```

重启 Agent 即自动生效。

### 添加新 IO 适配器

继承 `BaseIOAdapter`，实现接口方法：

```js
// src/io/websocket.js
import { BaseIOAdapter } from "./base.js";

export class WebSocketIOAdapter extends BaseIOAdapter {
  async start(info)     { /* 启动 WS 服务器 */ }
  async getInput()      { /* 等待客户端消息 */ }
  async onToken(token)  { /* 推送 token 给客户端 */ }
  async onError(error)  { /* 发送错误消息 */ }
  async end()           { /* 关闭服务器 */ }
}
```

在 `src/index.js` 中替换一行即可切换。

## 数据集说明

| 字段 | 说明 | 示例 |
|------|------|------|
| `date` | 交易日期 | 2024-01-02 |
| `ticker` | 股票代码 | AAPL, GOOGL, NVDA |
| `name` | 公司名称 | Apple Inc. |
| `sector` | 行业板块 | Technology, Financial |
| `open/close/high/low` | 开盘/收盘/最高/最低价 | 185.00 |
| `volume` | 成交量 | 22273124 |
| `daily_return` | 日收益率(%) | -1.7614 |
| `pe_ratio` | 市盈率 | 28.8 |
| `market_cap_b` | 市值(十亿美元) | 2848.9 |
| `dividend_yield` | 股息率(%) | 0.50 |
| `risk_level` | 风险等级 | Low / Medium / High |

覆盖股票：AAPL、GOOGL、MSFT、TSLA、AMZN、NVDA、META、JPM、V、BRK-B

## 技术要点

- **插件化架构** — 工具自动注册 + IO 适配器可替换，扩展零耦合
- **流式输出** — `streamEvents()` 打字机效果 + 工具调用实时提示
- **零新增依赖** — CSV 解析用原生 `fs`，统计用手写函数，图表用 Chart.js CDN
- **Agent 模式** — `createAgent()` + `tool()` + `zod schema`，LLM 自主路由
- **双输出** — 终端流式文本 + HTML 交互式报表
- **ES Modules** — 全程使用 `import/export`，符合现代 JS 规范
