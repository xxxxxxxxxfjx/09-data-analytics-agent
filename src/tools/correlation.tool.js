/**
 * 工具插件：相关性分析
 *
 * 计算数值列之间的 Pearson 相关系数矩阵，
 * 自动发现强相关和强负相关的列对。
 */

import * as z from "zod";
import { loadFinancialData } from "../lib/csv-loader.js";
import { getCurrentData } from "../state.js";
import { correlationMatrix } from "../lib/correlation.js";

export default {
  name: "correlation",

  description:
    "对当前已加载数据的数值列计算相关性（Pearson 相关系数矩阵）。" +
    "请先使用 loadData 加载数据。" +
    "自动识别数值列，输出相关系数矩阵和强相关发现。" +
    "可选指定 columns 只分析特定列。",

  schema: z.object({
    columns: z
      .array(z.string())
      .optional()
      .describe("可选，指定要分析的列名数组，如 ['close', 'volume', 'pe_ratio']"),
  }),

  execute: async (input) => {
    const { data: stateData } = getCurrentData();
    const data = stateData || loadFinancialData();
    return correlationMatrix(data, input.columns || undefined);
  },
};
