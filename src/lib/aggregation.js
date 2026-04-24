/**
 * 聚合分析模块
 *
 * 功能：
 *   - 按任意列分组（Group By）
 *   - 支持多种聚合函数：count, sum, mean, min, max, median
 *   - 支持对多个值列同时聚合
 *   - 结果自动排序，生成格式化表格
 */

// ── 工具函数 ──────────────────────────────────────────────────────────────

function mean(arr) {
  if (arr.length === 0) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function median(arr) {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * 执行聚合计算
 */
function aggregate(values, func) {
  const nums = values.filter((v) => typeof v === "number" && !isNaN(v));
  if (nums.length === 0) return 0;

  switch (func) {
    case "count":  return values.length;
    case "sum":    return nums.reduce((a, b) => a + b, 0);
    case "mean":   return mean(nums);
    case "min":    return Math.min(...nums);
    case "max":    return Math.max(...nums);
    case "median": return median(nums);
    default:       return mean(nums);
  }
}

/**
 * 自动检测列是否为数值列
 */
function isNumericColumn(data, col) {
  const sample = data.slice(0, Math.min(50, data.length));
  const numCount = sample.filter((r) => typeof r[col] === "number" && !isNaN(r[col])).length;
  return numCount / sample.length > 0.8;
}

// ── 分组聚合 ──────────────────────────────────────────────────────────────

/**
 * 按指定列分组并聚合
 * @param {Array<Object>} data - 数据数组
 * @param {string} groupByColumn - 分组列名
 * @param {string} [valueColumn] - 可选，聚合值列名（不指定则自动选择数值列）
 * @param {string} [aggFunc] - 聚合函数：count, sum, mean, min, max, median
 * @returns {string} 格式化的聚合结果
 */
export function groupAggregate(data, groupByColumn, valueColumn, aggFunc = "mean") {
  if (!data || data.length === 0) return "❌ 数据为空";

  const columns = Object.keys(data[0]);

  // 验证分组列
  if (!columns.includes(groupByColumn)) {
    return `❌ 列 "${groupByColumn}" 不存在。可用列: ${columns.join(", ")}`;
  }

  // 确定值列：指定了就用指定的，否则自动选择所有数值列
  let valueCols;
  if (valueColumn) {
    if (!columns.includes(valueColumn)) {
      return `❌ 列 "${valueColumn}" 不存在。可用列: ${columns.join(", ")}`;
    }
    valueCols = [valueColumn];
  } else {
    valueCols = columns.filter((c) => c !== groupByColumn && isNumericColumn(data, c));
    if (valueCols.length === 0) {
      // 没有数值列，默认用 count
      aggFunc = "count";
      valueCols = [groupByColumn];
    }
    // 限制自动选择的列数
    valueCols = valueCols.slice(0, 6);
  }

  // ── 分组 ──
  const groups = new Map();
  for (const row of data) {
    const key = String(row[groupByColumn] ?? "(空值)");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }

  // ── 聚合 ──
  const results = [];
  for (const [key, rows] of groups) {
    const result = { _group: key, _count: rows.length };
    for (const vc of valueCols) {
      const values = rows.map((r) => r[vc]);
      result[vc] = aggregate(values, aggFunc);
    }
    results.push(result);
  }

  // 按第一个值列降序排序
  const sortCol = valueCols[0];
  results.sort((a, b) => (b[sortCol] || 0) - (a[sortCol] || 0));

  // ── 生成报告 ──
  const funcName = { count: "计数", sum: "求和", mean: "均值", min: "最小值", max: "最大值", median: "中位数" };

  const lines = [
    `📊 聚合分析报告`,
    `═══════════════════════════════════════════════════════`,
    ``,
    `分组列: ${groupByColumn} | 聚合方式: ${funcName[aggFunc] || aggFunc} | 分组数: ${results.length}`,
    ``,
  ];

  // 表头
  const colWidth = 12;
  const groupWidth = 20;
  const header = `${"分组".padEnd(groupWidth)} ${"行数".padStart(8)} ${valueCols.map((c) => c.substring(0, colWidth).padStart(colWidth)).join(" ")}`;
  lines.push(header);
  lines.push(`${"─".repeat(groupWidth)} ${"─".repeat(8)} ${valueCols.map(() => "─".repeat(colWidth)).join(" ")}`);

  for (const r of results) {
    const vals = valueCols.map((c) => {
      const v = r[c];
      return (typeof v === "number" ? v.toFixed(2) : String(v)).padStart(colWidth);
    }).join(" ");
    lines.push(`${r._group.substring(0, groupWidth).padEnd(groupWidth)} ${String(r._count).padStart(8)} ${vals}`);
  }

  // 汇总行
  lines.push(`${"─".repeat(groupWidth)} ${"─".repeat(8)} ${valueCols.map(() => "─".repeat(colWidth)).join(" ")}`);
  const totalVals = valueCols.map((c) => {
    const allVals = data.map((r) => r[c]).filter((v) => typeof v === "number");
    return aggregate(allVals, aggFunc).toFixed(2).padStart(colWidth);
  }).join(" ");
  lines.push(`${"合计".padEnd(groupWidth)} ${String(data.length).padStart(8)} ${totalVals}`);

  return lines.join("\n");
}
