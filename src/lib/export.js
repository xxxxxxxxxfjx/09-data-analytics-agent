/**
 * 数据导出模块
 *
 * 功能：
 *   - 导出当前数据为 CSV 文件
 *   - 导出当前数据为 JSON 文件
 *   - 支持指定列导出
 *   - 自动生成带时间戳的文件名
 */

import { writeFileSync, mkdirSync, existsSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));

/**
 * 获取输出目录路径
 */
function getOutputDir() {
  const outputDir = join(__dirname, "..", "..", "output");
  if (!existsSync(outputDir)) {
    mkdirSync(outputDir, { recursive: true });
  }
  return outputDir;
}

/**
 * 生成带时间戳的文件名
 */
function generateFileName(prefix, ext) {
  const now = new Date();
  const ts = now.toISOString().replace(/[:.]/g, "-").substring(0, 19);
  return `${prefix}-${ts}.${ext}`;
}

// ── CSV 导出 ──────────────────────────────────────────────────────────────

/**
 * 将数据导出为 CSV 文件
 * @param {Array<Object>} data - 数据数组
 * @param {string[]} [selectedColumns] - 可选，指定导出的列
 * @param {string} [fileName] - 可选，指定文件名
 * @returns {string} 导出结果信息
 */
export function exportToCsv(data, selectedColumns, fileName) {
  if (!data || data.length === 0) return "❌ 数据为空，无法导出";

  const allColumns = Object.keys(data[0]);
  const columns = selectedColumns
    ? selectedColumns.filter((c) => allColumns.includes(c))
    : allColumns;

  if (columns.length === 0) {
    return `❌ 指定的列均不存在。可用列: ${allColumns.join(", ")}`;
  }

  // 构建 CSV 内容
  const header = columns.join(",");
  const rows = data.map((row) =>
    columns.map((col) => {
      const val = row[col];
      if (val === null || val === undefined) return "";
      const str = String(val);
      // 如果包含逗号、引号或换行，用引号包裹
      if (str.includes(",") || str.includes('"') || str.includes("\n")) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    }).join(","),
  );

  const csv = [header, ...rows].join("\n");

  // 写入文件
  const outputDir = getOutputDir();
  const finalName = fileName || generateFileName("export", "csv");
  const outputPath = join(outputDir, finalName);
  writeFileSync(outputPath, csv, "utf-8");

  return [
    `✅ CSV 文件导出成功！`,
    `📁 文件路径: ${outputPath}`,
    `📊 导出数据: ${data.length} 行 × ${columns.length} 列`,
    `📋 导出列: ${columns.join(", ")}`,
  ].join("\n");
}

// ── JSON 导出 ─────────────────────────────────────────────────────────────

/**
 * 将数据导出为 JSON 文件
 * @param {Array<Object>} data - 数据数组
 * @param {string[]} [selectedColumns] - 可选，指定导出的列
 * @param {string} [fileName] - 可选，指定文件名
 * @returns {string} 导出结果信息
 */
export function exportToJson(data, selectedColumns, fileName) {
  if (!data || data.length === 0) return "❌ 数据为空，无法导出";

  const allColumns = Object.keys(data[0]);
  const columns = selectedColumns
    ? selectedColumns.filter((c) => allColumns.includes(c))
    : allColumns;

  if (columns.length === 0) {
    return `❌ 指定的列均不存在。可用列: ${allColumns.join(", ")}`;
  }

  // 如果选择了部分列，裁剪数据
  let exportData = data;
  if (selectedColumns) {
    exportData = data.map((row) => {
      const obj = {};
      for (const col of columns) {
        obj[col] = row[col];
      }
      return obj;
    });
  }

  const json = JSON.stringify(exportData, null, 2);

  // 写入文件
  const outputDir = getOutputDir();
  const finalName = fileName || generateFileName("export", "json");
  const outputPath = join(outputDir, finalName);
  writeFileSync(outputPath, json, "utf-8");

  return [
    `✅ JSON 文件导出成功！`,
    `📁 文件路径: ${outputPath}`,
    `📊 导出数据: ${data.length} 行 × ${columns.length} 列`,
    `📋 导出列: ${columns.join(", ")}`,
    `📦 文件大小: ${(json.length / 1024).toFixed(1)} KB`,
  ].join("\n");
}
