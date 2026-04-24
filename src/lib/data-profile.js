/**
 * 数据画像模块
 *
 * 对任意 CSV 数据集进行全面体检：
 *   - 数据集概览（行数、列数、内存估算）
 *   - 逐列分析：类型推断、缺失率、唯一值、分位数
 *   - 缺失值热点报告
 *   - 重复行检测
 *   - 异常值检测（IQR 方法）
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

function stddev(arr) {
  if (arr.length < 2) return 0;
  const m = mean(arr);
  return Math.sqrt(arr.reduce((s, v) => s + (v - m) ** 2, 0) / (arr.length - 1));
}

function percentile(arr, p) {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = (p / 100) * (sorted.length - 1);
  const lower = Math.floor(idx);
  const upper = Math.ceil(idx);
  if (lower === upper) return sorted[lower];
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (idx - lower);
}

/**
 * 推断列的数据类型
 */
function inferColumnType(values) {
  let numCount = 0;
  let dateCount = 0;
  let boolCount = 0;
  let nonNull = 0;

  for (const v of values) {
    if (v === null || v === undefined || v === "") continue;
    nonNull++;
    if (typeof v === "number" && !isNaN(v)) {
      numCount++;
    } else if (typeof v === "string") {
      if (/^\d{4}-\d{2}-\d{2}/.test(v)) dateCount++;
      if (["true", "false", "yes", "no", "0", "1"].includes(v.toLowerCase())) boolCount++;
    }
  }

  if (nonNull === 0) return "空列";
  if (numCount / nonNull > 0.8) return "数值";
  if (dateCount / nonNull > 0.8) return "日期";
  if (boolCount / nonNull > 0.8) return "布尔";
  return "文本";
}

// ── 数据集概览 ────────────────────────────────────────────────────────────

/**
 * 生成数据集完整画像报告
 * @param {Array<Object>} data - 数据数组
 * @returns {string} - 格式化的画像报告
 */
export function profileDataset(data) {
  if (!data || data.length === 0) return "❌ 数据为空，无法进行画像分析";

  const columns = Object.keys(data[0]);
  const rowCount = data.length;
  const colCount = columns.length;

  const lines = [
    `🔬 数据集画像报告`,
    `═══════════════════════════════════════════════════════`,
    ``,
    `📋 基本信息`,
    `  总行数    : ${rowCount.toLocaleString()}`,
    `  总列数    : ${colCount}`,
    `  数据单元格 : ${(rowCount * colCount).toLocaleString()}`,
    ``,
  ];

  // ── 逐列分析 ──
  lines.push(`📊 逐列详情`);
  lines.push(`${"─".repeat(70)}`);

  for (const col of columns) {
    const values = data.map((r) => r[col]);
    const nonNull = values.filter((v) => v !== null && v !== undefined && v !== "");
    const nullCount = rowCount - nonNull.length;
    const nullRate = ((nullCount / rowCount) * 100).toFixed(1);
    const uniqueCount = new Set(nonNull.map(String)).size;
    const colType = inferColumnType(values);

    lines.push(``);
    lines.push(`  📌 ${col}`);
    lines.push(`     类型: ${colType} | 非空: ${nonNull.length} | 缺失: ${nullCount} (${nullRate}%) | 唯一值: ${uniqueCount}`);

    if (colType === "数值") {
      const nums = nonNull.filter((v) => typeof v === "number" && !isNaN(v));
      if (nums.length > 0) {
        const q1 = percentile(nums, 25);
        const q3 = percentile(nums, 75);
        lines.push(`     最小值: ${Math.min(...nums).toFixed(4)} | Q1: ${q1.toFixed(4)} | 中位数: ${median(nums).toFixed(4)} | Q3: ${q3.toFixed(4)} | 最大值: ${Math.max(...nums).toFixed(4)}`);
        lines.push(`     均值: ${mean(nums).toFixed(4)} | 标准差: ${stddev(nums).toFixed(4)}`);
      }
    } else if (colType === "文本" || colType === "日期") {
      // 展示 Top 5 高频值
      const freq = {};
      for (const v of nonNull) {
        const key = String(v);
        freq[key] = (freq[key] || 0) + 1;
      }
      const top5 = Object.entries(freq)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5);
      const topStr = top5.map(([k, v]) => `${k}(${v})`).join(", ");
      lines.push(`     高频值: ${topStr}`);
    }
  }

  return lines.join("\n");
}

// ── 缺失值分析 ────────────────────────────────────────────────────────────

/**
 * 专门分析缺失值情况
 */
export function missingValueReport(data) {
  if (!data || data.length === 0) return "❌ 数据为空";

  const columns = Object.keys(data[0]);
  const rowCount = data.length;

  const missing = [];
  for (const col of columns) {
    const nullCount = data.filter((r) => r[col] === null || r[col] === undefined || r[col] === "").length;
    if (nullCount > 0) {
      missing.push({ col, nullCount, rate: (nullCount / rowCount * 100).toFixed(1) });
    }
  }

  if (missing.length === 0) {
    return `✅ 数据质量良好！所有 ${columns.length} 列均无缺失值（共 ${rowCount} 行）`;
  }

  missing.sort((a, b) => b.nullCount - a.nullCount);

  const lines = [
    `⚠️ 缺失值报告`,
    `═══════════════════════════════════════════════`,
    ``,
    `总行数: ${rowCount} | 有缺失的列: ${missing.length}/${columns.length}`,
    ``,
    `${"列名".padEnd(25)} ${"缺失数".padStart(8)} ${"缺失率".padStart(8)} 缺失条`,
    `${"─".repeat(25)} ${"─".repeat(8)} ${"─".repeat(8)} ${"─".repeat(25)}`,
  ];

  const maxNull = missing[0].nullCount;
  for (const m of missing) {
    const barLen = Math.round((m.nullCount / maxNull) * 25);
    const bar = "█".repeat(barLen);
    lines.push(
      `${m.col.padEnd(25)} ${String(m.nullCount).padStart(8)} ${(m.rate + "%").padStart(8)} ${bar}`,
    );
  }

  return lines.join("\n");
}

// ── 重复行检测 ────────────────────────────────────────────────────────────

/**
 * 检测重复行
 */
export function duplicateReport(data) {
  if (!data || data.length === 0) return "❌ 数据为空";

  const seen = new Map();
  const duplicates = [];

  for (let i = 0; i < data.length; i++) {
    const key = JSON.stringify(data[i]);
    if (seen.has(key)) {
      duplicates.push({ row: i + 1, firstSeen: seen.get(key) + 1 });
    } else {
      seen.set(key, i);
    }
  }

  if (duplicates.length === 0) {
    return `✅ 无重复行（共 ${data.length} 行，${seen.size} 行唯一）`;
  }

  const lines = [
    `⚠️ 重复行报告`,
    `═══════════════════════════════════════════════`,
    ``,
    `总行数: ${data.length} | 重复行: ${duplicates.length} | 唯一行: ${seen.size}`,
    `重复率: ${((duplicates.length / data.length) * 100).toFixed(1)}%`,
    ``,
  ];

  const preview = duplicates.slice(0, 10);
  for (const d of preview) {
    lines.push(`  第 ${d.row} 行 与第 ${d.firstSeen} 行重复`);
  }
  if (duplicates.length > 10) {
    lines.push(`  ... 还有 ${duplicates.length - 10} 行重复`);
  }

  return lines.join("\n");
}

// ── 异常值检测 ────────────────────────────────────────────────────────────

/**
 * 使用 IQR 方法检测数值列的异常值
 */
export function outlierReport(data) {
  if (!data || data.length === 0) return "❌ 数据为空";

  const columns = Object.keys(data[0]);
  const results = [];

  for (const col of columns) {
    const nums = data.map((r) => r[col]).filter((v) => typeof v === "number" && !isNaN(v));
    if (nums.length < 4) continue; // 数据太少无法判断

    const q1 = percentile(nums, 25);
    const q3 = percentile(nums, 75);
    const iqr = q3 - q1;
    const lowerBound = q1 - 1.5 * iqr;
    const upperBound = q3 + 1.5 * iqr;

    const outliers = nums.filter((v) => v < lowerBound || v > upperBound);
    if (outliers.length > 0) {
      results.push({
        col,
        count: outliers.length,
        rate: ((outliers.length / nums.length) * 100).toFixed(1),
        lowerBound: lowerBound.toFixed(4),
        upperBound: upperBound.toFixed(4),
        min: Math.min(...outliers).toFixed(4),
        max: Math.max(...outliers).toFixed(4),
      });
    }
  }

  if (results.length === 0) {
    return `✅ 未检测到明显异常值（使用 IQR 1.5 倍方法）`;
  }

  results.sort((a, b) => b.count - a.count);

  const lines = [
    `🔍 异常值检测报告（IQR 方法）`,
    `═══════════════════════════════════════════════════════`,
    ``,
    `检测方法: 值 < Q1 - 1.5×IQR 或 值 > Q3 + 1.5×IQR`,
    ``,
  ];

  for (const r of results) {
    lines.push(`  📌 ${r.col}`);
    lines.push(`     异常值数量: ${r.count} (${r.rate}%)`);
    lines.push(`     正常范围: [${r.lowerBound}, ${r.upperBound}]`);
    lines.push(`     异常值范围: [${r.min}, ${r.max}]`);
    lines.push(``);
  }

  return lines.join("\n");
}
