/**
 * 趋势分析模块
 *
 * 功能：
 *   - 自动检测日期列和数值列
 *   - 按时间周期聚合（日/周/月）
 *   - 计算移动平均线（MA）
 *   - 计算环比增长率
 *   - 识别上升/下降/平稳趋势
 */

// ── 工具函数 ──────────────────────────────────────────────────────────────

function mean(arr) {
  if (arr.length === 0) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

/**
 * 自动检测日期列
 */
function detectDateColumn(data) {
  const columns = Object.keys(data[0]);
  for (const col of columns) {
    const sample = data.slice(0, 20);
    const dateCount = sample.filter((r) => {
      const v = String(r[col]);
      return /^\d{4}-\d{2}-\d{2}/.test(v) || /^\d{4}\/\d{2}\/\d{2}/.test(v);
    }).length;
    if (dateCount / sample.length > 0.8) return col;
  }
  return null;
}

/**
 * 自动检测主要数值列（排除 id 类的列）
 */
function detectNumericColumns(data) {
  const columns = Object.keys(data[0]);
  return columns.filter((col) => {
    if (/^id$/i.test(col) || /^index$/i.test(col)) return false;
    const sample = data.slice(0, 50);
    const numCount = sample.filter((r) => typeof r[col] === "number" && !isNaN(r[col])).length;
    return numCount / sample.length > 0.8;
  });
}

/**
 * 将日期字符串按周期截断
 */
function truncateDate(dateStr, period) {
  const d = String(dateStr);
  switch (period) {
    case "month": return d.substring(0, 7);        // "2024-01"
    case "week": {
      const date = new Date(d);
      const day = date.getDay();
      const diff = date.getDate() - day + (day === 0 ? -6 : 1);
      const monday = new Date(date.setDate(diff));
      return monday.toISOString().substring(0, 10);
    }
    case "day":
    default: return d.substring(0, 10);              // "2024-01-15"
  }
}

// ── 趋势分析 ──────────────────────────────────────────────────────────────

/**
 * 时序趋势分析
 * @param {Array<Object>} data - 数据数组
 * @param {string} [valueColumn] - 可选，分析的值列
 * @param {string} [period] - 可选，聚合周期: day/week/month
 * @returns {string} 格式化的趋势报告
 */
export function trendAnalysis(data, valueColumn, period = "month") {
  if (!data || data.length === 0) return "❌ 数据为空";

  // 自动检测日期列
  const dateCol = detectDateColumn(data);
  if (!dateCol) {
    return "❌ 未找到日期列。趋势分析需要数据中包含日期格式（YYYY-MM-DD）的列。";
  }

  // 确定值列
  const numCols = detectNumericColumns(data);
  let targetCol;
  if (valueColumn) {
    if (!Object.keys(data[0]).includes(valueColumn)) {
      return `❌ 列 "${valueColumn}" 不存在。可用数值列: ${numCols.join(", ")}`;
    }
    targetCol = valueColumn;
  } else {
    if (numCols.length === 0) return "❌ 未找到数值列";
    targetCol = numCols[0];
  }

  // ── 按周期聚合 ──
  const periodMap = new Map();
  for (const row of data) {
    const key = truncateDate(row[dateCol], period);
    if (!periodMap.has(key)) periodMap.set(key, []);
    periodMap.get(key).push(row[targetCol]);
  }

  // 排序
  const periods = [...periodMap.keys()].sort();
  const periodData = periods.map((p) => ({
    period: p,
    values: periodMap.get(p).filter((v) => typeof v === "number" && !isNaN(v)),
  }));

  const avgValues = periodData.map((p) => mean(p.values));

  // ── 移动平均 ──
  const windowSize = Math.min(3, Math.floor(periods.length / 2));
  const movingAvg = avgValues.map((_, i) => {
    const start = Math.max(0, i - windowSize + 1);
    const window = avgValues.slice(start, i + 1);
    return mean(window);
  });

  // ── 环比增长率 ──
  const growthRates = avgValues.map((v, i) => {
    if (i === 0 || avgValues[i - 1] === 0) return 0;
    return ((v - avgValues[i - 1]) / Math.abs(avgValues[i - 1])) * 100;
  });

  // ── 趋势判断 ──
  const firstHalf = avgValues.slice(0, Math.floor(avgValues.length / 2));
  const secondHalf = avgValues.slice(Math.floor(avgValues.length / 2));
  const firstAvg = mean(firstHalf);
  const secondAvg = mean(secondHalf);
  const trendChange = firstAvg !== 0 ? ((secondAvg - firstAvg) / Math.abs(firstAvg)) * 100 : 0;

  let trendLabel;
  if (trendChange > 5) trendLabel = "📈 上升趋势";
  else if (trendChange < -5) trendLabel = "📉 下降趋势";
  else trendLabel = "➡️ 平稳趋势";

  // ── 生成报告 ──
  const periodName = { day: "日", week: "周", month: "月" };

  const lines = [
    `📈 趋势分析报告`,
    `═══════════════════════════════════════════════════════`,
    ``,
    `分析列: ${targetCol} | 日期列: ${dateCol} | 周期: ${periodName[period] || period}`,
    `数据范围: ${periods[0]} → ${periods[periods.length - 1]} | 共 ${periods.length} 个${periodName[period] || "周期"}`,
    `总体趋势: ${trendLabel}（变化率: ${trendChange.toFixed(2)}%）`,
    ``,
    `📊 ${periodName[period] || period}度明细`,
    `${"周期".padEnd(12)} ${"均值".padStart(12)} ${("MA" + windowSize).padStart(12)} ${"环比%".padStart(10)} 趋势`,
    `${"─".repeat(12)} ${"─".repeat(12)} ${"─".repeat(12)} ${"─".repeat(10)} ${"─".repeat(8)}`,
  ];

  // 限制输出行数
  const maxRows = Math.min(periods.length, 24);
  const step = periods.length > maxRows ? Math.floor(periods.length / maxRows) : 1;

  for (let i = 0; i < periods.length; i += step) {
    const p = periodData[i];
    const avg = avgValues[i];
    const ma = movingAvg[i];
    const gr = growthRates[i];
    const arrow = gr > 2 ? "🔼" : gr < -2 ? "🔽" : "➡️";

    lines.push(
      `${p.period.padEnd(12)} ${avg.toFixed(2).padStart(12)} ${ma.toFixed(2).padStart(12)} ${(gr.toFixed(1) + "%").padStart(10)} ${arrow}`,
    );
  }

  // ── 统计摘要 ──
  const allGrowth = growthRates.slice(1); // 排除第一个（为0）
  lines.push(``);
  lines.push(`📋 统计摘要`);
  lines.push(`  整体均值      : ${mean(avgValues).toFixed(4)}`);
  lines.push(`  最高${periodName[period] || "周期"}均值 : ${Math.max(...avgValues).toFixed(4)} (${periods[avgValues.indexOf(Math.max(...avgValues))]})`);
  lines.push(`  最低${periodName[period] || "周期"}均值 : ${Math.min(...avgValues).toFixed(4)} (${periods[avgValues.indexOf(Math.min(...avgValues))]})`);
  if (allGrowth.length > 0) {
    lines.push(`  平均环比增长率 : ${mean(allGrowth).toFixed(2)}%`);
    lines.push(`  最大增长       : ${Math.max(...allGrowth).toFixed(2)}%`);
    lines.push(`  最大下降       : ${Math.min(...allGrowth).toFixed(2)}%`);
  }

  return lines.join("\n");
}
