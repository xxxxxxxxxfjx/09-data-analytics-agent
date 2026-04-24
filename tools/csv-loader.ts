/**
 * CSV Loader Tool
 *
 * Loads and parses the financial portfolio CSV data.
 * Supports filtering by ticker, sector, and date range.
 * Returns structured JSON summaries for the agent to reason over.
 */
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

// ── Types ──────────────────────────────────────────────────────────────────

export interface FinancialRow {
  date: string;
  ticker: string;
  name: string;
  sector: string;
  open: number;
  close: number;
  high: number;
  low: number;
  volume: number;
  daily_return: number;
  pe_ratio: number;
  market_cap_b: number;
  dividend_yield: number;
  risk_level: string;
}

// ── CSV Parser ─────────────────────────────────────────────────────────────

function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      fields.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

// ── Data Loading ───────────────────────────────────────────────────────────

let cachedData: FinancialRow[] | null = null;

export function loadFinancialData(): FinancialRow[] {
  if (cachedData) return cachedData;

  const __dirname = dirname(fileURLToPath(import.meta.url));
  const csvPath = join(__dirname, "..", "..", "data", "financial-portfolio.csv");
  const raw = readFileSync(csvPath, "utf-8");
  const lines = raw.split("\n").filter((l) => l.trim().length > 0);

  // Skip header
  const header = lines[0];
  const rows: FinancialRow[] = [];

  for (let i = 1; i < lines.length; i++) {
    const fields = parseCsvLine(lines[i]);
    if (fields.length < 14) continue;

    rows.push({
      date: fields[0],
      ticker: fields[1],
      name: fields[2],
      sector: fields[3],
      open: parseFloat(fields[4]),
      close: parseFloat(fields[5]),
      high: parseFloat(fields[6]),
      low: parseFloat(fields[7]),
      volume: parseInt(fields[8]),
      daily_return: parseFloat(fields[9]),
      pe_ratio: parseFloat(fields[10]),
      market_cap_b: parseFloat(fields[11]),
      dividend_yield: parseFloat(fields[12]),
      risk_level: fields[13],
    });
  }

  cachedData = rows;
  return rows;
}

// ── Filtering ──────────────────────────────────────────────────────────────

export interface FilterOptions {
  ticker?: string;
  sector?: string;
  startDate?: string;
  endDate?: string;
}

export function filterData(
  data: FinancialRow[],
  options: FilterOptions,
): FinancialRow[] {
  let filtered = data;

  if (options.ticker) {
    const t = options.ticker.toUpperCase();
    filtered = filtered.filter((r) => r.ticker === t);
  }
  if (options.sector) {
    const s = options.sector.toLowerCase();
    filtered = filtered.filter((r) => r.sector.toLowerCase().includes(s));
  }
  if (options.startDate) {
    filtered = filtered.filter((r) => r.date >= options.startDate!);
  }
  if (options.endDate) {
    filtered = filtered.filter((r) => r.date <= options.endDate!);
  }

  return filtered;
}

// ── Summary ────────────────────────────────────────────────────────────────

export function getDataSummary(data: FinancialRow[]): string {
  const tickers = [...new Set(data.map((r) => r.ticker))];
  const sectors = [...new Set(data.map((r) => r.sector))];
  const dateRange = {
    from: data[0]?.date ?? "N/A",
    to: data[data.length - 1]?.date ?? "N/A",
  };

  const lines = [
    `📊 Financial Portfolio Data Summary`,
    `───────────────────────────────────`,
    `Total records : ${data.length}`,
    `Date range    : ${dateRange.from} → ${dateRange.to}`,
    `Tickers (${tickers.length})  : ${tickers.join(", ")}`,
    `Sectors (${sectors.length})  : ${sectors.join(", ")}`,
    ``,
    `Preview (first 5 rows):`,
  ];

  for (const row of data.slice(0, 5)) {
    lines.push(
      `  ${row.date} | ${row.ticker.padEnd(6)} | Close: $${row.close.toFixed(2)} | Return: ${row.daily_return.toFixed(2)}% | ${row.sector}`,
    );
  }

  return lines.join("\n");
}
