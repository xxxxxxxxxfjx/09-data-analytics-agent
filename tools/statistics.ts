/**
 * Statistics Tool
 *
 * Provides financial statistical analysis capabilities:
 * - Overview statistics (mean return, volatility, price ranges)
 * - Sector analysis (aggregate comparison across industries)
 * - Individual stock analysis (detailed per-ticker stats)
 * - Risk assessment (volatility ranking, Sharpe ratio, risk distribution)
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
  const variance = arr.reduce((sum, v) => sum + (v - m) ** 2, 0) / (arr.length - 1);
  return Math.sqrt(variance);
}

function median(arr: number[]): number {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

function asciiBar(value: number, maxValue: number, width: number = 30): string {
  const normalized = Math.abs(value) / Math.max(Math.abs(maxValue), 0.001);
  const barLen = Math.round(normalized * width);
  return value >= 0
    ? "█".repeat(Math.min(barLen, width))
    : "░".repeat(Math.min(barLen, width));
}

// ── Overview Statistics ────────────────────────────────────────────────────

export function overviewStatistics(data: FinancialRow[]): string {
  const returns = data.map((r) => r.daily_return);
  const closes = data.map((r) => r.close);
  const volumes = data.map((r) => r.volume);

  const avgReturn = mean(returns);
  const returnVol = stddev(returns);
  const medianReturn = median(returns);
  const maxReturn = Math.max(...returns);
  const minReturn = Math.min(...returns);
  const avgVolume = mean(volumes);
  const totalVolume = volumes.reduce((a, b) => a + b, 0);

  const lines = [
    `📈 Overview Statistics`,
    `═══════════════════════════════════════════════`,
    ``,
    `Return Metrics:`,
    `  Average Daily Return  : ${avgReturn.toFixed(4)}%`,
    `  Median Daily Return   : ${medianReturn.toFixed(4)}%`,
    `  Return Volatility (σ) : ${returnVol.toFixed(4)}%`,
    `  Max Single-Day Return : ${maxReturn.toFixed(4)}%`,
    `  Min Single-Day Return : ${minReturn.toFixed(4)}%`,
    ``,
    `Price Metrics:`,
    `  Highest Close Price   : $${Math.max(...closes).toFixed(2)}`,
    `  Lowest Close Price    : $${Math.min(...closes).toFixed(2)}`,
    `  Average Close Price   : $${mean(closes).toFixed(2)}`,
    ``,
    `Volume Metrics:`,
    `  Average Daily Volume  : ${(avgVolume / 1e6).toFixed(1)}M`,
    `  Total Volume          : ${(totalVolume / 1e9).toFixed(1)}B`,
    ``,
    `Dataset: ${data.length} records`,
  ];

  return lines.join("\n");
}

// ── Sector Analysis ────────────────────────────────────────────────────────

export function sectorAnalysis(data: FinancialRow[]): string {
  const sectors = [...new Set(data.map((r) => r.sector))];
  const sectorStats: {
    sector: string;
    avgReturn: number;
    volatility: number;
    avgPE: number;
    avgMarketCap: number;
    tickerCount: number;
  }[] = [];

  for (const sector of sectors) {
    const sectorData = data.filter((r) => r.sector === sector);
    const returns = sectorData.map((r) => r.daily_return);
    const tickers = [...new Set(sectorData.map((r) => r.ticker))];

    sectorStats.push({
      sector,
      avgReturn: mean(returns),
      volatility: stddev(returns),
      avgPE: mean(sectorData.map((r) => r.pe_ratio)),
      avgMarketCap: mean(sectorData.map((r) => r.market_cap_b)),
      tickerCount: tickers.length,
    });
  }

  // Sort by average return descending
  sectorStats.sort((a, b) => b.avgReturn - a.avgReturn);
  const maxAbsReturn = Math.max(...sectorStats.map((s) => Math.abs(s.avgReturn)));

  const lines = [
    `🏭 Sector Analysis`,
    `═══════════════════════════════════════════════`,
    ``,
    `${"Sector".padEnd(20)} ${"Avg Ret%".padStart(9)} ${"Vol%".padStart(8)} ${"Avg PE".padStart(8)} ${"Mkt Cap(B)".padStart(11)} Stocks`,
    `${"─".repeat(20)} ${"─".repeat(9)} ${"─".repeat(8)} ${"─".repeat(8)} ${"─".repeat(11)} ${"─".repeat(6)}`,
  ];

  for (const s of sectorStats) {
    lines.push(
      `${s.sector.padEnd(20)} ${s.avgReturn.toFixed(4).padStart(9)} ${s.volatility.toFixed(4).padStart(8)} ${s.avgPE.toFixed(1).padStart(8)} ${("$" + s.avgMarketCap.toFixed(0)).padStart(11)} ${String(s.tickerCount).padStart(6)}`,
    );
  }

  lines.push(``);
  lines.push(`Return Chart:`);
  for (const s of sectorStats) {
    const sign = s.avgReturn >= 0 ? "+" : "-";
    lines.push(
      `  ${s.sector.padEnd(18)} ${sign}${asciiBar(s.avgReturn, maxAbsReturn, 25)} ${s.avgReturn.toFixed(4)}%`,
    );
  }

  return lines.join("\n");
}

// ── Individual Stock Analysis ──────────────────────────────────────────────

export function stockAnalysis(data: FinancialRow[], ticker?: string): string {
  const tickers = ticker
    ? [ticker.toUpperCase()]
    : [...new Set(data.map((r) => r.ticker))];

  const allStats: {
    ticker: string;
    name: string;
    sector: string;
    avgReturn: number;
    volatility: number;
    sharpe: number;
    avgClose: number;
    maxClose: number;
    minClose: number;
    avgPE: number;
    dividend: number;
    risk: string;
  }[] = [];

  for (const t of tickers) {
    const tickerData = data.filter((r) => r.ticker === t);
    if (tickerData.length === 0) continue;

    const returns = tickerData.map((r) => r.daily_return);
    const closes = tickerData.map((r) => r.close);
    const avgRet = mean(returns);
    const vol = stddev(returns);
    // Annualized Sharpe (assuming risk-free rate ~5% / 252 trading days)
    const dailyRiskFree = 5.0 / 252;
    const sharpe = vol > 0 ? ((avgRet - dailyRiskFree) / vol) * Math.sqrt(252) : 0;

    allStats.push({
      ticker: t,
      name: tickerData[0].name,
      sector: tickerData[0].sector,
      avgReturn: avgRet,
      volatility: vol,
      sharpe,
      avgClose: mean(closes),
      maxClose: Math.max(...closes),
      minClose: Math.min(...closes),
      avgPE: mean(tickerData.map((r) => r.pe_ratio)),
      dividend: tickerData[0].dividend_yield,
      risk: tickerData[0].risk_level,
    });
  }

  allStats.sort((a, b) => b.sharpe - a.sharpe);

  const lines = [
    `📊 Stock Analysis${ticker ? ` — ${ticker.toUpperCase()}` : ""}`,
    `═══════════════════════════════════════════════`,
    ``,
  ];

  if (ticker && allStats.length === 1) {
    const s = allStats[0];
    lines.push(
      `Ticker          : ${s.ticker}`,
      `Name            : ${s.name}`,
      `Sector          : ${s.sector}`,
      `Risk Level      : ${s.risk}`,
      ``,
      `Price:`,
      `  Average Close  : $${s.avgClose.toFixed(2)}`,
      `  52-Week High   : $${s.maxClose.toFixed(2)}`,
      `  52-Week Low    : $${s.minClose.toFixed(2)}`,
      ``,
      `Returns:`,
      `  Avg Daily Ret  : ${s.avgReturn.toFixed(4)}%`,
      `  Volatility (σ) : ${s.volatility.toFixed(4)}%`,
      `  Sharpe Ratio   : ${s.sharpe.toFixed(2)}`,
      ``,
      `Fundamentals:`,
      `  P/E Ratio      : ${s.avgPE.toFixed(1)}`,
      `  Dividend Yield  : ${s.dividend.toFixed(2)}%`,
    );
  } else {
    lines.push(
      `${"Ticker".padEnd(8)} ${"Avg Ret%".padStart(9)} ${"Vol%".padStart(8)} ${"Sharpe".padStart(8)} ${"Avg Price".padStart(10)} ${"PE".padStart(6)} ${"Div%".padStart(6)} Risk`,
      `${"─".repeat(8)} ${"─".repeat(9)} ${"─".repeat(8)} ${"─".repeat(8)} ${"─".repeat(10)} ${"─".repeat(6)} ${"─".repeat(6)} ${"─".repeat(6)}`,
    );
    for (const s of allStats) {
      lines.push(
        `${s.ticker.padEnd(8)} ${s.avgReturn.toFixed(4).padStart(9)} ${s.volatility.toFixed(4).padStart(8)} ${s.sharpe.toFixed(2).padStart(8)} ${("$" + s.avgClose.toFixed(0)).padStart(10)} ${s.avgPE.toFixed(1).padStart(6)} ${s.dividend.toFixed(2).padStart(6)} ${s.risk}`,
      );
    }
  }

  return lines.join("\n");
}

// ── Risk Assessment ────────────────────────────────────────────────────────

export function riskAssessment(data: FinancialRow[]): string {
  const tickers = [...new Set(data.map((r) => r.ticker))];

  const riskData: {
    ticker: string;
    volatility: number;
    maxDrawdown: number;
    sharpe: number;
    risk: string;
    negDays: number;
    totalDays: number;
  }[] = [];

  for (const t of tickers) {
    const tickerData = data.filter((r) => r.ticker === t);
    const returns = tickerData.map((r) => r.daily_return);
    const vol = stddev(returns);
    const avgRet = mean(returns);
    const dailyRiskFree = 5.0 / 252;
    const sharpe = vol > 0 ? ((avgRet - dailyRiskFree) / vol) * Math.sqrt(252) : 0;

    // Max drawdown approximation from daily returns
    let peak = 100;
    let current = 100;
    let maxDD = 0;
    for (const r of returns) {
      current *= 1 + r / 100;
      if (current > peak) peak = current;
      const dd = (peak - current) / peak;
      if (dd > maxDD) maxDD = dd;
    }

    const negDays = returns.filter((r) => r < 0).length;

    riskData.push({
      ticker: t,
      volatility: vol,
      maxDrawdown: maxDD * 100,
      sharpe,
      risk: tickerData[0].risk_level,
      negDays,
      totalDays: returns.length,
    });
  }

  // Sort by volatility descending
  riskData.sort((a, b) => b.volatility - a.volatility);
  const maxVol = riskData[0]?.volatility ?? 1;

  // Risk distribution
  const riskDist = { Low: 0, Medium: 0, High: 0 };
  for (const r of riskData) {
    if (r.risk in riskDist) riskDist[r.risk as keyof typeof riskDist]++;
  }

  const lines = [
    `⚠️  Risk Assessment`,
    `═══════════════════════════════════════════════`,
    ``,
    `Risk Distribution: Low(${riskDist.Low}) | Medium(${riskDist.Medium}) | High(${riskDist.High})`,
    ``,
    `Volatility Ranking (highest risk first):`,
    ``,
    `${"Ticker".padEnd(8)} ${"Vol%".padStart(8)} ${"MaxDD%".padStart(8)} ${"Sharpe".padStart(8)} ${"Neg Days".padStart(9)} Risk     Volatility Bar`,
    `${"─".repeat(8)} ${"─".repeat(8)} ${"─".repeat(8)} ${"─".repeat(8)} ${"─".repeat(9)} ${"─".repeat(8)} ${"─".repeat(25)}`,
  ];

  for (const r of riskData) {
    const negPct = ((r.negDays / r.totalDays) * 100).toFixed(0);
    lines.push(
      `${r.ticker.padEnd(8)} ${r.volatility.toFixed(4).padStart(8)} ${r.maxDrawdown.toFixed(2).padStart(8)} ${r.sharpe.toFixed(2).padStart(8)} ${(r.negDays + "/" + r.totalDays).padStart(9)} ${r.risk.padEnd(8)} ${asciiBar(r.volatility, maxVol, 25)}`,
    );
  }

  lines.push(``);
  lines.push(`⚡ High-Risk Alerts:`);
  const highRisk = riskData.filter((r) => r.risk === "High" || r.volatility > 2.5);
  if (highRisk.length === 0) {
    lines.push(`  No high-risk alerts.`);
  } else {
    for (const r of highRisk) {
      lines.push(
        `  🔴 ${r.ticker}: Volatility ${r.volatility.toFixed(4)}%, Max Drawdown ${r.maxDrawdown.toFixed(2)}%`,
      );
    }
  }

  return lines.join("\n");
}
