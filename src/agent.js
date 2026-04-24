/**
 * Agent 核心引擎
 *
 * 职责：创建 Agent 实例 + 运行交互循环
 * 不关心具体的工具实现（由 tools/ 插件提供）
 * 不关心具体的交互方式（由 io/ 适配器提供）
 *
 * 架构：
 *   [IO 适配器] ←→ [Agent 引擎（本文件）] ←→ [工具插件]
 *
 * 这个文件是整个系统的"胶水层"：
 *   - 接收工具数组（从 registry 自动加载）
 *   - 接收 IO 适配器（决定怎么输入输出）
 *   - 创建 LangChain Agent
 *   - 运行主循环：获取输入 → 流式调用 Agent → 输出结果
 */

// 导入 LangChain 核心函数
import { createAgent, HumanMessage, AIMessage, SystemMessage } from "langchain";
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
    agentName = "金融数据分析 Agent",              // Agent 名称（可选）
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

  // ── 步骤 2：创建 Agent ──
  // createAgent 将 LLM + 工具组合成自主决策的 Agent
  const agent = createAgent({
    model,
    tools,
  });

  // ── 步骤 3：初始化 IO 适配器 ──
  // 传入 Agent 信息（名称、工具列表），让适配器显示欢迎信息
  await io.start({
    name: agentName,
    tools: tools.map((t) => t.name), // 提取工具名称列表
  });

  // ── 步骤 4：初始化对话记忆 ──
  // messageHistory 是整个对话的"记忆"：累积所有用户消息和 Agent 回复
  // 每次调用 Agent 时传入完整历史，这样 Agent 能记住之前聊过什么
  //
  // 示例：经过 3 轮对话后，messageHistory 大致是：
  //   [ SystemMessage("你是..."),
  //     HumanMessage("加载数据"), AIMessage("已加载2510行..."),
  //     HumanMessage("分析科技板块"), AIMessage("科技板块表现..."),
  //     HumanMessage("刚才那个NVDA呢"), AIMessage("NVDA的详细指标...") ]
  //
  // 第 3 轮时 Agent 能理解"刚才那个"指的是前面提到的 NVDA

  // 获取项目根目录路径（告诉 Agent 它在哪里）
  const projectRoot = process.cwd();

  // ── 系统提示词（System Prompt）──
  // 这是 Agent 的"身份说明书"，告诉 LLM：
  //   1. 你是谁、能做什么
  //   2. 你在哪个目录
  //   3. 有哪些工具、什么时候该用哪个
  //   4. 工具之间的协作流程
  // 没有这个提示词，LLM 不知道自己的上下文环境
  const toolNames = tools.map((t) => t.name).join(", ");
  const systemPrompt = new SystemMessage(
    `你是一个专业的金融数据分析 Agent，运行在以下项目目录中：\n` +
    `  项目根目录: ${projectRoot}\n` +
    `  默认数据目录: ${projectRoot}/data/\n` +
    `\n` +
    `你拥有以下工具: ${toolNames}\n` +
    `\n` +
    `工具使用指南：\n` +
    `  - 当用户想查找文件时 → 使用 findFile 工具搜索（支持按文件名关键词和类型过滤）\n` +
    `  - 当用户想加载/查看数据时 → 使用 loadData 工具（不传 filePath 加载默认金融数据；传 filePath 加载指定文件）\n` +
    `  - 当用户想分析数据时 → 使用 analyze 工具（支持 overview/sector/stock/risk 四种分析）\n` +
    `  - 当用户想看图表报表时 → 使用 visualize 工具生成 HTML 报表\n` +
    `  - 当用户想要投资建议时 → 使用 recommend 工具\n` +
    `\n` +
    `典型工作流：\n` +
    `  用户说"打开某个数据" → 先用 findFile 搜索文件 → 再用 loadData(filePath=...) 加载\n` +
    `  用户说"分析数据" → 先确保已加载数据 → 再用 analyze 进行分析\n` +
    `\n` +
    `回复使用中文。如果工具返回了结果，基于结果给出清晰的总结。`,
  );

  // 系统提示词作为对话历史的第一条消息（始终存在）
  const messageHistory = [systemPrompt];

  // ── 步骤 5：主交互循环 ──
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
      // ── 流式调用 Agent（传入完整对话历史） ──
      // 关键区别：之前是 [new HumanMessage(query)]（只有当前一条）
      //          现在是 messageHistory（包含所有历史消息）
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

  // ── 步骤 6：清理 ──
  // 清空对话历史和共享数据，释放内存
  messageHistory.length = 0;
  clearCurrentData();
  await io.end();
}
