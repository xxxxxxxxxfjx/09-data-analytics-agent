/**
 * 工具插件：统计分析
 *
 * 提供四种分析模式：
 *   overview — 全局概览统计
 *   sector   — 行业对比
 *   stock    — 个股深度分析
 *   risk     — 风险评估
 */

import * as z from "zod";
import { loadFinancialData, filterData } from "../lib/csv-loader.js";
// 从共享状态获取当前数据（由 loadData 工具写入）
import { getCurrentData } from "../state.js";
import {
  overviewStatistics,
  sectorAnalysis,
  stockAnalysis,
  riskAssessment,
} from "../lib/statistics.js";

export default {
  name: "analyze",

  description:
    "对当前已加载的数据进行统计分析。" +
    "请先使用 loadData 加载数据，然后再调用此工具。" +
    "分析类型: 'overview'(概览), 'sector'(行业对比), " +
    "'stock'(个股深度), 'risk'(风险评估+波动率排名)。",

  schema: z.object({
    analysisType: z.enum(["overview", "sector", "stock", "risk"]).describe("分析类型"),
    ticker: z.string().optional().describe("可选，个股分析的股票代码"),
    sector: z.string().optional().describe("可选，行业过滤"),
  }),

  execute: async (input) => {
    // 优先使用共享状态中的数据（用户通过 loadData 加载的）
    const { data: stateData, source } = getCurrentData();
    const data = stateData || loadFinancialData(); // 没加载过就用默认数据兜底

    const filtered = filterData(data, {
      ticker: input.ticker || undefined,
      sector: input.sector || undefined,
    });

    switch (input.analysisType) {
      case "overview": return overviewStatistics(filtered);
      case "sector":   return sectorAnalysis(filtered);
      case "stock":    return stockAnalysis(filtered, input.ticker || undefined);
      case "risk":     return riskAssessment(filtered);
      default:         return overviewStatistics(filtered);
    }
  },
};
