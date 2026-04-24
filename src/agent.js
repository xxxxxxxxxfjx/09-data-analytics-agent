/**
 * Agent 核心引擎（ReAct 模式）
 *
 * 使用 LangGraph 的 ReAct Agent，推理过程对用户可见：
 *   Thought（思考）→ Action（调用工具）→ Observation（观察结果）→ Final Answer
 *
 * 架构：
 *   [IO 适配器] ←→ [Agent 引擎（本文件）] ←→ [工具插件]
 *
 * 这个文件是整个系统的"胶水层"：
 *   - 接收工具数组（从 registry 自动加载）
 *   - 接收 IO 适配器（决定怎么输入输出）
 *   - 创建 ReAct Agent（LangGraph）
 *   - 运行主循环：获取输入 → 流式调用 Agent → 输出结果
 */

// 导入 LangGraph ReAct Agent
import { createReactAgent } from "@langchain/langgraph/prebuilt";
// 导入消息类型
import { HumanMessage, AIMessage } from "@langchain/core/messages";
// 导入 OpenAI 聊天模型
import { ChatOpenAI } from "@langchain/openai";
// 导入共享状态清理函数（退出时释放数据）
import { clearCurrentData } from "./state.js";

/**
 * 创建并运行 Agent
 *
 * @param {Object} options - 配置选项
 * @param {Array} options.tools - LangChain tool 实例数组（从 registry 加载）
 * @param {import('./io/base.js').BaseIOAdapter} options.io - IO 适配器实例
 * @param {Object} [options.modelConfig] - 可选的模型配置覆盖
 * @param {string} [options.agentName] - Agent 名称（显示用）
 */
export async function runAgent(options) {
  // 解构配置，提供默认值
  const {
    tools,                                       // 工具数组（必须）
    io,                                          // IO 适配器（必须）
    agentName = "大数据分析 Agent",                // Agent 名称（可选）
    modelConfig = {},                            // 模型配置覆盖（可选）
  } = options;

  // ── 步骤 1：创建 LLM 实例 ──
  // 合并默认配置和用户传入的覆盖配置
  const model = new ChatOpenAI({
    model: process.env.AI_MODEL,                            // 模型名称
    configuration: { baseURL: process.env.AI_ENDPOINT },    // API 端点
    apiKey: process.env.AI_API_KEY,                         // API 密钥
    temperature: 0.1,                                       // 低温度 = 精确输出
    ...modelConfig,                                         // 允许外部覆盖任何配置
  });

  // ── 步骤 2：构建系统提示词 ──
  // 系统提示词通过 stateModifier 注入，不放在 messageHistory 中
  const projectRoot = process.cwd();
  const toolNames = tools.map((t) => t.name).join(", ");
  const systemPrompt =
    `你是一个专业的大数据分析 Agent（ReAct 模式），运行在以下项目目录中：\n` +
    `  项目根目录: ${projectRoot}\n` +
    `  默认数据目录: ${projectRoot}/data/\n` +
    `\n` +
    `你拥有以下工具: ${toolNames}\n` +
    `\n` +
    `工具使用指南：\n` +
    `  - findFile → 搜索项目中的数据文件（按关键词和类型过滤）\n` +
    `  - loadData → 加载 CSV 数据（必须先加载才能分析）\n` +
    `  - dataProfile → 数据画像（列类型、缺失值、异常值、重复行检测）\n` +
    `  - correlation → 相关性分析（Pearson 系数矩阵、强相关发现）\n` +
    `  - aggregate → 分组聚合统计（Group By + count/sum/mean/min/max/median）\n` +
    `  - trend → 时序趋势分析（移动平均、环比增长率）\n` +
    `  - analyze → 金融统计分析（概览/行业/个股/风险）\n` +
    `  - visualize → 生成交互式 HTML 可视化报表\n` +
    `  - recommend → 投资推荐（综合评分、选股建议）\n` +
    `  - exportData → 导出数据为 CSV 或 JSON\n` +
    `\n` +
    `典型工作流：\n` +
    `  用户说"打开某个数据" → 先用 findFile 搜索 → 再用 loadData 加载\n` +
    `  用户说"分析数据" → 先确保已加载 → 再用 dataProfile/correlation/aggregate/analyze 等\n` +
    `  用户说"导出数据" → 使用 exportData 导出 CSV 或 JSON\n` +
    `\n` +
    `回复使用中文。如果工具返回了结果，基于结果给出清晰的总结和洞察。`;

  // ── 步骤 3：创建 ReAct Agent ──
  // LangGraph 的 createReactAgent 实现完整的 ReAct 循环：
  //   Thought → Action → Observation → ... → Final Answer
  // stateModifier 将系统提示词注入到每次 LLM 调用前
  const agent = createReactAgent({
    llm: model,
    tools,
    stateModifier: systemPrompt,
  });

  // ── 步骤 4：初始化 IO 适配器 ──
  // 传入 Agent 信息（名称、工具列表），让适配器显示欢迎信息
  await io.start({
    name: agentName,
    tools: tools.map((t) => t.name), // 提取工具名称列表
  });

  // ── 步骤 5：初始化对话记忆 ──
  // messageHistory 只保存 HumanMessage 和 AIMessage
  // 系统提示词已通过 stateModifier 注入，不在 history 中
  //
  // 示例：经过 3 轮对话后，messageHistory 大致是：
  //   [ HumanMessage("加载数据"), AIMessage("已加载2510行..."),
  //     HumanMessage("分析科技板块"), AIMessage("科技板块表现..."),
  //     HumanMessage("刚才那个NVDA呢"), AIMessage("NVDA的详细指标...") ]
  const messageHistory = [];

  // ── 步骤 6：主交互循环 ──
  while (true) {
    // 通过 IO 适配器获取用户输入
    const query = await io.getInput();

    // null 表示用户要退出
    if (query === null) break;
    // 空字符串跳过
    if (!query.trim()) continue;

    // 将用户消息加入历史（在调用 Agent 之前就加入）
    messageHistory.push(new HumanMessage(query));

    // 在输出前先打印 Agent 前缀
    await io.onToken("\n🤖 Agent: ");

    try {
      // ── 流式调用 ReAct Agent（传入完整对话历史） ──
      // ReAct 循环：Thought → Action → Observation → ... → Final Answer
      // Agent 可能多次调用 LLM 和工具，所有中间过程都通过事件流输出
      const stream = agent.streamEvents(
        { messages: [...messageHistory] }, // 传入完整历史的副本
        { version: "v2" },
      );

      // 收集本轮 Agent 的完整回复文本（用于存入历史）
      let fullResponse = "";

      // 遍历事件流
      for await (const event of stream) {
        // LLM 输出了一小段文本 → 通过 IO 适配器输出
        if (event.event === "on_chat_model_stream") {
          const chunk = event.data?.chunk;
          if (chunk && typeof chunk.content === "string" && chunk.content) {
            await io.onToken(chunk.content); // 打字机效果
            fullResponse += chunk.content;   // 同时累积完整回复
          }
        }

        // Agent 开始调用工具 → 通知 IO 适配器
        if (event.event === "on_tool_start") {
          await io.onToolStart(event.name || "unknown");
        }

        // 工具调用结束 → 通知 IO 适配器
        if (event.event === "on_tool_end") {
          await io.onToolEnd(event.name || "unknown", event.data?.output || "");
        }
      }

      // 将 Agent 的完整回复存入历史（下一轮 Agent 就能看到这轮说了什么）
      if (fullResponse) {
        messageHistory.push(new AIMessage(fullResponse));
      }

      // 一次回答完成
      await io.onResponseEnd();
    } catch (err) {
      // 出错时通知 IO 适配器
      await io.onError(err);
    }
  }

  // ── 步骤 7：清理 ──
  // 清空对话历史和共享数据，释放内存
  messageHistory.length = 0;
  clearCurrentData();
  await io.end();
}
