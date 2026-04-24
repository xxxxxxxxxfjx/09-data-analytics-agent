/**
 * Report Generator Tool
 *
 * Generates an interactive HTML report with Chart.js visualizations:
 * - Average return bar chart per stock
 * - Monthly price trend line chart
 * - Sector market cap pie chart
 * - Risk vs. Return scatter plot
 * - Summary statistics table
 */
import { writeFileSync, mkdirSync, existsSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import type { FinancialRow } from "./csv-loader.js";

// ── Helpers ────────────────────────────────────────────────────────────────

function mean(arr: number[]): number {
  if (arr.length === 0) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function stddev(arr: number[]): number {
  if (arr.length < 2) return 0;
  const m = mean(arr);
  return Math.sqrt(arr.reduce((s, v) => s + (v - m) ** 2, 0) / (arr.length - 1));
}

// ── Chart Data Preparation ─────────────────────────────────────────────────

interface ChartData {
  stockReturns: { labels: string[]; values: number[]; colors: string[] };
  monthlyPrices: { labels: string[]; datasets: { label: string; data: number[]; color: string }[] };
  sectorPie: { labels: string[]; values: number[]; colors: string[] };
  riskReturn: { points: { x: number; y: number; label: string; color: string }[] };
  summaryTable: { ticker: string; name: string; sector: string; avgReturn: string; volatility: string; sharpe: string; avgPrice: string; pe: string; risk: string }[];
}

const COLORS = [
  "#4dc9f6", "#f67019", "#f53794", "#537bc4", "#acc236",
  "#166a8f", "#00a950", "#58595b", "#8549ba", "#e6194b",
];

function prepareChartData(data: FinancialRow[]): ChartData {
  const tickers = [...new Set(data.map((r) => r.ticker))];

  // 1. Stock average returns
  const stockReturns = {
    labels: [] as string[],
    values: [] as number[],
    colors: [] as string[],
  };
  const stockStats: Map<string, { returns: number[]; closes: number[]; pe: number[]; name: string; sector: string; risk: string }> = new Map();

  for (const t of tickers) {
    const tickerData = data.filter((r) => r.ticker === t);
    stockStats.set(t, {
      returns: tickerData.map((r) => r.daily_return),
      closes: tickerData.map((r) => r.close),
      pe: tickerData.map((r) => r.pe_ratio),
      name: tickerData[0].name,
      sector: tickerData[0].sector,
      risk: tickerData[0].risk_level,
    });
    const avgRet = mean(tickerData.map((r) => r.daily_return));
    stockReturns.labels.push(t);
    stockReturns.values.push(parseFloat(avgRet.toFixed(4)));
    stockReturns.colors.push(COLORS[tickers.indexOf(t) % COLORS.length]);
  }

  // 2. Monthly price trends
  const months = [...new Set(data.map((r) => r.date.substring(0, 7)))].sort();
  const monthlyPrices = {
    labels: months,
    datasets: tickers.map((t, i) => {
      const monthlyAvg = months.map((m) => {
        const monthData = data.filter((r) => r.ticker === t && r.date.startsWith(m));
        return parseFloat(mean(monthData.map((r) => r.close)).toFixed(2));
      });
      return { label: t, data: monthlyAvg, color: COLORS[i % COLORS.length] };
    }),
  };

  // 3. Sector market cap pie
  const sectors = [...new Set(data.map((r) => r.sector))];
  const sectorPie = {
    labels: sectors,
    values: sectors.map((s) => {
      const sectorData = data.filter((r) => r.sector === s);
      return parseFloat(mean(sectorData.map((r) => r.market_cap_b)).toFixed(0));
    }),
    colors: sectors.map((_, i) => COLORS[i % COLORS.length]),
  };

  // 4. Risk vs Return scatter
  const riskReturn = {
    points: tickers.map((t, i) => {
      const stats = stockStats.get(t)!;
      return {
        x: parseFloat(stddev(stats.returns).toFixed(4)),
        y: parseFloat(mean(stats.returns).toFixed(4)),
        label: t,
        color: COLORS[i % COLORS.length],
      };
    }),
  };

  // 5. Summary table
  const dailyRiskFree = 5.0 / 252;
  const summaryTable = tickers.map((t) => {
    const stats = stockStats.get(t)!;
    const avgRet = mean(stats.returns);
    const vol = stddev(stats.returns);
    const sharpe = vol > 0 ? ((avgRet - dailyRiskFree) / vol) * Math.sqrt(252) : 0;
    return {
      ticker: t,
      name: stats.name,
      sector: stats.sector,
      avgReturn: avgRet.toFixed(4) + "%",
      volatility: vol.toFixed(4) + "%",
      sharpe: sharpe.toFixed(2),
      avgPrice: "$" + mean(stats.closes).toFixed(2),
      pe: mean(stats.pe).toFixed(1),
      risk: stats.risk,
    };
  });

  return { stockReturns, monthlyPrices, sectorPie, riskReturn, summaryTable };
}

// ── HTML Generation ────────────────────────────────────────────────────────

function generateHTML(chartData: ChartData): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Financial Portfolio Analytics Report</title>
  <script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.7/dist/chart.umd.min.js"><\/script>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #0f172a; color: #e2e8f0; padding: 24px; }
    h1 { text-align: center; font-size: 2rem; margin-bottom: 8px; background: linear-gradient(135deg, #60a5fa, #a78bfa); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }
    .subtitle { text-align: center; color: #94a3b8; margin-bottom: 32px; font-size: 0.95rem; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; max-width: 1400px; margin: 0 auto; }
    .card { background: #1e293b; border-radius: 16px; padding: 24px; box-shadow: 0 4px 24px rgba(0,0,0,0.3); }
    .card-full { grid-column: 1 / -1; }
    .card h2 { font-size: 1.1rem; margin-bottom: 16px; color: #93c5fd; }
    canvas { width: 100% !important; max-height: 400px; }
    table { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
    th { background: #334155; color: #93c5fd; padding: 10px 12px; text-align: left; position: sticky; top: 0; }
    td { padding: 8px 12px; border-bottom: 1px solid #334155; }
    tr:hover td { background: #334155; }
    .badge { padding: 2px 8px; border-radius: 8px; font-size: 0.75rem; font-weight: 600; }
    .badge-low { background: #166534; color: #86efac; }
    .badge-medium { background: #854d0e; color: #fde047; }
    .badge-high { background: #991b1b; color: #fca5a5; }
    .footer { text-align: center; color: #475569; margin-top: 32px; font-size: 0.8rem; }
    @media (max-width: 900px) { .grid { grid-template-columns: 1fr; } }
  </style>
</head>
<body>
  <h1>📊 Financial Portfolio Analytics Report</h1>
  <p class="subtitle">Generated by LangChain.js Data Analytics Agent &bull; ${new Date().toLocaleDateString()}</p>

  <div class="grid">
    <!-- Bar Chart: Average Returns -->
    <div class="card">
      <h2>📊 Average Daily Return by Stock</h2>
      <canvas id="returnsChart"></canvas>
    </div>

    <!-- Pie Chart: Sector Market Cap -->
    <div class="card">
      <h2>🥧 Sector Market Cap Distribution</h2>
      <canvas id="sectorChart"></canvas>
    </div>

    <!-- Line Chart: Monthly Prices -->
    <div class="card card-full">
      <h2>📈 Monthly Average Close Price Trends</h2>
      <canvas id="priceChart"></canvas>
    </div>

    <!-- Scatter: Risk vs Return -->
    <div class="card">
      <h2>📉 Risk vs. Return (Volatility vs. Avg Return)</h2>
      <canvas id="riskChart"></canvas>
    </div>

    <!-- Summary Table -->
    <div class="card">
      <h2>📋 Summary Statistics</h2>
      <div style="max-height:400px;overflow-y:auto;">
        <table>
          <thead>
            <tr><th>Ticker</th><th>Sector</th><th>Avg Ret</th><th>Vol</th><th>Sharpe</th><th>Avg Price</th><th>PE</th><th>Risk</th></tr>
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

  <p class="footer">Powered by LangChain.js &bull; Chart.js &bull; Data Analytics Agent</p>

  <script>
    // 1. Returns Bar Chart
    new Chart(document.getElementById('returnsChart'), {
      type: 'bar',
      data: {
        labels: ${JSON.stringify(chartData.stockReturns.labels)},
        datasets: [{
          label: 'Avg Daily Return (%)',
          data: ${JSON.stringify(chartData.stockReturns.values)},
          backgroundColor: ${JSON.stringify(chartData.stockReturns.colors)},
          borderRadius: 6,
        }]
      },
      options: {
        responsive: true,
        plugins: { legend: { display: false } },
        scales: { y: { ticks: { color: '#94a3b8' }, grid: { color: '#1e293b' } }, x: { ticks: { color: '#94a3b8' }, grid: { display: false } } }
      }
    });

    // 2. Sector Pie Chart
    new Chart(document.getElementById('sectorChart'), {
      type: 'doughnut',
      data: {
        labels: ${JSON.stringify(chartData.sectorPie.labels)},
        datasets: [{
          data: ${JSON.stringify(chartData.sectorPie.values)},
          backgroundColor: ${JSON.stringify(chartData.sectorPie.colors)},
          borderWidth: 0,
        }]
      },
      options: {
        responsive: true,
        plugins: { legend: { position: 'bottom', labels: { color: '#94a3b8', padding: 16 } } }
      }
    });

    // 3. Monthly Price Line Chart
    new Chart(document.getElementById('priceChart'), {
      type: 'line',
      data: {
        labels: ${JSON.stringify(chartData.monthlyPrices.labels)},
        datasets: ${JSON.stringify(
          chartData.monthlyPrices.datasets.map((ds) => ({
            label: ds.label,
            data: ds.data,
            borderColor: ds.color,
            backgroundColor: ds.color + "20",
            tension: 0.3,
            pointRadius: 3,
            borderWidth: 2,
          })),
        )}
      },
      options: {
        responsive: true,
        interaction: { mode: 'index', intersect: false },
        plugins: { legend: { labels: { color: '#94a3b8' } } },
        scales: {
          y: { ticks: { color: '#94a3b8', callback: v => '$' + v }, grid: { color: '#334155' } },
          x: { ticks: { color: '#94a3b8' }, grid: { display: false } }
        }
      }
    });

    // 4. Risk vs Return Scatter
    new Chart(document.getElementById('riskChart'), {
      type: 'scatter',
      data: {
        datasets: ${JSON.stringify(
          chartData.riskReturn.points.map((p) => ({
            label: p.label,
            data: [{ x: p.x, y: p.y }],
            backgroundColor: p.color,
            pointRadius: 8,
            pointHoverRadius: 12,
          })),
        )}
      },
      options: {
        responsive: true,
        plugins: { legend: { labels: { color: '#94a3b8' } } },
        scales: {
          x: { title: { display: true, text: 'Volatility (%)', color: '#94a3b8' }, ticks: { color: '#94a3b8' }, grid: { color: '#334155' } },
          y: { title: { display: true, text: 'Avg Return (%)', color: '#94a3b8' }, ticks: { color: '#94a3b8' }, grid: { color: '#334155' } }
        }
      }
    });
  <\/script>
</body>
</html>`;
}

// ── Public API ─────────────────────────────────────────────────────────────

export function generateReport(data: FinancialRow[]): string {
  const chartData = prepareChartData(data);
  const html = generateHTML(chartData);

  const __dirname = dirname(fileURLToPath(import.meta.url));
  const outputDir = join(__dirname, "..", "output");
  if (!existsSync(outputDir)) {
    mkdirSync(outputDir, { recursive: true });
  }

  const outputPath = join(outputDir, "report.html");
  writeFileSync(outputPath, html, "utf-8");

  return `✅ Interactive HTML report generated!\n📁 File: ${outputPath}\n\nThe report contains:\n  📊 Average daily return bar chart\n  🥧 Sector market cap doughnut chart\n  📈 Monthly price trend lines (all 10 stocks)\n  📉 Risk vs. Return scatter plot\n  📋 Summary statistics table\n\nOpen the file in a browser to view interactive charts.`;
}
