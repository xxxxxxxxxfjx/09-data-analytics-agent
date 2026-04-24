/**
 * 工具插件：生成可视化报表
 *
 * 生成包含 Chart.js 图表的交互式 HTML 文件：
 *   柱状图、折线图、饼图、散点图、汇总表格
 */

import * as z from "zod";
import { loadFinancialData } from "../lib/csv-loader.js";
import { getCurrentData } from "../state.js";
import { generateReport } from "../lib/report-generator.js";

export default {
  name: "visualize",

  description:
    "对当前已加载的数据生成交互式 HTML 可视化报表。" +
    "请先使用 loadData 加载数据，然后再调用此工具。" +
    "包括: 柱状图(收益率)、折线图(价格趋势)、" +
    "饼图(行业市值)、散点图(风险vs收益)、汇总表格。",

  schema: z.object({}),

  execute: async () => {
    const { data: stateData } = getCurrentData();
    const data = stateData || loadFinancialData();
    return generateReport(data);
  },
};
