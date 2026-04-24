/**
 * 终端 IO 适配器
 *
 * 实现基于 readline 的终端交互：
 *   - 输入：从 stdin 读取用户键盘输入
 *   - 输出：流式打字机效果输出到 stdout
 *   - 工具调用提示：显示 Agent 正在使用的工具
 *
 * 这是最基础的适配器。后续可以参考此实现创建：
 *   - WebSocketAdapter — 通过 WebSocket 与前端通信
 *   - HttpAdapter     — 提供 REST API / SSE 端点
 *   - FileAdapter     — 从文件读取问题，结果写入文件
 */

// 导入基类
import { BaseIOAdapter } from "./base.js";
// 引入 Node.js 内置 readline 模块（终端交互）
import { createInterface } from "readline";

export class TerminalIOAdapter extends BaseIOAdapter {
  constructor() {
    super();
    // readline 接口实例（在 start() 中初始化）
    this.rl = null;
    // 标记 readline 是否已关闭（防止重复关闭报错）
    this.closed = false;
  }

  /**
   * 初始化终端交互
   * 创建 readline 接口，打印欢迎信息和可用工具列表
   */
  async start(info) {
    // 创建 readline 接口，绑定标准输入输出
    this.rl = createInterface({
      input: process.stdin,   // 从键盘读取
      output: process.stdout, // 输出到终端
    });

    // 打印欢迎横幅
    console.log("╔═══════════════════════════════════════════════════════╗");
    console.log(`║   📊 ${info.name}`);
    console.log("║   基于 LangChain.js 插件化架构                       ║");
    console.log("╚═══════════════════════════════════════════════════════╝\n");

    // 显示已加载的工具列表
    console.log(`🔧 已加载 ${info.tools.length} 个工具:`);
    for (const t of info.tools) {
      console.log(`   • ${t}`);
    }

    // 显示操作提示
    console.log("\n💬 交互模式已启动！输入任意问题与 Agent 对话。");
    console.log("   输入 'exit' 或 'quit' 退出。\n");
    console.log("📝 试试这些问题:");
    console.log("   • 加载金融数据，给我一个概览");
    console.log("   • 分析科技板块的表现");
    console.log("   • NVDA 这只股票怎么样");
    console.log("   • 评估所有股票的风险");
    console.log("   • 生成可视化报表");
    console.log("   • 给我投资建议\n");
  }

  /**
   * 等待用户输入一行文本
   * 返回 null 表示用户要退出（输入了 exit / quit / stdin 关闭）
   */
  async getInput() {
    // 如果 readline 已关闭（如管道输入结束），直接返回退出信号
    if (this.closed) return null;

    console.log("─".repeat(60));
    // 用 Promise 包装 readline.question（原生是回调风格）
    const query = await new Promise((resolve) => {
      // 监听 close 事件防止 stdin 意外关闭时报错
      this.rl.once("close", () => {
        this.closed = true; // 标记为已关闭
        resolve(null);      // 返回退出信号
      });
      this.rl.question("👤 你: ", (answer) => resolve(answer));
    });

    // null 表示 readline 被关闭
    if (query === null) return null;
    // 空输入返回空字符串（主循环会跳过）
    if (!query.trim()) return "";
    // 退出指令返回 null
    if (query.trim().toLowerCase() === "exit" || query.trim().toLowerCase() === "quit") {
      return null;
    }
    return query; // 正常输入
  }

  /**
   * 流式输出一个 token（打字机效果的核心）
   * 使用 process.stdout.write 不换行输出
   */
  async onToken(token) {
    process.stdout.write(token);
  }

  /**
   * Agent 开始调用工具时显示提示
   */
  async onToolStart(toolName) {
    process.stdout.write(`\n   🔧 [调用工具: ${toolName}]\n`);
  }

  /**
   * Agent 完成一次回答后换行
   */
  async onResponseEnd() {
    process.stdout.write("\n\n");
  }

  /**
   * 错误时在终端输出红色提示
   */
  async onError(error) {
    console.error(`\n❌ 出错了: ${error.message}\n`);
  }

  /**
   * 关闭 readline 接口，打印结束语
   */
  async end() {
    // 如果尚未关闭才执行关闭（防止重复关闭）
    if (!this.closed && this.rl) {
      this.rl.close(); // 释放 readline 资源
      this.closed = true;
    }
    console.log("\n" + "═".repeat(60));
    console.log("✅ Agent 会话结束！\n");
  }
}
