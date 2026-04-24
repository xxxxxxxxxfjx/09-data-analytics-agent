/**
 * 工具插件：投资推荐
 *
 * 基于统计分析生成投资建议：
 *   TOP 3 推荐、行业配置、风险预警、组合优化
 */

import * as z from "zod";
import { loadFinancialData, filterData } from "../lib/csv-loader.js";
import { getCurrentData } from "../state.js";
import { generateRecommendations } from "../lib/recommendation.js";

export default {
  name: "recommend",

  description:
    "基于当前已加载的数据生成投资推荐报告。" +
    "请先使用 loadData 加载数据，然后再调用此工具。" +
    "包括: TOP 股票推荐(风险调整排名)、行业配置建议、" +
    "风险预警、高股息选股、防御型选股、成长型选股。",

  schema: z.object({
    sector: z.string().optional().describe("可选，聚焦特定行业"),
  }),

  execute: async (input) => {
    const { data: stateData } = getCurrentData();
    const data = stateData || loadFinancialData();
    const filtered = filterData(data, {
      sector: input.sector || undefined,
    });
    return generateRecommendations(filtered);
  },
};
