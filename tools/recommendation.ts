/**
 * Recommendation Tool
 *
 * Provides AI-powered investment recommendations based on statistical analysis:
 * - Top performing stocks (risk-adjusted ranking)
 * - Sector allocation advice
 * - Risk alerts for high-volatility holdings
 * - Portfolio optimization suggestions based on Sharpe ratio
 */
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

// ── Recommendation Engine ──────────────────────────────────────────────────

interface StockScore {
  ticker: string;
  name: string;
  sector: string;
  avgReturn: number;
  volatility: number;
  sharpe: number;
  maxDrawdown: number;
  dividend: number;
  pe: number;
  risk: string;
  compositeScore: number;
}

function computeScores(data: FinancialRow[]): StockScore[] {
  const tickers = [...new Set(data.map((r) => r.ticker))];
  const dailyRiskFree = 5.0 / 252;

  const scores: StockScore[] = [];

  for (const t of tickers) {
    const rows = data.filter((r) => r.ticker === t);
    const returns = rows.map((r) => r.daily_return);
    const avgRet = mean(returns);
    const vol = stddev(returns);
    const sharpe = vol > 0 ? ((avgRet - dailyRiskFree) / vol) * Math.sqrt(252) : 0;

    // Max drawdown
    let peak = 100;
    let current = 100;
    let maxDD = 0;
    for (const r of returns) {
      current *= 1 + r / 100;
      if (current > peak) peak = current;
      const dd = (peak - current) / peak;
      if (dd > maxDD) maxDD = dd;
    }

    // Composite score: weighted combination
    // Sharpe (40%) + Return (25%) + Low Drawdown (20%) + Dividend (15%)
    const normalizedReturn = avgRet * 100; // scale up for scoring
    const drawdownPenalty = (1 - maxDD) * 10;
    const divBonus = rows[0].dividend_yield * 2;
    const composite = sharpe * 0.4 + normalizedReturn * 0.25 + drawdownPenalty * 0.2 + divBonus * 0.15;

    scores.push({
      ticker: t,
      name: rows[0].name,
      sector: rows[0].sector,
      avgReturn: avgRet,
      volatility: vol,
      sharpe,
      maxDrawdown: maxDD * 100,
      dividend: rows[0].dividend_yield,
      pe: mean(rows.map((r) => r.pe_ratio)),
      risk: rows[0].risk_level,
      compositeScore: composite,
    });
  }

  return scores.sort((a, b) => b.compositeScore - a.compositeScore);
}

export function generateRecommendations(data: FinancialRow[]): string {
  const scores = computeScores(data);
  const top3 = scores.slice(0, 3);
  const bottom2 = scores.slice(-2).reverse();

  // Sector analysis
  const sectors = [...new Set(scores.map((s) => s.sector))];
  const sectorPerf = sectors.map((sec) => {
    const sectorStocks = scores.filter((s) => s.sector === sec);
    return {
      sector: sec,
      avgSharpe: mean(sectorStocks.map((s) => s.sharpe)),
      avgReturn: mean(sectorStocks.map((s) => s.avgReturn)),
      avgVol: mean(sectorStocks.map((s) => s.volatility)),
      count: sectorStocks.length,
    };
  }).sort((a, b) => b.avgSharpe - a.avgSharpe);

  const lines = [
    `💡 Investment Recommendations`,
    `═══════════════════════════════════════════════════════════`,
    ``,
    `━━━ 🏆 Top 3 Recommended Stocks (Risk-Adjusted) ━━━`,
    ``,
  ];

  for (let i = 0; i < top3.length; i++) {
    const s = top3[i];
    const medal = ["🥇", "🥈", "🥉"][i];
    lines.push(
      `${medal} #${i + 1}: ${s.ticker} (${s.name})`,
      `   Sector: ${s.sector} | Risk: ${s.risk}`,
      `   Sharpe: ${s.sharpe.toFixed(2)} | Avg Return: ${s.avgReturn.toFixed(4)}% | Volatility: ${s.volatility.toFixed(4)}%`,
      `   P/E: ${s.pe.toFixed(1)} | Dividend: ${s.dividend.toFixed(2)}% | Max Drawdown: ${s.maxDrawdown.toFixed(2)}%`,
      `   Composite Score: ${s.compositeScore.toFixed(3)}`,
      ``,
    );
  }

  lines.push(
    `━━━ ⚠️ Underperformers (Consider Reducing Exposure) ━━━`,
    ``,
  );
  for (const s of bottom2) {
    lines.push(
      `  ⬇️ ${s.ticker} (${s.name})`,
      `   Sharpe: ${s.sharpe.toFixed(2)} | Avg Return: ${s.avgReturn.toFixed(4)}% | Drawdown: ${s.maxDrawdown.toFixed(2)}%`,
      ``,
    );
  }

  lines.push(
    `━━━ 🏭 Sector Allocation Advice ━━━`,
    ``,
  );
  for (const sp of sectorPerf) {
    const signal =
      sp.avgSharpe > 0.3 ? "🟢 Overweight" : sp.avgSharpe > -0.3 ? "🟡 Neutral" : "🔴 Underweight";
    lines.push(
      `  ${signal} ${sp.sector}`,
      `    Avg Sharpe: ${sp.avgSharpe.toFixed(2)} | Avg Return: ${sp.avgReturn.toFixed(4)}% | Stocks: ${sp.count}`,
    );
  }

  lines.push(
    ``,
    `━━━ 📊 Portfolio Optimization Suggestions ━━━`,
    ``,
  );

  // Dividend income picks
  const divPicks = scores.filter((s) => s.dividend > 0).sort((a, b) => b.dividend - a.dividend);
  if (divPicks.length > 0) {
    lines.push(`  💰 Income Focus (Top Dividend Payers):`);
    for (const d of divPicks.slice(0, 3)) {
      lines.push(`    • ${d.ticker}: ${d.dividend.toFixed(2)}% yield, Sharpe ${d.sharpe.toFixed(2)}`);
    }
    lines.push(``);
  }

  // Low volatility picks
  const lowVol = scores.filter((s) => s.risk === "Low").sort((a, b) => a.volatility - b.volatility);
  if (lowVol.length > 0) {
    lines.push(`  🛡️ Defensive Picks (Low Volatility):`);
    for (const lv of lowVol.slice(0, 3)) {
      lines.push(`    • ${lv.ticker}: Vol ${lv.volatility.toFixed(4)}%, Sharpe ${lv.sharpe.toFixed(2)}`);
    }
    lines.push(``);
  }

  // Growth picks
  const growth = scores.filter((s) => s.risk === "High" && s.sharpe > 0);
  if (growth.length > 0) {
    lines.push(`  🚀 Growth Picks (High Risk, Positive Sharpe):`);
    for (const g of growth) {
      lines.push(`    • ${g.ticker}: Return ${g.avgReturn.toFixed(4)}%, Sharpe ${g.sharpe.toFixed(2)}`);
    }
    lines.push(``);
  }

  lines.push(
    `━━━ ⚡ Key Takeaways ━━━`,
    ``,
    `  1. Best risk-adjusted return: ${top3[0].ticker} (Sharpe: ${top3[0].sharpe.toFixed(2)})`,
    `  2. Top sector: ${sectorPerf[0].sector} (Avg Sharpe: ${sectorPerf[0].avgSharpe.toFixed(2)})`,
    `  3. Highest volatility: ${scores.sort((a, b) => b.volatility - a.volatility)[0].ticker} — monitor closely`,
    ``,
    `⚠️ Disclaimer: This is a data-driven analysis for educational purposes only.`,
    `   Not financial advice. Always consult a qualified financial advisor.`,
  );

  return lines.join("\n");
}
