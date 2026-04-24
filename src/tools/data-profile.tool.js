/**
 * 工具插件：数据画像
 *
 * 对任意已加载的 CSV 数据进行全面体检：
 *   profile    — 完整画像（列类型、分位数、高频值）
 *   missing    — 缺失值专项分析
 *   duplicates — 重复行检测
 *   outliers   — 异常值检测（IQR 方法）
 */

import * as z from "zod";
import { loadFinancialData } from "../lib/csv-loader.js";
import { getCurrentData } from "../state.js";
import {
  profileDataset,
  missingValueReport,
  duplicateReport,
  outlierReport,
} from "../lib/data-profile.js";

export default {
  name: "dataProfile",

  description:
    "对当前已加载的数据进行数据画像分析。" +
    "请先使用 loadData 加载数据，然后再调用此工具。" +
    "分析类型: 'profile'(完整画像), 'missing'(缺失值分析), " +
    "'duplicates'(重复行检测), 'outliers'(异常值检测)。",

  schema: z.object({
    analysisType: z
      .enum(["profile", "missing", "duplicates", "outliers"])
      .describe("分析类型: profile=完整画像, missing=缺失值, duplicates=重复行, outliers=异常值"),
  }),

  execute: async (input) => {
    const { data: stateData } = getCurrentData();
    const data = stateData || loadFinancialData();

    switch (input.analysisType) {
      case "profile":    return profileDataset(data);
      case "missing":    return missingValueReport(data);
      case "duplicates": return duplicateReport(data);
      case "outliers":   return outlierReport(data);
      default:           return profileDataset(data);
    }
  },
};
