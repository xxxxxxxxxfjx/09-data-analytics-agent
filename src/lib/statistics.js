/**
 * 统计分析工具
 *
 * 功能：对金融数据进行多维度统计分析
 * 包含四大分析模块：
 *   1. 概览统计 - 全局平均收益率、波动率、价格范围
 *   2. 行业分析 - 按行业板块聚合对比
 *   3. 个股分析 - 单只/全部股票的详细指标
 *   4. 风险评估 - 波动率排名、夏普比率、最大回撤
 */

// ── 数学工具函数 ──────────────────────────────────────────────────────────

/**
 * 计算数组的算术平均值
 * @param {number[]} arr - 数值数组
 * @returns {number} - 平均值
 */
function mean(arr) {
  if (arr.length === 0) return 0; // 空数组返回 0，防止除零错误
  // reduce 累加所有元素，再除以元素个数
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

/**
 * 计算样本标准差（波动率的度量）
 * 标准差越大，数据波动越大，风险越高
 * @param {number[]} arr - 数值数组
 * @returns {number} - 标准差
 */
function stddev(arr) {
  if (arr.length < 2) return 0; // 少于 2 个数据点无法计算
  const m = mean(arr); // 先算均值
  // 计算方差：每个值与均值的差的平方的平均（样本方差用 n-1）
  const variance = arr.reduce((sum, v) => sum + (v - m) ** 2, 0) / (arr.length - 1);
  return Math.sqrt(variance); // 标准差 = 方差的平方根
}

/**
 * 计算中位数（将数据排序后取中间值）
 * 中位数不受极端值影响，比均值更稳健
 * @param {number[]} arr - 数值数组
 * @returns {number} - 中位数
 */
function median(arr) {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b); // 升序排列（展开避免修改原数组）
  const mid = Math.floor(sorted.length / 2); // 中间位置的索引
  // 奇数个：直接取中间元素；偶数个：取中间两个的平均
  return sorted.length % 2 !== 0
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * 生成 ASCII 柱状图条（在终端中可视化数值大小）
 * @param {number} value - 当前值
 * @param {number} maxValue - 最大值（用于归一化）
 * @param {number} width - 柱状图最大宽度（字符数）
 * @returns {string} - ASCII 柱状图字符串
 */
function asciiBar(value, maxValue, width = 30) {
  // 将值归一化到 0~1 范围
  const normalized = Math.abs(value) / Math.max(Math.abs(maxValue), 0.001);
  const barLen = Math.round(normalized * width); // 计算柱状图长度
  // 正值用实心块 █，负值用空心块 ░
  return value >= 0
    ? "█".repeat(Math.min(barLen, width))
    : "░".repeat(Math.min(barLen, width));
}

// ── 模块一：概览统计 ──────────────────────────────────────────────────────

/**
 * 生成数据的全局概览统计报告
 * @param {Array<Object>} data - 金融数据数组
 * @returns {string} - 格式化的统计报告文本
 */
export function overviewStatistics(data) {
  // 提取关键数值列
  const returns = data.map((r) => r.daily_return); // 所有日收益率
  const closes = data.map((r) => r.close);          // 所有收盘价
  const volumes = data.map((r) => r.volume);         // 所有成交量

  // 计算各项统计指标
  const avgReturn = mean(returns);         // 平均日收益率
  const returnVol = stddev(returns);       // 收益率标准差（波动率）
  const medianReturn = median(returns);    // 中位数收益率
  const maxReturn = Math.max(...returns);  // 单日最大收益
  const minReturn = Math.min(...returns);  // 单日最大亏损
  const avgVolume = mean(volumes);         // 平均日成交量
  const totalVolume = volumes.reduce((a, b) => a + b, 0); // 总成交量

  // 拼接报告文本
  const lines = [
    `📈 概览统计`,
    `═══════════════════════════════════════════════`,
    ``,
    `收益指标:`,
    `  平均日收益率      : ${avgReturn.toFixed(4)}%`,
    `  中位数日收益率    : ${medianReturn.toFixed(4)}%`,
    `  收益率波动率 (σ)  : ${returnVol.toFixed(4)}%`,
    `  单日最大涨幅      : ${maxReturn.toFixed(4)}%`,
    `  单日最大跌幅      : ${minReturn.toFixed(4)}%`,
    ``,
    `价格指标:`,
    `  最高收盘价        : $${Math.max(...closes).toFixed(2)}`,
    `  最低收盘价        : $${Math.min(...closes).toFixed(2)}`,
    `  平均收盘价        : $${mean(closes).toFixed(2)}`,
    ``,
    `成交量指标:`,
    `  平均日成交量      : ${(avgVolume / 1e6).toFixed(1)}M`,   // 换算为百万
    `  总成交量          : ${(totalVolume / 1e9).toFixed(1)}B`, // 换算为十亿
    ``,
    `数据量: ${data.length} 条记录`,
  ];

  return lines.join("\n");
}

// ── 模块二：行业分析 ──────────────────────────────────────────────────────

/**
 * 按行业板块聚合分析，对比各行业的表现
 * @param {Array<Object>} data - 金融数据数组
 * @returns {string} - 格式化的行业分析报告
 */
export function sectorAnalysis(data) {
  // 获取所有不重复的行业名
  const sectors = [...new Set(data.map((r) => r.sector))];
  const sectorStats = []; // 存放每个行业的聚合统计

  // 遍历每个行业，计算聚合指标
  for (const sector of sectors) {
    const sectorData = data.filter((r) => r.sector === sector); // 筛选该行业的数据
    const returns = sectorData.map((r) => r.daily_return);       // 该行业的所有日收益率
    const tickers = [...new Set(sectorData.map((r) => r.ticker))]; // 该行业包含的股票

    sectorStats.push({
      sector,                                                    // 行业名
      avgReturn: mean(returns),                                  // 平均日收益率
      volatility: stddev(returns),                               // 波动率
      avgPE: mean(sectorData.map((r) => r.pe_ratio)),           // 平均市盈率
      avgMarketCap: mean(sectorData.map((r) => r.market_cap_b)), // 平均市值
      tickerCount: tickers.length,                               // 股票数量
    });
  }

  // 按平均收益率降序排列
  sectorStats.sort((a, b) => b.avgReturn - a.avgReturn);
  // 找到最大绝对收益率，用于归一化 ASCII 柱状图
  const maxAbsReturn = Math.max(...sectorStats.map((s) => Math.abs(s.avgReturn)));

  // 生成表头
  const lines = [
    `🏭 行业分析`,
    `═══════════════════════════════════════════════`,
    ``,
    `${"行业".padEnd(20)} ${"平均收益%".padStart(9)} ${"波动率%".padStart(8)} ${"平均PE".padStart(8)} ${"市值(B)".padStart(11)} 股票数`,
    `${"─".repeat(20)} ${"─".repeat(9)} ${"─".repeat(8)} ${"─".repeat(8)} ${"─".repeat(11)} ${"─".repeat(6)}`,
  ];

  // 输出每个行业的统计行
  for (const s of sectorStats) {
    lines.push(
      `${s.sector.padEnd(20)} ${s.avgReturn.toFixed(4).padStart(9)} ${s.volatility.toFixed(4).padStart(8)} ${s.avgPE.toFixed(1).padStart(8)} ${("$" + s.avgMarketCap.toFixed(0)).padStart(11)} ${String(s.tickerCount).padStart(6)}`,
    );
  }

  // 生成 ASCII 柱状收益图
  lines.push(``);
  lines.push(`收益率图表:`);
  for (const s of sectorStats) {
    const sign = s.avgReturn >= 0 ? "+" : "-"; // 正负号标记
    lines.push(
      `  ${s.sector.padEnd(18)} ${sign}${asciiBar(s.avgReturn, maxAbsReturn, 25)} ${s.avgReturn.toFixed(4)}%`,
    );
  }

  return lines.join("\n");
}

// ── 模块三：个股分析 ──────────────────────────────────────────────────────

/**
 * 对单只或全部股票进行详细分析
 * @param {Array<Object>} data - 金融数据数组
 * @param {string} [ticker] - 可选，指定股票代码（如 "AAPL"），不指定则分析全部
 * @returns {string} - 格式化的个股分析报告
 */
export function stockAnalysis(data, ticker) {
  // 确定要分析的股票列表
  const tickers = ticker
    ? [ticker.toUpperCase()]                        // 指定了就只分析一只
    : [...new Set(data.map((r) => r.ticker))];      // 否则分析全部

  const allStats = []; // 存放每只股票的统计结果

  for (const t of tickers) {
    const tickerData = data.filter((r) => r.ticker === t); // 筛选该股票的数据
    if (tickerData.length === 0) continue; // 没有数据则跳过

    const returns = tickerData.map((r) => r.daily_return); // 日收益率数组
    const closes = tickerData.map((r) => r.close);          // 收盘价数组
    const avgRet = mean(returns);   // 平均日收益率
    const vol = stddev(returns);     // 波动率

    // 计算年化夏普比率
    // 夏普比率 = (收益率 - 无风险利率) / 波动率 × √252
    // 假设无风险年利率 5%，每年约 252 个交易日
    const dailyRiskFree = 5.0 / 252; // 日无风险利率
    const sharpe = vol > 0 ? ((avgRet - dailyRiskFree) / vol) * Math.sqrt(252) : 0;

    allStats.push({
      ticker: t,
      name: tickerData[0].name,       // 公司名称（取第一行）
      sector: tickerData[0].sector,    // 行业板块
      avgReturn: avgRet,               // 平均日收益率
      volatility: vol,                 // 波动率
      sharpe,                          // 夏普比率
      avgClose: mean(closes),          // 平均收盘价
      maxClose: Math.max(...closes),   // 最高收盘价
      minClose: Math.min(...closes),   // 最低收盘价
      avgPE: mean(tickerData.map((r) => r.pe_ratio)),  // 平均市盈率
      dividend: tickerData[0].dividend_yield,            // 股息率
      risk: tickerData[0].risk_level,                    // 风险等级
    });
  }

  // 按夏普比率降序排列（风险调整后收益最好的排前面）
  allStats.sort((a, b) => b.sharpe - a.sharpe);

  const lines = [
    `📊 个股分析${ticker ? ` — ${ticker.toUpperCase()}` : ""}`,
    `═══════════════════════════════════════════════`,
    ``,
  ];

  // 如果是单只股票，输出详细卡片
  if (ticker && allStats.length === 1) {
    const s = allStats[0];
    lines.push(
      `股票代码        : ${s.ticker}`,
      `公司名称        : ${s.name}`,
      `行业板块        : ${s.sector}`,
      `风险等级        : ${s.risk}`,
      ``,
      `价格:`,
      `  平均收盘价     : $${s.avgClose.toFixed(2)}`,
      `  年度最高价     : $${s.maxClose.toFixed(2)}`,
      `  年度最低价     : $${s.minClose.toFixed(2)}`,
      ``,
      `收益:`,
      `  平均日收益率   : ${s.avgReturn.toFixed(4)}%`,
      `  波动率 (σ)     : ${s.volatility.toFixed(4)}%`,
      `  夏普比率       : ${s.sharpe.toFixed(2)}`,
      ``,
      `基本面:`,
      `  市盈率 (PE)    : ${s.avgPE.toFixed(1)}`,
      `  股息率         : ${s.dividend.toFixed(2)}%`,
    );
  } else {
    // 多只股票，输出对比表格
    lines.push(
      `${"代码".padEnd(8)} ${"平均收益%".padStart(9)} ${"波动率%".padStart(8)} ${"夏普比".padStart(8)} ${"均价".padStart(10)} ${"PE".padStart(6)} ${"股息%".padStart(6)} 风险`,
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

// ── 模块四：风险评估 ──────────────────────────────────────────────────────

/**
 * 全面评估投资组合的风险状况
 * 包括：波动率排名、最大回撤、夏普比率、亏损天数占比
 * @param {Array<Object>} data - 金融数据数组
 * @returns {string} - 格式化的风险评估报告
 */
export function riskAssessment(data) {
  const tickers = [...new Set(data.map((r) => r.ticker))]; // 所有股票代码
  const riskData = []; // 存放每只股票的风险数据

  for (const t of tickers) {
    const tickerData = data.filter((r) => r.ticker === t);
    const returns = tickerData.map((r) => r.daily_return);
    const vol = stddev(returns);     // 波动率
    const avgRet = mean(returns);    // 平均收益率

    // 计算夏普比率（同上）
    const dailyRiskFree = 5.0 / 252;
    const sharpe = vol > 0 ? ((avgRet - dailyRiskFree) / vol) * Math.sqrt(252) : 0;

    // 计算最大回撤（Max Drawdown）
    // 最大回撤 = 从峰值到谷值的最大跌幅百分比
    let peak = 100;     // 模拟净值起始为 100
    let current = 100;  // 当前净值
    let maxDD = 0;      // 最大回撤
    for (const r of returns) {
      current *= 1 + r / 100;       // 根据日收益率更新净值
      if (current > peak) peak = current; // 更新峰值
      const dd = (peak - current) / peak; // 当前回撤幅度
      if (dd > maxDD) maxDD = dd;         // 记录最大回撤
    }

    // 统计亏损天数
    const negDays = returns.filter((r) => r < 0).length;

    riskData.push({
      ticker: t,
      volatility: vol,              // 波动率
      maxDrawdown: maxDD * 100,     // 最大回撤（百分比）
      sharpe,                       // 夏普比率
      risk: tickerData[0].risk_level, // 风险等级标签
      negDays,                      // 亏损天数
      totalDays: returns.length,    // 总交易天数
    });
  }

  // 按波动率降序排列（最高风险排最前）
  riskData.sort((a, b) => b.volatility - a.volatility);
  const maxVol = riskData[0]?.volatility ?? 1; // 最大波动率，用于归一化

  // 统计风险等级分布
  const riskDist = { Low: 0, Medium: 0, High: 0 };
  for (const r of riskData) {
    if (r.risk in riskDist) riskDist[r.risk]++;
  }

  const lines = [
    `⚠️  风险评估`,
    `═══════════════════════════════════════════════`,
    ``,
    `风险等级分布: 低风险(${riskDist.Low}) | 中风险(${riskDist.Medium}) | 高风险(${riskDist.High})`,
    ``,
    `波动率排名（从高到低）:`,
    ``,
    `${"代码".padEnd(8)} ${"波动率%".padStart(8)} ${"最大回撤%".padStart(8)} ${"夏普比".padStart(8)} ${"亏损天数".padStart(9)} 风险     波动率条形图`,
    `${"─".repeat(8)} ${"─".repeat(8)} ${"─".repeat(8)} ${"─".repeat(8)} ${"─".repeat(9)} ${"─".repeat(8)} ${"─".repeat(25)}`,
  ];

  for (const r of riskData) {
    lines.push(
      `${r.ticker.padEnd(8)} ${r.volatility.toFixed(4).padStart(8)} ${r.maxDrawdown.toFixed(2).padStart(8)} ${r.sharpe.toFixed(2).padStart(8)} ${(r.negDays + "/" + r.totalDays).padStart(9)} ${r.risk.padEnd(8)} ${asciiBar(r.volatility, maxVol, 25)}`,
    );
  }

  // 高风险预警
  lines.push(``);
  lines.push(`⚡ 高风险预警:`);
  const highRisk = riskData.filter((r) => r.risk === "High" || r.volatility > 2.5);
  if (highRisk.length === 0) {
    lines.push(`  无高风险警报`);
  } else {
    for (const r of highRisk) {
      lines.push(
        `  🔴 ${r.ticker}: 波动率 ${r.volatility.toFixed(4)}%, 最大回撤 ${r.maxDrawdown.toFixed(2)}%`,
      );
    }
  }

  return lines.join("\n");
}
