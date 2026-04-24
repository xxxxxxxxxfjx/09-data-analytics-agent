/**
 * 工具自动注册中心
 *
 * 核心功能：扫描 tools/ 目录下所有 *.tool.js 文件，
 * 自动加载并转换为 LangChain tool() 格式。
 *
 * 扩展指南：
 *   想添加新工具？只需在 tools/ 目录下创建一个 xxx.tool.js 文件，
 *   导出标准格式即可，无需修改任何其他文件！
 *
 * 每个 .tool.js 文件必须默认导出以下格式：
 *   export default {
 *     name: "工具名",
 *     description: "功能描述（Agent 根据这个选择工具）",
 *     schema: z.object({ ... }),   // zod 参数结构
 *     execute: async (input) => {  // 执行逻辑
 *       return "结果字符串";
 *     }
 *   }
 */

// 引入 Node.js 文件系统模块（用于扫描目录）
import { readdirSync } from "fs";
// 引入路径工具
import { join, dirname } from "path";
// 引入 URL 工具（ES Module 获取当前目录）
import { fileURLToPath } from "url";
// 引入 LangChain 的 tool 函数（将普通函数转为 Agent 可用的工具）
import { tool } from "langchain";

/**
 * 自动扫描 tools/ 目录，加载所有 *.tool.js 文件
 * @returns {Promise<Array>} - LangChain tool 实例数组，可直接传给 createAgent
 */
export async function loadAllTools() {
  // 获取当前文件（registry.js）所在的目录路径
  const __dirname = dirname(fileURLToPath(import.meta.url));

  // 读取 tools/ 目录下的所有文件名
  const files = readdirSync(__dirname);

  // 过滤出以 .tool.js 结尾的文件（这是工具文件的命名约定）
  const toolFiles = files.filter((f) => f.endsWith(".tool.js"));

  // 存放加载完成的 LangChain tool 实例
  const tools = [];

  // 逐个加载工具文件
  for (const file of toolFiles) {
    // 拼接工具文件的完整路径
    const fullPath = join(__dirname, file);
    // 动态 import 加载模块（ES Module 的动态导入）
    const mod = await import("file://" + fullPath.replace(/\\/g, "/"));
    // 获取默认导出（即工具定义对象）
    const def = mod.default;

    // 验证工具定义是否完整
    if (!def || !def.name || !def.execute) {
      // 格式不对就跳过，打印警告
      console.warn(`⚠️ 跳过无效工具文件: ${file}（缺少 name 或 execute）`);
      continue;
    }

    // 使用 LangChain 的 tool() 函数将定义转换为正式工具
    const langchainTool = tool(
      def.execute,  // 执行函数
      {
        name: def.name,               // 工具名称
        description: def.description,  // 功能描述
        schema: def.schema,            // 参数结构
      },
    );

    tools.push(langchainTool); // 加入工具数组
    console.log(`   ✅ 已加载工具: ${def.name} (${file})`);
  }

  return tools; // 返回所有工具
}
