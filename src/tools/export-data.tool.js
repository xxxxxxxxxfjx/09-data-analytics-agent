/**
 * 工具插件：数据导出
 *
 * 将当前已加载的数据导出为 CSV 或 JSON 文件：
 *   支持指定列导出、自定义文件名
 */

import * as z from "zod";
import { loadFinancialData } from "../lib/csv-loader.js";
import { getCurrentData } from "../state.js";
import { exportToCsv, exportToJson } from "../lib/export.js";

export default {
  name: "exportData",

  description:
    "将当前已加载的数据导出为 CSV 或 JSON 文件。" +
    "请先使用 loadData 加载数据。" +
    "支持指定 format(csv/json)、columns(导出列)、fileName(文件名)。" +
    "导出文件保存在 output/ 目录下。",

  schema: z.object({
    format: z
      .enum(["csv", "json"])
      .describe("导出格式: csv 或 json"),
    columns: z
      .array(z.string())
      .optional()
      .describe("可选，指定导出的列名数组。不指定则导出所有列"),
    fileName: z
      .string()
      .optional()
      .describe("可选，自定义文件名（含扩展名），如 'filtered-data.csv'"),
  }),

  execute: async (input) => {
    const { data: stateData } = getCurrentData();
    const data = stateData || loadFinancialData();

    if (input.format === "json") {
      return exportToJson(data, input.columns || undefined, input.fileName || undefined);
    }
    return exportToCsv(data, input.columns || undefined, input.fileName || undefined);
  },
};
