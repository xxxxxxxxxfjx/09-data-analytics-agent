/**
 * 工具插件：灵活可视化
 *
 * 支持两种模式：
 *   full    — 生成金融专用完整仪表盘（5 图，向后兼容）
 *   bar/line/pie/scatter/table — 按需生成单个图表，支持自定义列和分组
 */

import * as z from "zod";
import { loadFinancialData } from "../lib/csv-loader.js";
import { getCurrentData } from "../state.js";
import { generateReport } from "../lib/report-generator.js";
import { generateChart } from "../lib/chart-generator.js";

export default {
  name: "visualize",

  description:
    "对当前已加载的数据生成交互式 HTML 可视化图表。" +
    "请先使用 loadData 加载数据。\n" +
    "chartType 选项：\n" +
    "  'bar'     — 柱状图（需 groupBy 或 xColumn + yColumn）\n" +
    "  'line'    — 折线图（需 xColumn + yColumn，可选 groupBy 多线）\n" +
    "  'pie'     — 饼图（需 groupBy，可选 yColumn + aggFunc）\n" +
    "  'scatter' — 散点图（需 xColumn + yColumn，可选 groupBy 着色）\n" +
    "  'table'   — 数据表格预览（可选 columns 指定列）\n" +
    "  'full'    — 金融专用完整仪表盘（柱状图+饼图+折线图+散点图+表格）\n" +
    "示例：按 sector 对 close 画柱状图 → chartType='bar', groupBy='sector', yColumn='close'\n" +
    "示例：date 上 close 的趋势 → chartType='line', xColumn='date', yColumn='close'",

  schema: z.object({
    chartType: z
      .enum(["bar", "line", "pie", "scatter", "table", "full"])
      .describe("图表类型: bar=柱状图, line=折线图, pie=饼图, scatter=散点图, table=表格, full=完整金融仪表盘"),
    xColumn: z
      .string()
      .optional()
      .describe("X 轴列名（折线图的时间轴、散点图的 X 变量）"),
    yColumn: z
      .string()
      .optional()
      .describe("Y 轴 / 值列名（要可视化的数值列）"),
    groupBy: z
      .string()
      .optional()
      .describe("分组列名（柱状图的分类轴、饼图的类别、折线图的多线分组、散点图的着色）"),
    aggFunc: z
      .enum(["count", "sum", "mean", "min", "max"])
      .optional()
      .describe("聚合函数（柱状图/饼图用），默认 mean。count=计数, sum=求和"),
    title: z
      .string()
      .optional()
      .describe("可选，图表标题"),
    columns: z
      .array(z.string())
      .optional()
      .describe("table 模式下指定显示的列名数组"),
  }),

  execute: async (input) => {
    const { data: stateData } = getCurrentData();
    const data = stateData || loadFinancialData();

    // full 模式：使用原有金融专用报表生成器
    if (input.chartType === "full") {
      return generateReport(data);
    }

    // 其他模式：使用通用图表生成器
    return generateChart(data, {
      chartType: input.chartType,
      xColumn: input.xColumn,
      yColumn: input.yColumn,
      groupBy: input.groupBy,
      aggFunc: input.aggFunc,
      title: input.title,
      columns: input.columns,
    });
  },
};
