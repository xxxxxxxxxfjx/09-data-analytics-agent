/**
 * 通用图表生成器
 *
 * 支持任意数据集的灵活可视化，由用户或 Agent 指定：
 *   bar     — 柱状图（分组对比）
 *   line    — 折线图（趋势变化）
 *   pie     — 饼图/环形图（占比分布）
 *   scatter — 散点图（两变量关系）
 *   table   — 数据表格（前 100 行预览）
 *
 * 与 report-generator.js 的区别：
 *   report-generator 是金融专用的固定 5 图仪表盘
 *   chart-generator  是通用的、按需生成单个图表
 */

import { writeFileSync, mkdirSync, existsSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));

// ── 配色方案 ──────────────────────────────────────────────────────────────

const COLORS = [
  "#4dc9f6", "#f67019", "#f53794", "#537bc4", "#acc236",
  "#166a8f", "#00a950", "#58595b", "#8549ba", "#e6194b",
  "#3cb44b", "#ffe119", "#4363d8", "#f58231", "#911eb4",
];

// ── 工具函数 ──────────────────────────────────────────────────────────────

function mean(arr) {
  if (!arr.length) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function agg(values, func) {
  const nums = values.filter((v) => typeof v === "number" && !isNaN(v));
  if (!nums.length && func !== "count") return 0;
  switch (func) {
    case "count":  return values.length;
    case "sum":    return nums.reduce((a, b) => a + b, 0);
    case "min":    return Math.min(...nums);
    case "max":    return Math.max(...nums);
    case "mean":
    default:       return mean(nums);
  }
}

function isNumeric(data, col) {
  const sample = data.slice(0, 50);
  return sample.filter((r) => typeof r[col] === "number" && !isNaN(r[col])).length / sample.length > 0.8;
}

function isDateLike(data, col) {
  const sample = data.slice(0, 20);
  return sample.filter((r) => /^\d{4}[-/]\d{2}[-/]\d{2}/.test(String(r[col]))).length / sample.length > 0.8;
}

function detectNumericCols(data) {
  return Object.keys(data[0]).filter((c) => isNumeric(data, c));
}

function detectDateCol(data) {
  return Object.keys(data[0]).find((c) => isDateLike(data, c)) || null;
}

function getOutputDir() {
  const dir = join(__dirname, "..", "..", "output");
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  return dir;
}

function ts() {
  return new Date().toISOString().replace(/[:.]/g, "-").substring(0, 19);
}

// ── HTML 页面外壳 ─────────────────────────────────────────────────────────

function htmlShell(title, bodyHTML, scriptJS) {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.7/dist/chart.umd.min.js"><\/script>
  <style>
    *{margin:0;padding:0;box-sizing:border-box}
    body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#0f172a;color:#e2e8f0;padding:24px}
    h1{text-align:center;font-size:1.8rem;margin-bottom:8px;background:linear-gradient(135deg,#60a5fa,#a78bfa);-webkit-background-clip:text;-webkit-text-fill-color:transparent}
    .sub{text-align:center;color:#94a3b8;margin-bottom:32px;font-size:.9rem}
    .card{background:#1e293b;border-radius:16px;padding:24px;box-shadow:0 4px 24px rgba(0,0,0,.3);max-width:960px;margin:0 auto 24px}
    .card h2{font-size:1.1rem;margin-bottom:16px;color:#93c5fd}
    canvas{width:100%!important;max-height:500px}
    table{width:100%;border-collapse:collapse;font-size:.85rem}
    th{background:#334155;color:#93c5fd;padding:10px 12px;text-align:left;position:sticky;top:0}
    td{padding:8px 12px;border-bottom:1px solid #334155}
    tr:hover td{background:#334155}
    .ft{text-align:center;color:#475569;margin-top:32px;font-size:.8rem}
  </style>
</head>
<body>
  <h1>📊 ${title}</h1>
  <p class="sub">由大数据分析 Agent 生成 &bull; ${new Date().toLocaleDateString("zh-CN")}</p>
  ${bodyHTML}
  <p class="ft">Powered by LangChain.js &bull; Chart.js</p>
  ${scriptJS ? `<script>\n${scriptJS}\n<\/script>` : ""}
</body>
</html>`;
}

// ── 柱状图 ────────────────────────────────────────────────────────────────

function buildBar(data, opts) {
  const catCol = opts.groupBy || opts.xColumn;
  if (!catCol) {
    const cats = Object.keys(data[0]).filter((c) => !isNumeric(data, c) && !isDateLike(data, c));
    if (!cats.length) return { error: "柱状图需要一个分类列，请指定 groupBy 或 xColumn" };
    opts.groupBy = cats[0];
    return buildBar(data, opts);
  }

  const valCol = opts.yColumn || detectNumericCols(data)[0];
  if (!valCol && opts.aggFunc !== "count") return { error: "未找到数值列，请指定 yColumn" };

  const func = opts.aggFunc || "mean";
  const funcLabel = { count: "计数", sum: "求和", mean: "均值", min: "最小值", max: "最大值" };
  const groups = [...new Set(data.map((r) => String(r[catCol] ?? "(空)")))];
  const values = groups.map((g) => {
    const rows = data.filter((r) => String(r[catCol] ?? "(空)") === g);
    return parseFloat(agg(func === "count" ? rows : rows.map((r) => r[valCol]), func).toFixed(2));
  });
  const colors = groups.map((_, i) => COLORS[i % COLORS.length]);

  const chartTitle = opts.title || `${catCol} — ${valCol || ""} ${funcLabel[func] || func}`;

  const body = `<div class="card"><h2>${chartTitle}</h2><canvas id="c1"></canvas></div>`;
  const script = `new Chart(document.getElementById('c1'),{
  type:'bar',
  data:{labels:${JSON.stringify(groups)},datasets:[{label:'${valCol || "count"} (${funcLabel[func]||func})',data:${JSON.stringify(values)},backgroundColor:${JSON.stringify(colors)},borderRadius:6}]},
  options:{responsive:true,plugins:{legend:{display:false}},scales:{y:{ticks:{color:'#94a3b8'},grid:{color:'#1e293b'}},x:{ticks:{color:'#94a3b8'},grid:{display:false}}}}
});`;

  return { body, script, chartTitle };
}

// ── 折线图 ────────────────────────────────────────────────────────────────

function buildLine(data, opts) {
  const xCol = opts.xColumn || detectDateCol(data);
  if (!xCol) return { error: "折线图需要 X 轴列（通常是日期），请指定 xColumn" };

  const valCol = opts.yColumn || detectNumericCols(data)[0];
  if (!valCol) return { error: "未找到数值列，请指定 yColumn" };

  const chartTitle = opts.title || `${valCol} 趋势`;

  if (opts.groupBy) {
    // 多条线
    const groups = [...new Set(data.map((r) => String(r[opts.groupBy])))].slice(0, 10);
    const xVals = [...new Set(data.map((r) => String(r[xCol])))].sort();
    const datasets = groups.map((g, i) => {
      const gData = data.filter((r) => String(r[opts.groupBy]) === g);
      const pts = xVals.map((x) => {
        const m = gData.filter((r) => String(r[xCol]) === x);
        return m.length ? parseFloat(mean(m.map((r) => r[valCol])).toFixed(2)) : null;
      });
      return { label: g, data: pts, borderColor: COLORS[i % COLORS.length], backgroundColor: COLORS[i % COLORS.length] + "20", tension: 0.3, pointRadius: 3, borderWidth: 2, spanGaps: true };
    });
    const body = `<div class="card"><h2>${chartTitle}（按 ${opts.groupBy} 分组）</h2><canvas id="c1"></canvas></div>`;
    const script = `new Chart(document.getElementById('c1'),{
  type:'line',
  data:{labels:${JSON.stringify(xVals)},datasets:${JSON.stringify(datasets)}},
  options:{responsive:true,interaction:{mode:'index',intersect:false},plugins:{legend:{labels:{color:'#94a3b8'}}},scales:{y:{ticks:{color:'#94a3b8'},grid:{color:'#334155'}},x:{ticks:{color:'#94a3b8',maxTicksLimit:12},grid:{display:false}}}}
});`;
    return { body, script, chartTitle };
  }

  // 单线
  const sorted = [...data].sort((a, b) => String(a[xCol]).localeCompare(String(b[xCol])));
  let labels = sorted.map((r) => String(r[xCol]));
  let values = sorted.map((r) => r[valCol]);
  // 采样
  if (labels.length > 300) {
    const step = Math.ceil(labels.length / 300);
    labels = labels.filter((_, i) => i % step === 0);
    values = values.filter((_, i) => i % step === 0);
  }
  const body = `<div class="card"><h2>${chartTitle}</h2><canvas id="c1"></canvas></div>`;
  const script = `new Chart(document.getElementById('c1'),{
  type:'line',
  data:{labels:${JSON.stringify(labels)},datasets:[{label:'${valCol}',data:${JSON.stringify(values)},borderColor:'#60a5fa',backgroundColor:'#60a5fa20',tension:0.3,pointRadius:${labels.length > 50 ? 0 : 3},borderWidth:2}]},
  options:{responsive:true,plugins:{legend:{display:false}},scales:{y:{ticks:{color:'#94a3b8'},grid:{color:'#334155'}},x:{ticks:{color:'#94a3b8',maxTicksLimit:12},grid:{display:false}}}}
});`;
  return { body, script, chartTitle };
}

// ── 饼图 ──────────────────────────────────────────────────────────────────

function buildPie(data, opts) {
  const catCol = opts.groupBy;
  if (!catCol) {
    const cats = Object.keys(data[0]).filter((c) => !isNumeric(data, c) && !isDateLike(data, c));
    if (!cats.length) return { error: "饼图需要一个分类列，请指定 groupBy" };
    opts.groupBy = cats[0];
    return buildPie(data, opts);
  }

  const groups = [...new Set(data.map((r) => String(r[catCol] ?? "(空)")))];
  const func = opts.aggFunc || (opts.yColumn ? "sum" : "count");
  const funcLabel = { count: "计数", sum: "求和", mean: "均值", min: "最小值", max: "最大值" };

  let values;
  if (func === "count" || !opts.yColumn) {
    values = groups.map((g) => data.filter((r) => String(r[catCol] ?? "(空)") === g).length);
  } else {
    values = groups.map((g) => {
      const rows = data.filter((r) => String(r[catCol] ?? "(空)") === g);
      return parseFloat(agg(rows.map((r) => r[opts.yColumn]), func).toFixed(2));
    });
  }
  const colors = groups.map((_, i) => COLORS[i % COLORS.length]);
  const chartTitle = opts.title || `${catCol} ${opts.yColumn ? opts.yColumn + " " : ""}${funcLabel[func] || func} 分布`;

  const body = `<div class="card"><h2>${chartTitle}</h2><canvas id="c1"></canvas></div>`;
  const script = `new Chart(document.getElementById('c1'),{
  type:'doughnut',
  data:{labels:${JSON.stringify(groups)},datasets:[{data:${JSON.stringify(values)},backgroundColor:${JSON.stringify(colors)},borderWidth:0}]},
  options:{responsive:true,plugins:{legend:{position:'bottom',labels:{color:'#94a3b8',padding:16}}}}
});`;
  return { body, script, chartTitle };
}

// ── 散点图 ────────────────────────────────────────────────────────────────

function buildScatter(data, opts) {
  const numCols = detectNumericCols(data);
  const xCol = opts.xColumn || numCols[0];
  const yCol = opts.yColumn || numCols[1];
  if (!xCol || !yCol) return { error: "散点图需要两个数值列，请指定 xColumn 和 yColumn" };

  const chartTitle = opts.title || `${xCol} vs ${yCol}`;

  if (opts.groupBy) {
    const groups = [...new Set(data.map((r) => String(r[opts.groupBy])))].slice(0, 10);
    const datasets = groups.map((g, i) => {
      const pts = data.filter((r) => String(r[opts.groupBy]) === g)
        .map((r) => ({ x: r[xCol], y: r[yCol] }))
        .filter((p) => typeof p.x === "number" && typeof p.y === "number")
        .slice(0, 200);
      return { label: g, data: pts, backgroundColor: COLORS[i % COLORS.length], pointRadius: 6, pointHoverRadius: 9 };
    });
    const body = `<div class="card"><h2>${chartTitle}（按 ${opts.groupBy} 着色）</h2><canvas id="c1"></canvas></div>`;
    const script = `new Chart(document.getElementById('c1'),{
  type:'scatter',
  data:{datasets:${JSON.stringify(datasets)}},
  options:{responsive:true,plugins:{legend:{labels:{color:'#94a3b8'}}},scales:{x:{title:{display:true,text:'${xCol}',color:'#94a3b8'},ticks:{color:'#94a3b8'},grid:{color:'#334155'}},y:{title:{display:true,text:'${yCol}',color:'#94a3b8'},ticks:{color:'#94a3b8'},grid:{color:'#334155'}}}}
});`;
    return { body, script, chartTitle };
  }

  const points = data.map((r) => ({ x: r[xCol], y: r[yCol] }))
    .filter((p) => typeof p.x === "number" && typeof p.y === "number")
    .slice(0, 500);

  const body = `<div class="card"><h2>${chartTitle}</h2><canvas id="c1"></canvas></div>`;
  const script = `new Chart(document.getElementById('c1'),{
  type:'scatter',
  data:{datasets:[{label:'${xCol} vs ${yCol}',data:${JSON.stringify(points)},backgroundColor:'#60a5fa',pointRadius:5,pointHoverRadius:8}]},
  options:{responsive:true,plugins:{legend:{display:false}},scales:{x:{title:{display:true,text:'${xCol}',color:'#94a3b8'},ticks:{color:'#94a3b8'},grid:{color:'#334155'}},y:{title:{display:true,text:'${yCol}',color:'#94a3b8'},ticks:{color:'#94a3b8'},grid:{color:'#334155'}}}}
});`;
  return { body, script, chartTitle };
}

// ── 数据表格 ──────────────────────────────────────────────────────────────

function buildTable(data, opts) {
  const allCols = Object.keys(data[0]);
  const cols = opts.columns
    ? opts.columns.filter((c) => allCols.includes(c))
    : allCols.slice(0, 10);
  const rows = data.slice(0, 100);

  const thHTML = cols.map((c) => `<th>${c}</th>`).join("");
  const trHTML = rows
    .map((r) => `<tr>${cols.map((c) => `<td>${r[c] !== undefined && r[c] !== null ? r[c] : ""}</td>`).join("")}</tr>`)
    .join("\n");

  const chartTitle = opts.title || "数据预览";
  const body = `<div class="card">
  <h2>${chartTitle}</h2>
  <p style="color:#94a3b8;margin-bottom:12px;font-size:.85rem">显示前 ${rows.length} 行 / 共 ${data.length} 行，${cols.length} 列</p>
  <div style="max-height:500px;overflow-y:auto"><table><thead><tr>${thHTML}</tr></thead><tbody>${trHTML}</tbody></table></div>
</div>`;

  return { body, script: "", chartTitle };
}

// ── 主导出函数 ────────────────────────────────────────────────────────────

/**
 * 根据配置生成图表 HTML 并写入文件
 * @param {Array<Object>} data - 数据数组
 * @param {Object} options - 图表配置
 * @param {string} options.chartType - 图表类型: bar/line/pie/scatter/table
 * @param {string} [options.xColumn] - X 轴列名
 * @param {string} [options.yColumn] - Y 轴列名
 * @param {string} [options.groupBy] - 分组列名
 * @param {string} [options.aggFunc] - 聚合函数
 * @param {string} [options.title] - 图表标题
 * @param {string[]} [options.columns] - 表格显示的列
 * @returns {string} 生成结果说明
 */
export function generateChart(data, options = {}) {
  if (!data || data.length === 0) return "❌ 数据为空，无法生成图表";

  const { chartType = "bar" } = options;
  const typeLabel = { bar: "柱状图", line: "折线图", pie: "饼图", scatter: "散点图", table: "数据表格" };

  let result;
  switch (chartType) {
    case "bar":     result = buildBar(data, { ...options }); break;
    case "line":    result = buildLine(data, { ...options }); break;
    case "pie":     result = buildPie(data, { ...options }); break;
    case "scatter": result = buildScatter(data, { ...options }); break;
    case "table":   result = buildTable(data, { ...options }); break;
    default:        result = buildBar(data, { ...options }); break;
  }

  if (result.error) return `❌ ${result.error}`;

  const pageTitle = result.chartTitle || options.title || "数据可视化";
  const html = htmlShell(pageTitle, result.body, result.script);

  const outputDir = getOutputDir();
  const fileName = `chart-${ts()}.html`;
  const outputPath = join(outputDir, fileName);
  writeFileSync(outputPath, html, "utf-8");

  return [
    `✅ ${typeLabel[chartType] || chartType}已生成！`,
    `📁 文件路径: ${outputPath}`,
    `📊 图表类型: ${typeLabel[chartType] || chartType}`,
    `📋 数据: ${data.length} 行`,
    ``,
    `请在浏览器中打开该文件查看交互式图表。`,
  ].join("\n");
}
