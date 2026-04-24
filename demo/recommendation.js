/**
 * 投资推荐工具
 *
 * 功能：基于统计分析结果，生成结构化的投资建议
 * 推荐维度：
 *   1. 🏆 综合评分 TOP 3 — 基于夏普比率+收益率+回撤+股息的加权评分
 *   2. ⚠️ 表现最差股票 — 建议减仓
 *   3. 🏭 行业配置建议 — 超配/中性/低配
 *   4. 📊 组合优化 — 收益型/防御型/成长型三类推荐
 */

// ── 数学工具函数 ──────────────────────────────────────────────────────────

/**
 * 计算平均值
 * @param {number[]} arr
 * @returns {number}
 */
function mean(arr) {
  if (arr.length === 0) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

/**
 * 计算标准差
 * @param {number[]} arr
 * @returns {number}
 */
function stddev(arr) {
  if (arr.length < 2) return 0;
  const m = mean(arr);
  return Math.sqrt(arr.reduce((s, v) => s + (v - m) ** 2, 0) / (arr.length - 1));
}

// ── 综合评分引擎 ──────────────────────────────────────────────────────────

/**
 * 为每只股票计算综合投资评分
 * 评分公式：夏普比率(40%) + 收益率(25%) + 低回撤(20%) + 股息(15%)
 * @param {Array<Object>} data - 金融数据数组
 * @returns {Array<Object>} - 按综合评分降序排列的股票评分列表
 */
function computeScores(data) {
  // 获取所有不重复的股票代码
  const tickers = [...new Set(data.map((r) => r.ticker))];
  // 日无风险利率（假设年化 5%，252 个交易日）
  const dailyRiskFree = 5.0 / 252;

  const scores = []; // 存放每只股票的评分结果

  for (const t of tickers) {
    // 筛选该股票的所有交易记录
    const rows = data.filter((r) => r.ticker === t);
    // 提取日收益率序列
    const returns = rows.map((r) => r.daily_return);
    // 计算基础统计量
    const avgRet = mean(returns);   // 平均日收益率
    const vol = stddev(returns);     // 日波动率（标准差）
    // 计算年化夏普比率：(日超额收益 / 日波动率) × √252
    const sharpe = vol > 0 ? ((avgRet - dailyRiskFree) / vol) * Math.sqrt(252) : 0;

    // ── 计算最大回撤 ──
    // 模拟净值曲线，记录从峰值到谷值的最大百分比跌幅
    let peak = 100;     // 初始净值
    let current = 100;  // 当前净值
    let maxDD = 0;      // 最大回撤（0~1 之间的小数）
    for (const r of returns) {
      current *= 1 + r / 100;            // 用日收益率更新净值
      if (current > peak) peak = current; // 如果创新高，更新峰值
      const dd = (peak - current) / peak; // 计算当前回撤幅度
      if (dd > maxDD) maxDD = dd;         // 记录最大回撤
    }

    // ── 计算综合评分 ──
    // 加权公式，数值越大越好
    const normalizedReturn = avgRet * 100;   // 收益率放大 100 倍用于评分
    const drawdownPenalty = (1 - maxDD) * 10; // 回撤越小得分越高
    const divBonus = rows[0].dividend_yield * 2; // 股息率加分
    // 综合评分 = 40%×夏普 + 25%×收益 + 20%×低回撤 + 15%×股息
    const composite =
      sharpe * 0.4 +
      normalizedReturn * 0.25 +
      drawdownPenalty * 0.2 +
      divBonus * 0.15;

    // 存入结果数组
    scores.push({
      ticker: t,                               // 股票代码
      name: rows[0].name,                      // 公司名称
      sector: rows[0].sector,                  // 行业板块
      avgReturn: avgRet,                       // 平均日收益率
      volatility: vol,                         // 波动率
      sharpe,                                  // 夏普比率
      maxDrawdown: maxDD * 100,                // 最大回撤（百分比）
      dividend: rows[0].dividend_yield,        // 股息率
      pe: mean(rows.map((r) => r.pe_ratio)),   // 平均市盈率
      risk: rows[0].risk_level,                // 风险等级
      compositeScore: composite,               // 综合评分
    });
  }

  // 按综合评分从高到低排序
  return scores.sort((a, b) => b.compositeScore - a.compositeScore);
}

// ── 生成投资建议 ──────────────────────────────────────────────────────────

/**
 * 基于数据分析生成完整的投资推荐报告
 * @param {Array<Object>} data - 金融数据数组
 * @returns {string} - 格式化的投资建议文本
 */
export function generateRecommendations(data) {
  // 计算所有股票的综合评分
  const scores = computeScores(data);
  // 取评分最高的前 3 名
  const top3 = scores.slice(0, 3);
  // 取评分最低的后 2 名
  const bottom2 = scores.slice(-2).reverse();

  // ── 行业分析 ──
  // 获取所有行业
  const sectors = [...new Set(scores.map((s) => s.sector))];
  // 计算每个行业的平均指标
  const sectorPerf = sectors
    .map((sec) => {
      const sectorStocks = scores.filter((s) => s.sector === sec); // 该行业的所有股票
      return {
        sector: sec,                                         // 行业名
        avgSharpe: mean(sectorStocks.map((s) => s.sharpe)),  // 行业平均夏普比率
        avgReturn: mean(sectorStocks.map((s) => s.avgReturn)), // 行业平均收益率
        avgVol: mean(sectorStocks.map((s) => s.volatility)),   // 行业平均波动率
        count: sectorStocks.length,                            // 该行业股票数量
      };
    })
    .sort((a, b) => b.avgSharpe - a.avgSharpe); // 按夏普比率排序

  // ── 拼接报告文本 ──
  const lines = [
    `💡 投资推荐报告`,
    `═══════════════════════════════════════════════════════════`,
    ``,
    `━━━ 🏆 综合评分 TOP 3 推荐（风险调整后排名） ━━━`,
    ``,
  ];

  // 输出 TOP 3 推荐
  for (let i = 0; i < top3.length; i++) {
    const s = top3[i];
    const medal = ["🥇", "🥈", "🥉"][i]; // 金银铜牌
    lines.push(
      `${medal} 第 ${i + 1} 名: ${s.ticker} (${s.name})`,
      `   行业: ${s.sector} | 风险: ${s.risk}`,
      `   夏普比率: ${s.sharpe.toFixed(2)} | 平均收益: ${s.avgReturn.toFixed(4)}% | 波动率: ${s.volatility.toFixed(4)}%`,
      `   市盈率: ${s.pe.toFixed(1)} | 股息率: ${s.dividend.toFixed(2)}% | 最大回撤: ${s.maxDrawdown.toFixed(2)}%`,
      `   综合评分: ${s.compositeScore.toFixed(3)}`,
      ``,
    );
  }

  // 输出表现最差的股票（建议减仓）
  lines.push(
    `━━━ ⚠️ 表现较差（建议减少配置） ━━━`,
    ``,
  );
  for (const s of bottom2) {
    lines.push(
      `  ⬇️ ${s.ticker} (${s.name})`,
      `   夏普比率: ${s.sharpe.toFixed(2)} | 平均收益: ${s.avgReturn.toFixed(4)}% | 最大回撤: ${s.maxDrawdown.toFixed(2)}%`,
      ``,
    );
  }

  // 输出行业配置建议
  lines.push(
    `━━━ 🏭 行业配置建议 ━━━`,
    ``,
  );
  for (const sp of sectorPerf) {
    // 根据夏普比率给出超配/中性/低配信号
    const signal =
      sp.avgSharpe > 0.3
        ? "🟢 超配"    // 夏普 > 0.3：表现优异，建议超配
        : sp.avgSharpe > -0.3
          ? "🟡 中性"  // 夏普在 -0.3~0.3：表现一般
          : "🔴 低配";  // 夏普 < -0.3：表现较差，建议低配
    lines.push(
      `  ${signal} ${sp.sector}`,
      `    平均夏普: ${sp.avgSharpe.toFixed(2)} | 平均收益: ${sp.avgReturn.toFixed(4)}% | 股票数: ${sp.count}`,
    );
  }

  // 输出投资组合优化建议
  lines.push(
    ``,
    `━━━ 📊 投资组合优化建议 ━━━`,
    ``,
  );

  // 收益型推荐：按股息率排名
  const divPicks = scores
    .filter((s) => s.dividend > 0)                 // 筛选有股息的
    .sort((a, b) => b.dividend - a.dividend);       // 按股息率降序
  if (divPicks.length > 0) {
    lines.push(`  💰 收益型（高股息）:`);
    for (const d of divPicks.slice(0, 3)) {
      lines.push(`    • ${d.ticker}: 股息率 ${d.dividend.toFixed(2)}%, 夏普 ${d.sharpe.toFixed(2)}`);
    }
    lines.push(``);
  }

  // 防御型推荐：低波动率的低风险股票
  const lowVol = scores
    .filter((s) => s.risk === "Low")                // 筛选低风险
    .sort((a, b) => a.volatility - b.volatility);    // 按波动率升序
  if (lowVol.length > 0) {
    lines.push(`  🛡️ 防御型（低波动）:`);
    for (const lv of lowVol.slice(0, 3)) {
      lines.push(`    • ${lv.ticker}: 波动率 ${lv.volatility.toFixed(4)}%, 夏普 ${lv.sharpe.toFixed(2)}`);
    }
    lines.push(``);
  }

  // 成长型推荐：高风险但夏普为正的股票
  const growth = scores.filter((s) => s.risk === "High" && s.sharpe > 0);
  if (growth.length > 0) {
    lines.push(`  🚀 成长型（高风险高回报）:`);
    for (const g of growth) {
      lines.push(`    • ${g.ticker}: 收益 ${g.avgReturn.toFixed(4)}%, 夏普 ${g.sharpe.toFixed(2)}`);
    }
    lines.push(``);
  }

  // 关键结论
  lines.push(
    `━━━ ⚡ 核心结论 ━━━`,
    ``,
    `  1. 风险调整收益最佳: ${top3[0].ticker} (夏普: ${top3[0].sharpe.toFixed(2)})`,
    `  2. 最优行业: ${sectorPerf[0].sector} (平均夏普: ${sectorPerf[0].avgSharpe.toFixed(2)})`,
    `  3. 最高波动标的: ${scores.sort((a, b) => b.volatility - a.volatility)[0].ticker} — 需密切关注`,
    ``,
    `⚠️ 免责声明: 以上分析仅供教育学习目的，不构成投资建议。`,
    `   请在做出投资决策前咨询专业的金融顾问。`,
  );

  return lines.join("\n");
}
