/**
 * 工具插件：加载并预览数据
 *
 * Agent 通常首先调用此工具来了解数据集的内容。
 * 支持两种模式：
 *   1. 默认模式 — 加载内置的金融数据（无需指定路径）
 *   2. 自定义模式 — 通过 filePath 加载用户指定的任意 CSV 文件
 *      （通常配合 findFile 工具先找到文件路径）
 */

// 引入参数校验库
import * as z from "zod";
// 引入数据加载函数
import {
  loadFinancialData,
  loadCsvFromPath,
  getCsvStructure,
  filterData,
  getDataSummary,
} from "../lib/csv-loader.js";
// 引入共享状态（加载数据后存入 state，其他工具从 state 读取）
import { setCurrentData } from "../state.js";

// ── 标准工具导出格式 ──
export default {
  name: "loadData",

  description:
    "加载 CSV 数据并获取摘要。" +
    "不传 filePath 时加载默认金融数据；传了 filePath 则加载指定的 CSV 文件。" +
    "加载后数据会存入共享状态，后续 analyze/visualize/recommend 自动使用最新加载的数据。" +
    "配合 findFile 工具使用：先用 findFile 搜索文件，再用 loadData 的 filePath 加载。",

  schema: z.object({
    filePath: z
      .string()
      .optional()
      .describe("CSV 文件的完整路径。不传则加载默认金融数据"),
    ticker: z.string().optional().describe("按股票代码过滤，如 'AAPL'"),
    sector: z.string().optional().describe("按行业过滤，如 'Technology'"),
    startDate: z.string().optional().describe("开始日期，YYYY-MM-DD"),
    endDate: z.string().optional().describe("结束日期，YYYY-MM-DD"),
  }),

  execute: async (input) => {
    // ── 模式判断 ──
    if (input.filePath) {
      // 自定义模式：加载用户指定的文件
      try {
        const data = loadCsvFromPath(input.filePath);
        // 存入共享状态，后续 analyze/visualize/recommend 工具会自动使用这份数据
        setCurrentData(data, input.filePath);
        // 返回文件结构摘要
        return getCsvStructure(input.filePath);
      } catch (err) {
        return `❌ 加载文件失败: ${err.message}`;
      }
    }

    // 默认模式：加载金融数据
    const data = loadFinancialData();
    // 存入共享状态
    setCurrentData(data, "默认金融数据 (data/financial-portfolio.csv)");
    const filtered = filterData(data, {
      ticker: input.ticker || undefined,
      sector: input.sector || undefined,
      startDate: input.startDate || undefined,
      endDate: input.endDate || undefined,
    });
    return getDataSummary(filtered);
  },
};
