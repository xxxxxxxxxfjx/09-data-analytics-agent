/**
 * ╔═══════════════════════════════════════════════════════════╗
 * ║         金融数据分析 Agent — 主程序入口                     ║
 * ╠═══════════════════════════════════════════════════════════╣
 * ║                                                           ║
 * ║  这是整个项目的核心文件，展示了 LangChain.js Agent 的       ║
 * ║  完整工作流程：                                            ║
 * ║                                                           ║
 * ║  1. 定义工具（Tool）— Agent 的"技能"                       ║
 * ║  2. 创建 Agent  — 让 LLM 拥有使用工具的能力                ║
 * ║  3. 发送查询   — 用自然语言和 Agent 对话                    ║
 * ║  4. 自动决策   — Agent 自主选择调用哪个工具                  ║
 * ║                                                           ║
 * ║  Agent 核心原理（ReAct 模式）：                             ║
 * ║    思考(Thought) → 行动(Action) → 观察(Observation)        ║
 * ║    LLM 先思考该用哪个工具，执行工具，观察结果，              ║
 * ║    然后决定是否需要继续调用其他工具，直到得到最终答案。        ║
 * ║                                                           ║
 * ╚═══════════════════════════════════════════════════════════╝
 *
 * 运行方式: node --experimental-vm-modules financial-analytics-agent.js
 *     或者: npx tsx financial-analytics-agent.js  (推荐)
 */

// ═══════════════════════════════════════════════════════════
// 第一部分：导入依赖
// ═══════════════════════════════════════════════════════════

// 从 langchain 核心库导入三个关键函数：
//   createAgent — 创建 Agent 实例（内置 ReAct 循环，自动处理工具调用）
//   HumanMessage — 人类消息对象（代表用户的输入）
//   tool — 工具定义函数（将普通函数包装为 Agent 可调用的工具）
import { createAgent, HumanMessage, tool } from "langchain";

// 导入 OpenAI 聊天模型（兼容 OpenAI / Azure / GitHub Models 等 API）
import { ChatOpenAI } from "@langchain/openai";

// 导入 zod 模式验证库（用于定义工具的输入参数结构）
// Agent 通过这些 schema 理解每个工具接受什么参数
import * as z from "zod";

// 加载 .env 文件中的环境变量（API 密钥、模型名称等）
import "dotenv/config";

// 导入自定义的 4 个工具模块
// 工具1：CSV 数据加载器 — 读取、解析、过滤金融 CSV 数据
import {
  loadFinancialData,  // 加载 CSV 文件为 JS 对象数组
  filterData,          // 按条件过滤数据
  getDataSummary,      // 生成数据摘要文本
} from "./csv-loader.js";

// 工具2：统计分析引擎 — 提供四种分析模式
import {
  overviewStatistics,  // 全局概览统计
  sectorAnalysis,      // 行业对比分析
  stockAnalysis,       // 个股深度分析
  riskAssessment,      // 风险评估报告
} from "./statistics.js";

// 工具3：报表生成器 — 输出 Chart.js 交互式 HTML 报表
import { generateReport } from "./report-generator.js";

// 工具4：投资推荐 — 基于数据分析给出投资建议
import { generateRecommendations } from "./recommendation.js";

// ═══════════════════════════════════════════════════════════
// 第二部分：定义 Agent 工具
// ═══════════════════════════════════════════════════════════
//
// 每个工具由三部分组成：
//   1. 执行函数 — 工具被调用时运行的逻辑
//   2. 元数据 — name（工具名）、description（功能描述）
//   3. schema — 输入参数的结构定义（zod 格式）
//
// Agent（LLM）通过阅读 description 和 schema 来决定：
//   - 什么时候该调用这个工具
//   - 传什么参数给这个工具

// ── 工具1：加载并预览数据 ─────────────────────────────────────────────────
// 这是通常第一个被调用的工具，Agent 用它了解数据集的内容

const loadDataTool = tool(
  // 工具的执行函数（Agent 调用此工具时实际运行的代码）
  async (input) => {
    // 从 CSV 文件加载全部金融数据
    const data = loadFinancialData();
    // 根据 Agent 传入的过滤条件筛选数据
    const filtered = filterData(data, {
      ticker: input.ticker || undefined,       // 股票代码过滤
      sector: input.sector || undefined,       // 行业过滤
      startDate: input.startDate || undefined, // 开始日期过滤
      endDate: input.endDate || undefined,     // 结束日期过滤
    });
    // 返回数据摘要文本（Agent 会读取此文本来理解数据）
    return getDataSummary(filtered);
  },
  {
    // 工具名称（Agent 在决策时用此名称标识工具）
    name: "loadData",
    // 工具描述（这是 Agent 决定是否调用此工具的核心依据！）
    // 描述越清晰，Agent 的工具选择就越准确
    description:
      "加载金融投资组合 CSV 数据并获取摘要。" +
      "可选按股票代码 (如 AAPL)、行业 (如 Technology)、" +
      "或日期范围 (startDate/endDate, YYYY-MM-DD 格式) 过滤。" +
      "当需要了解有哪些数据时，先调用此工具。",
    // 输入参数的结构定义（zod schema）
    // Agent 会根据 schema 自动构造正确格式的参数
    schema: z.object({
      ticker: z
        .string()
        .optional() // 可选参数
        .describe("按股票代码过滤，如 'AAPL', 'NVDA'"),
      sector: z
        .string()
        .optional()
        .describe("按行业过滤，如 'Technology', 'Financial'"),
      startDate: z
        .string()
        .optional()
        .describe("开始日期过滤，YYYY-MM-DD 格式"),
      endDate: z
        .string()
        .optional()
        .describe("结束日期过滤，YYYY-MM-DD 格式"),
    }),
  },
);

// ── 工具2：统计分析 ───────────────────────────────────────────────────────
// Agent 用这个工具进行各种统计分析

const analyzeTool = tool(
  async (input) => {
    // 加载全部数据
    const data = loadFinancialData();
    // 按条件过滤
    const filtered = filterData(data, {
      ticker: input.ticker || undefined,
      sector: input.sector || undefined,
    });

    // 根据 Agent 选择的分析类型，调用对应的分析函数
    switch (input.analysisType) {
      case "overview": // 概览统计：均值、波动率、价格范围等
        return overviewStatistics(filtered);
      case "sector": // 行业分析：各行业的表现对比
        return sectorAnalysis(filtered);
      case "stock": // 个股分析：单只股票的详细指标
        return stockAnalysis(filtered, input.ticker || undefined);
      case "risk": // 风险评估：波动率排名、最大回撤、夏普比率
        return riskAssessment(filtered);
      default: // 默认返回概览
        return overviewStatistics(filtered);
    }
  },
  {
    name: "analyze",
    description:
      "对金融数据进行统计分析。" +
      "分析类型: 'overview'(概览统计), 'sector'(行业对比), " +
      "'stock'(个股深度分析), 'risk'(风险评估+波动率排名)。" +
      "可选按股票代码或行业过滤。",
    schema: z.object({
      // 枚举类型：Agent 只能从这 4 个选项中选择
      analysisType: z
        .enum(["overview", "sector", "stock", "risk"])
        .describe("分析类型"),
      ticker: z
        .string()
        .optional()
        .describe("可选，用于个股分析的股票代码"),
      sector: z
        .string()
        .optional()
        .describe("可选，行业过滤"),
    }),
  },
);

// ── 工具3：生成 HTML 可视化报表 ───────────────────────────────────────────
// 这个工具会生成一个包含多种图表的 HTML 文件

const visualizeTool = tool(
  async () => {
    // 加载全部数据
    const data = loadFinancialData();
    // 调用报表生成器，生成 HTML 文件并返回结果描述
    return generateReport(data);
  },
  {
    name: "visualize",
    description:
      "生成包含 Chart.js 图表的交互式 HTML 可视化报表。" +
      "报表包括: 柱状图(收益率)、折线图(价格趋势)、" +
      "饼图(行业市值)、散点图(风险vs收益)、汇总表格。" +
      "HTML 文件保存到 output 目录，可用浏览器打开查看。",
    // 这个工具不需要任何输入参数（使用全部数据生成报表）
    schema: z.object({}),
  },
);

// ── 工具4：投资推荐 ───────────────────────────────────────────────────────
// Agent 调用此工具来生成投资建议

const recommendTool = tool(
  async (input) => {
    // 加载全部数据
    const data = loadFinancialData();
    // 如果指定了行业，只对该行业的数据生成推荐
    const filtered = filterData(data, {
      sector: input.sector || undefined,
    });
    // 调用推荐引擎生成报告
    return generateRecommendations(filtered);
  },
  {
    name: "recommend",
    description:
      "基于数据分析生成投资推荐报告。" +
      "包括: TOP 股票推荐(风险调整排名)、行业配置建议、" +
      "风险预警、高股息选股、防御型选股、成长型选股。" +
      "可选按行业聚焦推荐范围。",
    schema: z.object({
      sector: z
        .string()
        .optional()
        .describe("可选，聚焦到特定行业的推荐"),
    }),
  },
);

// ═══════════════════════════════════════════════════════════
// 第三部分：主函数 — 创建 Agent 并发送查询
// ═══════════════════════════════════════════════════════════

async function main() {
  // 打印欢迎横幅
  console.log("╔═══════════════════════════════════════════════════════╗");
  console.log("║   📊 金融数据分析 Agent                              ║");
  console.log("║   基于 LangChain.js + createAgent() 构建             ║");
  console.log("╚═══════════════════════════════════════════════════════╝\n");

  // ── 步骤 1：创建 LLM 实例 ──
  // ChatOpenAI 是 LangChain 对 OpenAI 兼容 API 的封装
  // 支持 OpenAI、Azure OpenAI、GitHub Models 等
  const model = new ChatOpenAI({
    model: process.env.AI_MODEL,                            // 模型名称，如 "gpt-4o-mini"
    configuration: { baseURL: process.env.AI_ENDPOINT },    // API 端点 URL
    apiKey: process.env.AI_API_KEY,                         // API 密钥
    temperature: 0.1, // 低温度 = 更确定性、更精确的输出（适合数据分析场景）
  });

  // ── 步骤 2：创建 Agent ──
  // createAgent() 是 LangChain.js 的核心 API
  // 它将 LLM + 工具组合成一个自主决策的 Agent
  // Agent 内部实现了 ReAct 循环：思考→行动→观察→...→最终回答
  const agent = createAgent({
    model,  // 传入 LLM 实例
    tools: [loadDataTool, analyzeTool, visualizeTool, recommendTool], // 传入 4 个工具
    // Agent 会根据用户问题自动选择调用哪个工具（可能调用多个）
  });

  // ── 步骤 3：创建交互式对话循环 ──
  // 使用 Node.js 内置的 readline 模块实现终端交互
  // 用户可以实时输入任意问题，Agent 实时回答

  // 引入 readline 模块（Node.js 内置，无需安装）
  const readline = await import("readline");
  // 创建 readline 接口，绑定标准输入/输出
  const rl = readline.createInterface({
    input: process.stdin,   // 从终端读取用户输入
    output: process.stdout, // 输出到终端
  });

  /**
   * 封装 readline.question 为 Promise
   * 原生 question 是回调风格，包装后可以用 await 等待用户输入
   * @param {string} prompt - 显示给用户的提示文字
   * @returns {Promise<string>} - 用户输入的文本
   */
  function ask(prompt) {
    return new Promise((resolve) => {
      rl.question(prompt, (answer) => resolve(answer));
    });
  }

  // 打印使用提示
  console.log("💬 交互模式已启动！输入任意问题和 Agent 对话。");
  console.log("   输入 'exit' 或 'quit' 退出。\n");
  console.log("📝 试试这些问题:");
  console.log("   • 加载金融数据，给我一个概览");
  console.log("   • 分析科技板块的表现");
  console.log("   • NVDA 这只股票怎么样");
  console.log("   • 评估所有股票的风险");
  console.log("   • 生成可视化报表");
  console.log("   • 给我投资建议\n");

  // ── 步骤 4：无限循环，持续接收用户输入 ──
  while (true) {
    console.log("─".repeat(60));
    // 等待用户输入一行文字
    const query = await ask("👤 你: ");

    // 去除首尾空格后检查是否为空
    if (!query.trim()) continue; // 空输入跳过，继续等待
    // 检查是否是退出指令
    if (query.trim().toLowerCase() === "exit" || query.trim().toLowerCase() === "quit") {
      break; // 跳出循环，结束对话
    }

    // 显示加载提示
    // process.stdout.write 不换行输出，配合流式打字机效果
    process.stdout.write("\n🤖 Agent: ");

    try {
      // ── 流式输出（Streaming）核心代码 ──
      // 使用 agent.streamEvents() 代替 agent.invoke()
      // streamEvents 会返回一个异步迭代器，每产生一小段文本就触发一次事件
      // 这样用户可以看到 Agent 的回答像打字机一样逐字出现，而不是等全部生成完才显示

      // 调用 streamEvents，传入用户消息，版本号 "v2" 表示事件格式版本
      const stream = agent.streamEvents(
        { messages: [new HumanMessage(query)] }, // 输入：用户消息
        { version: "v2" },                        // 事件流版本（v2 是最新格式）
      );

      // 用 for await 遍历异步事件流
      // 每个 event 代表 Agent 运行过程中的一个事件
      for await (const event of stream) {
        // ── 事件类型说明 ──
        // streamEvents 会产生多种事件类型：
        //   "on_chat_model_stream" — LLM 输出了一小段文本（这是我们要的！）
        //   "on_tool_start"        — Agent 开始调用某个工具
        //   "on_tool_end"          — 工具调用结束，返回结果
        //   "on_chain_start/end"   — Agent 内部链的开始/结束

        // 我们只关心 "on_chat_model_stream" 事件
        // 这个事件在 LLM 每生成一小段文本时触发
        if (event.event === "on_chat_model_stream") {
          // event.data.chunk 是 LLM 输出的一小段内容（AIMessageChunk 对象）
          const chunk = event.data?.chunk;
          // chunk.content 是实际的文本片段（可能只有几个字符）
          if (chunk && typeof chunk.content === "string" && chunk.content) {
            // 使用 process.stdout.write 输出文本片段
            // 与 console.log 不同，write 不会自动换行
            // 这样连续的片段会拼接在一行，形成打字机效果
            process.stdout.write(chunk.content);
          }
        }

        // 可选：当 Agent 调用工具时显示提示
        if (event.event === "on_tool_start") {
          // event.name 是被调用的工具名称
          const toolName = event.name || "unknown";
          // 显示工具调用提示，让用户知道 Agent 正在使用哪个工具
          process.stdout.write(`\n   🔧 [调用工具: ${toolName}]\n`);
        }
      }

      // 流式输出结束后，打印两个换行确保格式整齐
      process.stdout.write("\n\n");
    } catch (err) {
      // 捕获 API 调用或流式处理中的错误
      console.error(`\n❌ 出错了: ${err.message}\n`);
    }
  }

  // 用户输入 exit 后，关闭 readline 接口释放资源
  rl.close();

  // 打印结束语
  console.log("\n═".repeat(60));
  console.log("✅ Agent 会话结束！");
  console.log("");
  console.log("🔑 关键学习点:");
  console.log("   • tool() 将普通函数变为 Agent 可调用的工具");
  console.log("   • createAgent() 自动处理 ReAct 循环（思考→行动→观察）");
  console.log("   • Agent 根据 description 和 schema 自主选择正确的工具");
  console.log("   • 一个 Agent 可以组合多个工具完成复杂任务");
}

// 运行主函数，捕获并打印任何错误
main().catch(console.error);
