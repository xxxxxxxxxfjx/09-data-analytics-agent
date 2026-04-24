/**
 * HTML 报表生成工具
 *
 * 功能：基于金融数据生成一个交互式 HTML 可视化报表
 * 使用 Chart.js CDN（无需安装），包含以下图表：
 *   1. 📊 平均收益率柱状图 — 对比各股票的日均收益率
 *   2. 🥧 行业市值饼图 — 各行业的市值占比
 *   3. 📈 月度价格趋势折线图 — 10 只股票 12 个月的价格走势
 *   4. 📉 风险 vs 收益散点图 — 波动率与收益率的关系
 *   5. 📋 汇总统计表格 — 关键指标一览表
 */

// 引入文件系统模块，用于写入 HTML 文件
import { writeFileSync, mkdirSync, existsSync } from "fs";
// 引入路径工具
import { join, dirname } from "path";
// 引入 URL 工具（ES Module 获取 __dirname 的标准方式）
import { fileURLToPath } from "url";

// ── 数学工具函数 ──────────────────────────────────────────────────────────

/**
 * 计算平均值
 * @param {number[]} arr - 数值数组
 * @returns {number} 平均值
 */
function mean(arr) {
  if (arr.length === 0) return 0; // 空数组安全处理
  return arr.reduce((a, b) => a + b, 0) / arr.length; // 累加求和再除以个数
}

/**
 * 计算标准差（衡量数据离散程度/波动性）
 * @param {number[]} arr - 数值数组
 * @returns {number} 标准差
 */
function stddev(arr) {
  if (arr.length < 2) return 0; // 少于 2 个点无法计算
  const m = mean(arr); // 先求均值
  // 样本方差 = Σ(xi - μ)² / (n-1)
  return Math.sqrt(arr.reduce((s, v) => s + (v - m) ** 2, 0) / (arr.length - 1));
}

// ── 10 种图表配色方案 ─────────────────────────────────────────────────────
// 每只股票/每个行业分配一个独特的颜色
const COLORS = [
  "#4dc9f6", // 天蓝色
  "#f67019", // 橙色
  "#f53794", // 粉红色
  "#537bc4", // 靛蓝色
  "#acc236", // 黄绿色
  "#166a8f", // 深青色
  "#00a950", // 翠绿色
  "#58595b", // 灰色
  "#8549ba", // 紫色
  "#e6194b", // 红色
];

// ── 图表数据准备 ──────────────────────────────────────────────────────────

/**
 * 从原始金融数据中提取并计算所有图表需要的数据
 * @param {Array<Object>} data - 金融数据数组
 * @returns {Object} - 包含 5 种图表数据的对象
 */
function prepareChartData(data) {
  // 获取所有不重复的股票代码
  const tickers = [...new Set(data.map((r) => r.ticker))];

  // ────────── 1. 各股票平均收益率柱状图数据 ──────────
  const stockReturns = {
    labels: [],  // X 轴标签（股票代码）
    values: [],  // Y 轴数值（平均日收益率）
    colors: [],  // 每根柱子的颜色
  };

  // 同时为后续图表构建一个 Map：ticker → 统计信息
  const stockStats = new Map();

  for (const t of tickers) {
    // 筛选出该股票的所有行
    const tickerData = data.filter((r) => r.ticker === t);
    // 将该股票的统计信息存入 Map
    stockStats.set(t, {
      returns: tickerData.map((r) => r.daily_return), // 日收益率数组
      closes: tickerData.map((r) => r.close),          // 收盘价数组
      pe: tickerData.map((r) => r.pe_ratio),           // 市盈率数组
      name: tickerData[0].name,                        // 公司名称
      sector: tickerData[0].sector,                    // 行业板块
      risk: tickerData[0].risk_level,                  // 风险等级
    });
    // 计算该股票的平均日收益率
    const avgRet = mean(tickerData.map((r) => r.daily_return));
    stockReturns.labels.push(t);                                           // 添加标签
    stockReturns.values.push(parseFloat(avgRet.toFixed(4)));               // 添加数值（保留4位小数）
    stockReturns.colors.push(COLORS[tickers.indexOf(t) % COLORS.length]); // 循环分配颜色
  }

  // ────────── 2. 月度价格趋势折线图数据 ──────────
  // 提取所有不重复的月份标签（如 "2024-01", "2024-02"）
  const months = [...new Set(data.map((r) => r.date.substring(0, 7)))].sort();
  const monthlyPrices = {
    labels: months, // X 轴标签（月份）
    // 每只股票是一条线，包含 12 个月的平均收盘价
    datasets: tickers.map((t, i) => {
      const monthlyAvg = months.map((m) => {
        // 筛选该股票在该月的所有数据
        const monthData = data.filter((r) => r.ticker === t && r.date.startsWith(m));
        // 计算该月的平均收盘价
        return parseFloat(mean(monthData.map((r) => r.close)).toFixed(2));
      });
      return {
        label: t,                                  // 线条标签（股票代码）
        data: monthlyAvg,                          // 12 个月的平均价格
        color: COLORS[i % COLORS.length],          // 线条颜色
      };
    }),
  };

  // ────────── 3. 行业市值饼图数据 ──────────
  const sectors = [...new Set(data.map((r) => r.sector))]; // 所有行业
  const sectorPie = {
    labels: sectors, // 饼图的标签
    // 每个行业的平均市值
    values: sectors.map((s) => {
      const sectorData = data.filter((r) => r.sector === s);
      return parseFloat(mean(sectorData.map((r) => r.market_cap_b)).toFixed(0));
    }),
    colors: sectors.map((_, i) => COLORS[i % COLORS.length]), // 配色
  };

  // ────────── 4. 风险 vs 收益散点图数据 ──────────
  const riskReturn = {
    // 每只股票是一个点：X=波动率，Y=平均收益率
    points: tickers.map((t, i) => {
      const stats = stockStats.get(t);
      return {
        x: parseFloat(stddev(stats.returns).toFixed(4)), // X 轴：波动率
        y: parseFloat(mean(stats.returns).toFixed(4)),    // Y 轴：平均收益率
        label: t,                                          // 点的标签
        color: COLORS[i % COLORS.length],                  // 点的颜色
      };
    }),
  };

  // ────────── 5. 汇总统计表格数据 ──────────
  const dailyRiskFree = 5.0 / 252; // 日无风险利率（年化 5%）
  const summaryTable = tickers.map((t) => {
    const stats = stockStats.get(t);
    const avgRet = mean(stats.returns);    // 平均日收益率
    const vol = stddev(stats.returns);     // 波动率
    // 夏普比率：超额收益 / 波动率 × 年化系数
    const sharpe = vol > 0 ? ((avgRet - dailyRiskFree) / vol) * Math.sqrt(252) : 0;
    return {
      ticker: t,                                    // 股票代码
      name: stats.name,                             // 公司名
      sector: stats.sector,                         // 行业
      avgReturn: avgRet.toFixed(4) + "%",           // 平均收益（格式化）
      volatility: vol.toFixed(4) + "%",             // 波动率（格式化）
      sharpe: sharpe.toFixed(2),                    // 夏普比率
      avgPrice: "$" + mean(stats.closes).toFixed(2), // 平均价格
      pe: mean(stats.pe).toFixed(1),                // 平均市盈率
      risk: stats.risk,                             // 风险等级
    };
  });

  // 返回所有图表数据
  return { stockReturns, monthlyPrices, sectorPie, riskReturn, summaryTable };
}

// ── HTML 模板生成 ─────────────────────────────────────────────────────────

/**
 * 根据图表数据生成完整的 HTML 页面
 * 使用 Chart.js CDN，无需任何构建工具
 * @param {Object} chartData - prepareChartData() 的返回值
 * @returns {string} - 完整的 HTML 字符串
 */
function generateHTML(chartData) {
  // 使用模板字符串生成完整 HTML
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>金融投资组合分析报表</title>
  <!-- 引入 Chart.js CDN（无需 npm 安装） -->
  <script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.7/dist/chart.umd.min.js"><\/script>
  <style>
    /* 全局重置 */
    * { margin: 0; padding: 0; box-sizing: border-box; }
    /* 深色主题背景 */
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #0f172a; color: #e2e8f0; padding: 24px; }
    /* 渐变标题 */
    h1 { text-align: center; font-size: 2rem; margin-bottom: 8px; background: linear-gradient(135deg, #60a5fa, #a78bfa); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }
    /* 副标题 */
    .subtitle { text-align: center; color: #94a3b8; margin-bottom: 32px; font-size: 0.95rem; }
    /* 两列网格布局 */
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; max-width: 1400px; margin: 0 auto; }
    /* 卡片样式 */
    .card { background: #1e293b; border-radius: 16px; padding: 24px; box-shadow: 0 4px 24px rgba(0,0,0,0.3); }
    /* 跨两列的卡片 */
    .card-full { grid-column: 1 / -1; }
    /* 卡片标题 */
    .card h2 { font-size: 1.1rem; margin-bottom: 16px; color: #93c5fd; }
    /* 图表画布自适应 */
    canvas { width: 100% !important; max-height: 400px; }
    /* 表格样式 */
    table { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
    th { background: #334155; color: #93c5fd; padding: 10px 12px; text-align: left; position: sticky; top: 0; }
    td { padding: 8px 12px; border-bottom: 1px solid #334155; }
    tr:hover td { background: #334155; }
    /* 风险等级徽章 */
    .badge { padding: 2px 8px; border-radius: 8px; font-size: 0.75rem; font-weight: 600; }
    .badge-low { background: #166534; color: #86efac; }
    .badge-medium { background: #854d0e; color: #fde047; }
    .badge-high { background: #991b1b; color: #fca5a5; }
    /* 页脚 */
    .footer { text-align: center; color: #475569; margin-top: 32px; font-size: 0.8rem; }
    /* 响应式：小屏改为单列 */
    @media (max-width: 900px) { .grid { grid-template-columns: 1fr; } }
  </style>
</head>
<body>
  <!-- 页面标题 -->
  <h1>📊 金融投资组合分析报表</h1>
  <p class="subtitle">由 LangChain.js 数据分析 Agent 自动生成 &bull; ${new Date().toLocaleDateString("zh-CN")}</p>

  <div class="grid">
    <!-- 图表1：平均收益率柱状图 -->
    <div class="card">
      <h2>📊 各股票平均日收益率</h2>
      <canvas id="returnsChart"></canvas>
    </div>

    <!-- 图表2：行业市值饼图 -->
    <div class="card">
      <h2>🥧 行业市值分布</h2>
      <canvas id="sectorChart"></canvas>
    </div>

    <!-- 图表3：月度价格折线图（跨两列） -->
    <div class="card card-full">
      <h2>📈 月度平均收盘价趋势</h2>
      <canvas id="priceChart"></canvas>
    </div>

    <!-- 图表4：风险 vs 收益散点图 -->
    <div class="card">
      <h2>📉 风险 vs 收益 (波动率 vs 平均收益)</h2>
      <canvas id="riskChart"></canvas>
    </div>

    <!-- 图表5：汇总统计表格 -->
    <div class="card">
      <h2>📋 关键指标汇总表</h2>
      <div style="max-height:400px;overflow-y:auto;">
        <table>
          <thead>
            <tr><th>代码</th><th>行业</th><th>平均收益</th><th>波动率</th><th>夏普比</th><th>均价</th><th>PE</th><th>风险</th></tr>
          </thead>
          <tbody>
            ${chartData.summaryTable
              .map(
                (r) => `<tr>
              <td><strong>${r.ticker}</strong></td>
              <td>${r.sector}</td>
              <td>${r.avgReturn}</td>
              <td>${r.volatility}</td>
              <td>${r.sharpe}</td>
              <td>${r.avgPrice}</td>
              <td>${r.pe}</td>
              <td><span class="badge badge-${r.risk.toLowerCase()}">${r.risk}</span></td>
            </tr>`,
              )
              .join("\n            ")}
          </tbody>
        </table>
      </div>
    </div>
  </div>

  <p class="footer">Powered by LangChain.js &bull; Chart.js &bull; 数据分析 Agent</p>

  <script>
    // ═════════════ Chart.js 图表初始化 ═════════════

    // 图表1：柱状图 — 各股票平均日收益率
    new Chart(document.getElementById('returnsChart'), {
      type: 'bar', // 柱状图类型
      data: {
        labels: ${JSON.stringify(chartData.stockReturns.labels)},  // X 轴标签
        datasets: [{
          label: '平均日收益率 (%)',                                  // 图例文字
          data: ${JSON.stringify(chartData.stockReturns.values)},  // 数据值
          backgroundColor: ${JSON.stringify(chartData.stockReturns.colors)}, // 柱子颜色
          borderRadius: 6, // 圆角柱子
        }]
      },
      options: {
        responsive: true, // 自适应容器大小
        plugins: { legend: { display: false } }, // 隐藏图例（只有一个数据集）
        scales: {
          y: { ticks: { color: '#94a3b8' }, grid: { color: '#1e293b' } },
          x: { ticks: { color: '#94a3b8' }, grid: { display: false } }
        }
      }
    });

    // 图表2：环形饼图 — 行业市值分布
    new Chart(document.getElementById('sectorChart'), {
      type: 'doughnut', // 环形饼图
      data: {
        labels: ${JSON.stringify(chartData.sectorPie.labels)},
        datasets: [{
          data: ${JSON.stringify(chartData.sectorPie.values)},
          backgroundColor: ${JSON.stringify(chartData.sectorPie.colors)},
          borderWidth: 0, // 无边框
        }]
      },
      options: {
        responsive: true,
        plugins: { legend: { position: 'bottom', labels: { color: '#94a3b8', padding: 16 } } }
      }
    });

    // 图表3：折线图 — 月度价格趋势（每只股票一条线）
    new Chart(document.getElementById('priceChart'), {
      type: 'line', // 折线图
      data: {
        labels: ${JSON.stringify(chartData.monthlyPrices.labels)},
        datasets: ${JSON.stringify(
          chartData.monthlyPrices.datasets.map((ds) => ({
            label: ds.label,                    // 线条标签
            data: ds.data,                      // 12 个月的数据点
            borderColor: ds.color,              // 线条颜色
            backgroundColor: ds.color + "20",   // 填充色（带透明度）
            tension: 0.3,                       // 曲线平滑度
            pointRadius: 3,                     // 数据点大小
            borderWidth: 2,                     // 线条粗细
          })),
        )}
      },
      options: {
        responsive: true,
        interaction: { mode: 'index', intersect: false }, // 悬停时显示同一 X 轴所有点
        plugins: { legend: { labels: { color: '#94a3b8' } } },
        scales: {
          y: { ticks: { color: '#94a3b8', callback: v => '$' + v }, grid: { color: '#334155' } },
          x: { ticks: { color: '#94a3b8' }, grid: { display: false } }
        }
      }
    });

    // 图表4：散点图 — 风险（波动率）vs 收益
    new Chart(document.getElementById('riskChart'), {
      type: 'scatter', // 散点图
      data: {
        datasets: ${JSON.stringify(
          chartData.riskReturn.points.map((p) => ({
            label: p.label,                  // 点的标签（股票代码）
            data: [{ x: p.x, y: p.y }],     // 坐标 {x: 波动率, y: 收益率}
            backgroundColor: p.color,        // 点的颜色
            pointRadius: 8,                  // 点的大小
            pointHoverRadius: 12,            // 悬停时放大
          })),
        )}
      },
      options: {
        responsive: true,
        plugins: { legend: { labels: { color: '#94a3b8' } } },
        scales: {
          x: { title: { display: true, text: '波动率 (%)', color: '#94a3b8' }, ticks: { color: '#94a3b8' }, grid: { color: '#334155' } },
          y: { title: { display: true, text: '平均收益率 (%)', color: '#94a3b8' }, ticks: { color: '#94a3b8' }, grid: { color: '#334155' } }
        }
      }
    });
  <\/script>
</body>
</html>`;
}

// ── 对外导出的主函数 ──────────────────────────────────────────────────────

/**
 * 生成完整的 HTML 可视化报表并写入文件
 * @param {Array<Object>} data - 金融数据数组
 * @returns {string} - 报表生成结果的文字说明
 */
export function generateReport(data) {
  // 第一步：从原始数据中计算所有图表需要的数据
  const chartData = prepareChartData(data);
  // 第二步：将图表数据嵌入 HTML 模板
  const html = generateHTML(chartData);

  // 确定输出目录路径
  const __dirname = dirname(fileURLToPath(import.meta.url));
  const outputDir = join(__dirname, "..", "..", "output");
  // 如果输出目录不存在，递归创建
  if (!existsSync(outputDir)) {
    mkdirSync(outputDir, { recursive: true });
  }

  // 写入 HTML 文件
  const outputPath = join(outputDir, "report.html");
  writeFileSync(outputPath, html, "utf-8");

  // 返回操作结果的文字描述（Agent 会将此内容展示给用户）
  return [
    `✅ 交互式 HTML 报表已生成！`,
    `📁 文件路径: ${outputPath}`,
    ``,
    `报表包含以下可视化图表:`,
    `  📊 各股票平均日收益率柱状图`,
    `  🥧 行业市值分布环形饼图`,
    `  📈 月度价格趋势折线图（10 只股票）`,
    `  📉 风险 vs 收益散点图`,
    `  📋 关键指标汇总表格`,
    ``,
    `请在浏览器中打开该文件查看交互式图表。`,
  ].join("\n");
}
