/**
 * 工具插件：趋势分析
 *
 * 对时序数据进行趋势分析：
 *   移动平均、环比增长率、趋势识别
 */

import * as z from "zod";
import { loadFinancialData } from "../lib/csv-loader.js";
import { getCurrentData } from "../state.js";
import { trendAnalysis } from "../lib/trend.js";

export default {
  name: "trend",

  description:
    "对当前已加载的数据进行时序趋势分析。" +
    "请先使用 loadData 加载数据。" +
    "自动检测日期列，计算移动平均线和环比增长率。" +
    "可指定 valueColumn 分析特定列，period 设置聚合周期（day/week/month）。",

  schema: z.object({
    valueColumn: z
      .string()
      .optional()
      .describe("可选，分析的数值列名，如 'close'、'volume'。不指定则自动选择第一个数值列"),
    period: z
      .enum(["day", "week", "month"])
      .optional()
      .describe("聚合周期，默认 month。day=日, week=周, month=月"),
  }),

  execute: async (input) => {
    const { data: stateData } = getCurrentData();
    const data = stateData || loadFinancialData();
    return trendAnalysis(
      data,
      input.valueColumn || undefined,
      input.period || "month",
    );
  },
};
