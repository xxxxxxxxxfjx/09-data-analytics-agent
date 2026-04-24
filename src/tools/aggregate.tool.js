/**
 * 工具插件：聚合分析
 *
 * 按任意列分组统计（Group By）：
 *   支持 count / sum / mean / min / max / median
 */

import * as z from "zod";
import { loadFinancialData } from "../lib/csv-loader.js";
import { getCurrentData } from "../state.js";
import { groupAggregate } from "../lib/aggregation.js";

export default {
  name: "aggregate",

  description:
    "对当前已加载的数据按指定列进行分组聚合统计。" +
    "请先使用 loadData 加载数据。" +
    "必须指定 groupBy 分组列，可选指定 valueColumn 值列和 aggFunc 聚合方式。" +
    "例如: 按 sector 分组，对 close 求均值。",

  schema: z.object({
    groupBy: z.string().describe("分组列名，如 'sector'、'ticker'、'risk_level'、'department'"),
    valueColumn: z
      .string()
      .optional()
      .describe("可选，聚合的值列名，如 'close'、'volume'。不指定则自动选择所有数值列"),
    aggFunc: z
      .enum(["count", "sum", "mean", "min", "max", "median"])
      .optional()
      .describe("聚合函数，默认 mean。count=计数, sum=求和, mean=均值, min=最小, max=最大, median=中位数"),
  }),

  execute: async (input) => {
    const { data: stateData } = getCurrentData();
    const data = stateData || loadFinancialData();
    return groupAggregate(
      data,
      input.groupBy,
      input.valueColumn || undefined,
      input.aggFunc || "mean",
    );
  },
};
