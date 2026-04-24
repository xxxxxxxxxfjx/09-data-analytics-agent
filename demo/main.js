/**
 * ╔═══════════════════════════════════════════════════════════╗
 * ║         金融数据分析 Agent — 插件化架构入口                  ║
 * ╠═══════════════════════════════════════════════════════════╣
 * ║                                                           ║
 * ║  这是重构后的新入口文件，只做三件事：                         ║
 * ║    1. 加载工具（自动扫描 tools/*.tool.js）                  ║
 * ║    2. 选择 IO 适配器（终端 / Web / API ...）                ║
 * ║    3. 启动 Agent                                          ║
 * ║                                                           ║
 * ║  扩展方式：                                                ║
 * ║    添加工具 → 在 tools/ 下新建 xxx.tool.js 即可             ║
 * ║    换交互方式 → 替换下面的 TerminalIOAdapter 即可            ║
 * ║                                                           ║
 * ╚═══════════════════════════════════════════════════════════╝
 *
 * 运行: npx tsx 09-data-analytics-agent/demo/main.js
 */

// 加载环境变量（API 密钥等）
import "dotenv/config";

// 导入工具自动注册中心
import { loadAllTools } from "./tools/registry.js";

// 导入 IO 适配器
// ↓↓↓ 想换交互方式？只需替换这一行 ↓↓↓
import { TerminalIOAdapter } from "./io/terminal.js";
// 例如未来可以换成：
// import { WebSocketIOAdapter } from "./io/websocket.js";
// import { HttpIOAdapter } from "./io/http.js";

// 导入 Agent 核心引擎
import { runAgent } from "./agent.js";

async function main() {
  // ── 第 1 步：自动加载所有工具插件 ──
  // registry 会扫描 tools/ 目录下的 *.tool.js 文件
  console.log("📦 正在加载工具插件...\n");
  const tools = await loadAllTools();
  console.log(`\n✅ 共加载 ${tools.length} 个工具\n`);

  // ── 第 2 步：创建 IO 适配器 ──
  // 这里使用终端适配器（readline + 流式打字机输出）
  // 想换交互方式？创建新适配器类，替换这一行即可
  const io = new TerminalIOAdapter();

  // ── 第 3 步：启动 Agent ──
  // runAgent 会创建 LLM、组装 Agent、运行交互循环
  await runAgent({
    tools,                           // 自动加载的工具
    io,                              // IO 适配器
    agentName: "金融数据分析 Agent",   // 显示名称
    // modelConfig: { temperature: 0.5 },  // 可选：覆盖模型配置
  });
}

// 运行
main().catch(console.error);
