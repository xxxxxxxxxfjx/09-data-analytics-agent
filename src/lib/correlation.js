/**
 * 相关性分析模块
 *
 * 功能：
 *   - 自动识别数值列，计算 Pearson 相关系数矩阵
 *   - 发现强正相关和强负相关的列对
 *   - 支持指定列进行分析
 *   - 生成格式化的文本报告
 */

// ── 工具函数 ──────────────────────────────────────────────────────────────

function mean(arr) {
  if (arr.length === 0) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

/**
 * 计算两列的 Pearson 相关系数
 * r = Σ((xi - x̄)(yi - ȳ)) / (n-1) / (sx * sy)
 */
function pearson(xArr, yArr) {
  const n = Math.min(xArr.length, yArr.length);
  if (n < 3) return 0;

  const mx = mean(xArr.slice(0, n));
  const my = mean(yArr.slice(0, n));

  let sumXY = 0, sumX2 = 0, sumY2 = 0;
  for (let i = 0; i < n; i++) {
    const dx = xArr[i] - mx;
    const dy = yArr[i] - my;
    sumXY += dx * dy;
    sumX2 += dx * dx;
    sumY2 += dy * dy;
  }

  const denom = Math.sqrt(sumX2 * sumY2);
  return denom === 0 ? 0 : sumXY / denom;
}

/**
 * 获取数据中所有数值列的列名
 */
function getNumericColumns(data) {
  if (data.length === 0) return [];
  const columns = Object.keys(data[0]);
  return columns.filter((col) => {
    const sample = data.slice(0, Math.min(50, data.length));
    const numCount = sample.filter((r) => typeof r[col] === "number" && !isNaN(r[col])).length;
    return numCount / sample.length > 0.8;
  });
}

// ── 相关系数矩阵 ──────────────────────────────────────────────────────────

/**
 * 计算相关系数矩阵并生成报告
 * @param {Array<Object>} data - 数据数组
 * @param {string[]} [selectedColumns] - 可选，指定分析的列
 * @returns {string} 格式化的相关性报告
 */
export function correlationMatrix(data, selectedColumns) {
  if (!data || data.length === 0) return "❌ 数据为空，无法计算相关性";

  const numCols = selectedColumns
    ? selectedColumns.filter((c) => getNumericColumns(data).includes(c))
    : getNumericColumns(data);

  if (numCols.length < 2) {
    return "❌ 数值列不足 2 个，无法计算相关性。当前数值列: " + numCols.join(", ");
  }

  // 限制矩阵大小，避免输出过长
  const cols = numCols.slice(0, 12);

  // 构建相关系数矩阵
  const matrix = [];
  for (let i = 0; i < cols.length; i++) {
    const row = [];
    const xArr = data.map((r) => r[cols[i]]).filter((v) => typeof v === "number");
    for (let j = 0; j < cols.length; j++) {
      if (i === j) {
        row.push(1);
      } else if (j < i) {
        row.push(matrix[j][i]); // 对称矩阵
      } else {
        const yArr = data.map((r) => r[cols[j]]).filter((v) => typeof v === "number");
        row.push(pearson(xArr, yArr));
      }
    }
    matrix.push(row);
  }

  // ── 生成报告 ──
  const lines = [
    `🔗 相关性分析报告（Pearson 相关系数）`,
    `═══════════════════════════════════════════════════════`,
    ``,
    `分析列数: ${cols.length} | 数据行数: ${data.length}`,
    ``,
  ];

  // 相关系数矩阵（紧凑格式）
  const colWidth = 10;
  const labelWidth = 16;

  lines.push(`📊 相关系数矩阵`);
  lines.push(`${"".padEnd(labelWidth)} ${cols.map((c) => c.substring(0, colWidth).padStart(colWidth)).join(" ")}`);
  lines.push(`${"─".repeat(labelWidth)} ${cols.map(() => "─".repeat(colWidth)).join(" ")}`);

  for (let i = 0; i < cols.length; i++) {
    const values = matrix[i].map((v) => {
      const str = v.toFixed(3);
      return str.padStart(colWidth);
    }).join(" ");
    lines.push(`${cols[i].substring(0, labelWidth).padEnd(labelWidth)} ${values}`);
  }

  // ── 强相关发现 ──
  const pairs = [];
  for (let i = 0; i < cols.length; i++) {
    for (let j = i + 1; j < cols.length; j++) {
      pairs.push({
        colA: cols[i],
        colB: cols[j],
        r: matrix[i][j],
        absR: Math.abs(matrix[i][j]),
      });
    }
  }

  pairs.sort((a, b) => b.absR - a.absR);

  lines.push(``);
  lines.push(`🔥 强相关发现（|r| > 0.5）`);
  lines.push(`${"─".repeat(60)}`);

  const strong = pairs.filter((p) => p.absR > 0.5);
  if (strong.length === 0) {
    lines.push(`  未发现强相关列对`);
  } else {
    for (const p of strong.slice(0, 15)) {
      const sign = p.r > 0 ? "🟢 正相关" : "🔴 负相关";
      const strength = p.absR > 0.8 ? "【强】" : p.absR > 0.6 ? "【中】" : "【弱】";
      lines.push(`  ${sign} ${strength} ${p.colA} ↔ ${p.colB} : r = ${p.r.toFixed(4)}`);
    }
  }

  // ── 弱相关（接近独立）──
  const weak = pairs.filter((p) => p.absR < 0.1);
  if (weak.length > 0) {
    lines.push(``);
    lines.push(`📎 几乎无相关（|r| < 0.1）`);
    for (const p of weak.slice(0, 5)) {
      lines.push(`  ⚪ ${p.colA} ↔ ${p.colB} : r = ${p.r.toFixed(4)}`);
    }
  }

  return lines.join("\n");
}
