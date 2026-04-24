/**
 * CSV 数据加载工具
 *
 * 功能：读取金融投资组合的 CSV 文件，解析为结构化数据对象数组
 * 支持：按股票代码、行业板块、日期范围进行过滤
 * 特点：纯 Node.js 实现，不依赖任何第三方 CSV 解析库
 */

// 引入 Node.js 内置文件系统模块，用于读取 CSV 文件
import { readFileSync } from "fs";
// 引入路径处理模块，用于拼接文件路径
import { join, dirname } from "path";
// 引入 URL 工具，用于获取当前文件所在目录（ES Module 中没有 __dirname）
import { fileURLToPath } from "url";

// ── CSV 行解析器 ──────────────────────────────────────────────────────────
// 手动解析 CSV 的一行，正确处理带引号的字段（如公司名 "Apple Inc."）

/**
 * 解析 CSV 的一行文本，返回字段数组
 * @param {string} line - CSV 的一行原始文本
 * @returns {string[]} - 解析后的字段数组
 */
function parseCsvLine(line) {
  const fields = [];       // 存放解析后的所有字段
  let current = "";        // 当前正在拼接的字段内容
  let inQuotes = false;    // 标记是否处于引号内部（用于处理含逗号的字段）

  // 逐字符遍历整行
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]; // 取出当前字符
    if (ch === '"') {
      // 遇到引号：切换引号状态（进入/退出引号模式）
      inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      // 遇到逗号且不在引号内：说明当前字段结束
      fields.push(current.trim()); // 去除首尾空格后存入数组
      current = ""; // 重置，开始下一个字段
    } else {
      // 普通字符：追加到当前字段
      current += ch;
    }
  }
  // 最后一个字段没有逗号结尾，手动推入
  fields.push(current.trim());
  return fields;
}

// ── 数据缓存 ──────────────────────────────────────────────────────────────
// 用 Map 做路径级缓存：同一个文件只读一次，不同文件各自缓存
// key = 文件绝对路径, value = 解析后的数据数组

const cache = new Map(); // 路径 → 数据数组 的缓存

/**
 * 加载默认的金融投资组合 CSV 数据（data/financial-portfolio.csv）
 * 首次调用时读取文件并解析，后续调用直接返回缓存
 * @returns {Array<Object>} - 结构化的金融数据对象数组
 */
export function loadFinancialData() {
  // 获取当前文件所在目录（ES Module 的 __dirname 替代方案）
  const __dirname = dirname(fileURLToPath(import.meta.url));
  // 拼接默认 CSV 文件的绝对路径
  const csvPath = join(__dirname, "..", "..", "data", "financial-portfolio.csv");
  // 使用通用加载函数
  return loadCsvFromPath(csvPath);
}

/**
 * 从任意路径加载 CSV 文件（通用版）
 *
 * 与 loadFinancialData 的区别：
 *   - loadFinancialData 只加载默认的金融数据文件
 *   - loadCsvFromPath 可以加载用户指定的任意 CSV 文件
 *
 * 自动推断列类型：
 *   - 数字列 → parseFloat
 *   - 其他列 → 保留字符串
 *
 * @param {string} filePath - CSV 文件的绝对路径
 * @returns {Array<Object>} - 解析后的对象数组
 */
export function loadCsvFromPath(filePath) {
  // 检查缓存：同一文件只读一次
  if (cache.has(filePath)) return cache.get(filePath);

  // 检查文件是否存在
  let raw;
  try {
    // 同步读取 CSV 文件全部内容
    raw = readFileSync(filePath, "utf-8");
  } catch (err) {
    throw new Error(`无法读取文件: ${filePath}\n原因: ${err.message}`);
  }

  // 按换行符分割为行数组，过滤掉空行
  const lines = raw.split("\n").filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    throw new Error(`文件内容太少: ${filePath}（至少需要表头 + 1 行数据）`);
  }

  // 解析表头（第 0 行），获取列名
  const headers = parseCsvLine(lines[0]);

  const rows = []; // 存放最终解析结果

  // 从第 1 行开始遍历（第 0 行是表头）
  for (let i = 1; i < lines.length; i++) {
    const fields = parseCsvLine(lines[i]); // 解析当前行
    if (fields.length < headers.length) continue; // 字段数不够就跳过

    // 动态构建行对象：根据表头列名作为 key
    const row = {};
    for (let j = 0; j < headers.length; j++) {
      const key = headers[j].trim();   // 列名
      const val = fields[j];           // 单元格值
      // 自动推断类型：看起来像数字就转为数字，否则保留字符串
      const num = Number(val);
      row[key] = val !== "" && !isNaN(num) ? num : val;
    }
    rows.push(row);
  }

  // 存入缓存
  cache.set(filePath, rows);
  return rows; // 返回解析后的数据
}

/**
 * 获取 CSV 文件的列信息摘要（用于 Agent 理解未知文件结构）
 * @param {string} filePath - CSV 文件路径
 * @returns {string} - 文件结构描述文本
 */
export function getCsvStructure(filePath) {
  const data = loadCsvFromPath(filePath);
  if (data.length === 0) return "文件为空";

  const columns = Object.keys(data[0]);
  const lines = [
    `📄 文件: ${filePath}`,
    `📊 共 ${data.length} 行, ${columns.length} 列`,
    ``,
    `列名及类型:`,
  ];

  // 分析每一列的类型和示例值
  for (const col of columns) {
    const sample = data[0][col];
    const type = typeof sample === "number" ? "数字" : "文本";
    lines.push(`  • ${col} (${type}) — 示例: ${sample}`);
  }

  lines.push(``);
  lines.push(`前 3 行预览:`);
  for (const row of data.slice(0, 3)) {
    const vals = columns.map((c) => `${c}=${row[c]}`).join(", ");
    lines.push(`  ${vals}`);
  }

  return lines.join("\n");
}

// ── 数据过滤 ──────────────────────────────────────────────────────────────

/**
 * 根据条件过滤金融数据
 * @param {Array<Object>} data - 原始数据数组
 * @param {Object} options - 过滤条件
 * @param {string} [options.ticker] - 按股票代码过滤，如 "AAPL"
 * @param {string} [options.sector] - 按行业板块过滤，如 "Technology"
 * @param {string} [options.startDate] - 起始日期，如 "2024-06-01"
 * @param {string} [options.endDate] - 截止日期，如 "2024-12-31"
 * @returns {Array<Object>} - 过滤后的数据
 */
export function filterData(data, options) {
  let filtered = data; // 从全量数据开始

  // 如果指定了股票代码，只保留匹配的行
  if (options.ticker) {
    const t = options.ticker.toUpperCase(); // 统一转大写确保匹配
    filtered = filtered.filter((r) => r.ticker === t);
  }
  // 如果指定了行业，模糊匹配（包含即可）
  if (options.sector) {
    const s = options.sector.toLowerCase(); // 统一转小写
    filtered = filtered.filter((r) => r.sector.toLowerCase().includes(s));
  }
  // 如果指定了起始日期，过滤掉更早的数据
  if (options.startDate) {
    filtered = filtered.filter((r) => r.date >= options.startDate);
  }
  // 如果指定了截止日期，过滤掉更晚的数据
  if (options.endDate) {
    filtered = filtered.filter((r) => r.date <= options.endDate);
  }

  return filtered; // 返回过滤结果
}

// ── 数据摘要 ──────────────────────────────────────────────────────────────

/**
 * 生成数据集的文本摘要，供 Agent 在终端展示
 * @param {Array<Object>} data - 数据数组
 * @returns {string} - 格式化的文本摘要
 */
export function getDataSummary(data) {
  // 提取所有不重复的股票代码
  const tickers = [...new Set(data.map((r) => r.ticker))];
  // 提取所有不重复的行业板块
  const sectors = [...new Set(data.map((r) => r.sector))];
  // 获取日期范围（第一条和最后一条数据的日期）
  const dateRange = {
    from: data[0]?.date ?? "N/A",       // 使用可选链防止空数组报错
    to: data[data.length - 1]?.date ?? "N/A",
  };

  // 拼接摘要文本
  const lines = [
    `📊 金融投资组合数据摘要`,
    `───────────────────────────────────`,
    `总记录数    : ${data.length}`,
    `日期范围    : ${dateRange.from} → ${dateRange.to}`,
    `股票数(${tickers.length})  : ${tickers.join(", ")}`,
    `行业数(${sectors.length})  : ${sectors.join(", ")}`,
    ``,
    `前 5 行数据预览:`,
  ];

  // 输出前 5 行的关键信息
  for (const row of data.slice(0, 5)) {
    lines.push(
      `  ${row.date} | ${row.ticker.padEnd(6)} | 收盘: $${row.close.toFixed(2)} | 收益: ${row.daily_return.toFixed(2)}% | ${row.sector}`,
    );
  }

  return lines.join("\n"); // 用换行符连接所有行
}
