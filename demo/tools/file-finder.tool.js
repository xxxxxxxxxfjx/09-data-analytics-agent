/**
 * 工具插件：智能文件发现
 *
 * 当用户说"打开 xxx 数据"但路径不精确时，
 * Agent 调用此工具在项目目录中智能搜索匹配的文件。
 *
 * 搜索策略：
 *   1. 精确路径匹配（用户给了完整路径）
 *   2. 当前数据目录（data/）
 *   3. 向上搜索父目录（最多 2 层）
 *   4. 向下搜索子目录（最多 3 层深度）
 *   5. 同级兄弟目录
 *   6. 支持按文件类型过滤（csv, json, txt, xlsx 等）
 *   7. 模糊匹配文件名（包含关键词即可）
 */

import * as z from "zod";
import { readdirSync, statSync, existsSync } from "fs";
import { join, dirname, basename, extname, resolve } from "path";
import { fileURLToPath } from "url";

// ── 获取项目根目录 ──
const __dirname = dirname(fileURLToPath(import.meta.url));
// 从 demo/tools/ 向上 3 层到达项目根目录
const PROJECT_ROOT = resolve(__dirname, "..", "..", "..");

// ── 支持的数据文件扩展名 ──
const DATA_EXTENSIONS = new Set([
  ".csv", ".json", ".txt", ".tsv",
  ".xlsx", ".xls", ".xml", ".yaml", ".yml",
]);

/**
 * 递归扫描目录，收集所有匹配的文件
 * @param {string} dir - 要扫描的目录路径
 * @param {number} maxDepth - 最大递归深度
 * @param {number} currentDepth - 当前深度
 * @returns {Array<{path: string, name: string, ext: string, size: number}>}
 */
function scanDirectory(dir, maxDepth = 3, currentDepth = 0) {
  const results = [];

  // 超过最大深度就停止递归
  if (currentDepth > maxDepth) return results;

  // 尝试读取目录内容（可能没权限或不存在）
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return results; // 读取失败就跳过
  }

  for (const entry of entries) {
    const fullPath = join(dir, entry.name);

    // 跳过 node_modules、.git 等无关目录
    if (entry.isDirectory()) {
      if (["node_modules", ".git", "dist", ".next", ".cache"].includes(entry.name)) {
        continue;
      }
      // 递归扫描子目录
      results.push(...scanDirectory(fullPath, maxDepth, currentDepth + 1));
    } else if (entry.isFile()) {
      const ext = extname(entry.name).toLowerCase();
      // 只收集数据文件类型
      if (DATA_EXTENSIONS.has(ext)) {
        let size = 0;
        try {
          size = statSync(fullPath).size;
        } catch { /* ignore */ }
        results.push({
          path: fullPath,                           // 完整路径
          name: entry.name,                         // 文件名
          ext,                                      // 扩展名
          size,                                     // 文件大小（字节）
          relativePath: fullPath.replace(PROJECT_ROOT, "").replace(/\\/g, "/"), // 相对路径
        });
      }
    }
  }

  return results;
}

/**
 * 格式化文件大小为人类可读格式
 * @param {number} bytes
 * @returns {string}
 */
function formatSize(bytes) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

/**
 * 智能搜索文件
 * @param {string} keyword - 文件名关键词
 * @param {string} [fileType] - 文件类型过滤
 * @returns {string} - 搜索结果文本
 */
function smartSearch(keyword, fileType) {
  // ── 构建搜索目录列表（按优先级）──
  const searchDirs = [];

  // 优先级 1：data/ 目录（最可能存放数据文件）
  const dataDir = join(PROJECT_ROOT, "data");
  if (existsSync(dataDir)) {
    searchDirs.push({ dir: dataDir, label: "数据目录 (data/)", depth: 2 });
  }

  // 优先级 2：项目根目录（浅扫描）
  searchDirs.push({ dir: PROJECT_ROOT, label: "项目根目录", depth: 1 });

  // 优先级 3：各章节目录（同级兄弟目录）
  try {
    const rootEntries = readdirSync(PROJECT_ROOT, { withFileTypes: true });
    for (const entry of rootEntries) {
      if (entry.isDirectory() && /^\d{2}-/.test(entry.name)) {
        const chapterDir = join(PROJECT_ROOT, entry.name);
        searchDirs.push({ dir: chapterDir, label: `章节 ${entry.name}`, depth: 2 });
      }
    }
  } catch { /* ignore */ }

  // 优先级 4：向上查找（父目录、祖父目录）
  const parent = dirname(PROJECT_ROOT);
  if (existsSync(parent)) {
    searchDirs.push({ dir: parent, label: "上级目录", depth: 1 });
  }
  const grandParent = dirname(parent);
  if (existsSync(grandParent) && grandParent !== parent) {
    searchDirs.push({ dir: grandParent, label: "上上级目录", depth: 1 });
  }

  // ── 执行搜索 ──
  const allFiles = [];
  const seenPaths = new Set(); // 去重

  for (const { dir, label, depth } of searchDirs) {
    const found = scanDirectory(dir, depth);
    for (const f of found) {
      if (!seenPaths.has(f.path)) {
        seenPaths.add(f.path);
        f.source = label; // 标记来源
        allFiles.push(f);
      }
    }
  }

  // ── 过滤 ──
  let matches = allFiles;

  // 按文件类型过滤
  if (fileType) {
    const ext = fileType.startsWith(".") ? fileType.toLowerCase() : "." + fileType.toLowerCase();
    matches = matches.filter((f) => f.ext === ext);
  }

  // 按关键词模糊匹配（文件名或路径包含关键词）
  if (keyword) {
    const kw = keyword.toLowerCase();
    matches = matches.filter(
      (f) =>
        f.name.toLowerCase().includes(kw) ||
        f.relativePath.toLowerCase().includes(kw),
    );
  }

  // ── 生成结果 ──
  if (matches.length === 0) {
    // 没找到匹配的，列出所有可用数据文件供用户选择
    const allDataFiles = allFiles.slice(0, 20); // 最多显示 20 个
    const lines = [
      `❌ 未找到匹配 "${keyword || "*"}" ${fileType ? `(类型: ${fileType})` : ""} 的文件。`,
      ``,
      `📂 项目中可用的数据文件（共 ${allFiles.length} 个）:`,
    ];
    for (const f of allDataFiles) {
      lines.push(`  📄 ${f.relativePath} (${formatSize(f.size)}) [${f.source}]`);
    }
    if (allFiles.length > 20) {
      lines.push(`  ... 还有 ${allFiles.length - 20} 个文件`);
    }
    lines.push(``, `💡 提示: 请尝试更精确的文件名，或指定文件类型如 csv、json`);
    return lines.join("\n");
  }

  // 找到了匹配的文件
  const lines = [
    `🔍 找到 ${matches.length} 个匹配文件:`,
    ``,
  ];
  for (const f of matches.slice(0, 15)) {
    lines.push(`  📄 ${f.relativePath}`);
    lines.push(`     大小: ${formatSize(f.size)} | 类型: ${f.ext} | 来源: ${f.source}`);
    lines.push(`     完整路径: ${f.path}`);
    lines.push(``);
  }
  if (matches.length > 15) {
    lines.push(`  ... 还有 ${matches.length - 15} 个匹配文件`);
  }
  lines.push(`💡 提示: 你可以让我 "加载 <文件路径> 的数据" 来分析这些文件。`);

  return lines.join("\n");
}

// ── 导出工具定义 ──
export default {
  name: "findFile",

  description:
    "在项目目录中智能搜索数据文件。" +
    "当用户想打开某个文件但路径不确定时使用此工具。" +
    "会在 data/ 目录、项目根目录、各章节目录、上级目录中搜索。" +
    "支持按文件名关键词模糊搜索和按类型（csv/json/txt/xlsx）过滤。" +
    "找不到时会列出所有可用的数据文件。",

  schema: z.object({
    keyword: z
      .string()
      .optional()
      .describe("文件名关键词，如 'financial'、'employees'、'metrics'"),
    fileType: z
      .string()
      .optional()
      .describe("文件类型过滤，如 'csv'、'json'、'txt'、'xlsx'"),
  }),

  execute: async (input) => {
    return smartSearch(input.keyword || "", input.fileType || "");
  },
};
