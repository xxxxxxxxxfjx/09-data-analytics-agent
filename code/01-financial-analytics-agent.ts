import { createAgent, HumanMessage, tool } from "langchain";
import { ChatOpenAI } from "@langchain/openai";
import * as z from "zod";
import "dotenv/config";

import {
  loadFinancialData,
  filterData,
  getDataSummary,
} from "../tools/csv-loader.js";
import {
  overviewStatistics,
  sectorAnalysis,
  stockAnalysis,
  riskAssessment,
} from "../tools/statistics.js";
import { generateReport } from "../tools/report-generator.js";
import { generateRecommendations } from "../tools/recommendation.js";

/**
 * Financial Data Analytics Agent
 *
 * A multi-tool agent that analyzes financial portfolio data using natural language.
 * The agent autonomously selects the right tool based on the user's question:
 *
 *   1. loadData      — Load and preview the CSV dataset (with optional filters)
 *   2. analyze        — Run statistical analysis (overview / sector / stock / risk)
 *   3. visualize      — Generate an interactive HTML report with Chart.js
 *   4. recommend      — Provide investment recommendations based on data analysis
 *
 * This demonstrates:
 *   • Agent-driven tool selection (the LLM decides which tool to call)
 *   • Processing structured CSV data with an LLM agent
 *   • Combining analytics, visualization, and recommendation in one agent
 */

// ── Tool 1: Load & Preview Data ────────────────────────────────────────────

const loadDataTool = tool(
  async (input) => {
    const data = loadFinancialData();
    const filtered = filterData(data, {
      ticker: input.ticker || undefined,
      sector: input.sector || undefined,
      startDate: input.startDate || undefined,
      endDate: input.endDate || undefined,
    });
    return getDataSummary(filtered);
  },
  {
    name: "loadData",
    description:
      "Load the financial portfolio CSV data and get a summary. " +
      "Optionally filter by ticker symbol (e.g. AAPL), sector (e.g. Technology), " +
      "or date range (startDate/endDate in YYYY-MM-DD format). " +
      "Use this tool first to understand the available data.",
    schema: z.object({
      ticker: z
        .string()
        .optional()
        .describe("Filter by stock ticker, e.g. 'AAPL', 'NVDA'"),
      sector: z
        .string()
        .optional()
        .describe("Filter by sector, e.g. 'Technology', 'Financial'"),
      startDate: z
        .string()
        .optional()
        .describe("Start date filter in YYYY-MM-DD format"),
      endDate: z
        .string()
        .optional()
        .describe("End date filter in YYYY-MM-DD format"),
    }),
  },
);

// ── Tool 2: Statistical Analysis ───────────────────────────────────────────

const analyzeTool = tool(
  async (input) => {
    const data = loadFinancialData();
    const filtered = filterData(data, {
      ticker: input.ticker || undefined,
      sector: input.sector || undefined,
    });

    switch (input.analysisType) {
      case "overview":
        return overviewStatistics(filtered);
      case "sector":
        return sectorAnalysis(filtered);
      case "stock":
        return stockAnalysis(filtered, input.ticker || undefined);
      case "risk":
        return riskAssessment(filtered);
      default:
        return overviewStatistics(filtered);
    }
  },
  {
    name: "analyze",
    description:
      "Run statistical analysis on the financial data. " +
      "Analysis types: 'overview' (general stats), 'sector' (compare sectors), " +
      "'stock' (individual stock deep dive), 'risk' (risk assessment with volatility ranking). " +
      "Optionally filter by ticker or sector.",
    schema: z.object({
      analysisType: z
        .enum(["overview", "sector", "stock", "risk"])
        .describe("Type of analysis to perform"),
      ticker: z
        .string()
        .optional()
        .describe("Optional ticker for stock-specific analysis"),
      sector: z
        .string()
        .optional()
        .describe("Optional sector filter"),
    }),
  },
);

// ── Tool 3: Generate HTML Visualization Report ─────────────────────────────

const visualizeTool = tool(
  async () => {
    const data = loadFinancialData();
    return generateReport(data);
  },
  {
    name: "visualize",
    description:
      "Generate an interactive HTML visualization report with Chart.js charts. " +
      "The report includes: bar chart (avg returns), line chart (monthly price trends), " +
      "pie chart (sector market cap), scatter plot (risk vs return), and a summary table. " +
      "The HTML file is saved to the output directory and can be opened in a browser.",
    schema: z.object({}),
  },
);

// ── Tool 4: Investment Recommendations ─────────────────────────────────────

const recommendTool = tool(
  async (input) => {
    const data = loadFinancialData();
    const filtered = filterData(data, {
      sector: input.sector || undefined,
    });
    return generateRecommendations(filtered);
  },
  {
    name: "recommend",
    description:
      "Generate investment recommendations based on data analysis. " +
      "Includes: top performing stocks (risk-adjusted), sector allocation advice, " +
      "risk alerts, dividend income picks, defensive picks, and growth picks. " +
      "Optionally filter by sector.",
    schema: z.object({
      sector: z
        .string()
        .optional()
        .describe("Optional sector to focus recommendations on"),
    }),
  },
);

// ── Main Agent ─────────────────────────────────────────────────────────────

async function main() {
  console.log("╔═══════════════════════════════════════════════════════╗");
  console.log("║   📊 Financial Data Analytics Agent                  ║");
  console.log("║   Powered by LangChain.js + createAgent()           ║");
  console.log("╚═══════════════════════════════════════════════════════╝\n");

  // Create the LLM
  const model = new ChatOpenAI({
    model: process.env.AI_MODEL,
    configuration: { baseURL: process.env.AI_ENDPOINT },
    apiKey: process.env.AI_API_KEY,
    temperature: 0.1, // Low temperature for analytical precision
  });

  // Create the agent with all 4 tools
  const agent = createAgent({
    model,
    tools: [loadDataTool, analyzeTool, visualizeTool, recommendTool],
  });

  // Demo queries that showcase the agent's capabilities
  const queries = [
    "Load the financial data and give me an overview of what we have.",
    "Analyze the performance of the Technology sector compared to other sectors.",
    "Assess the risk profile of all stocks. Which ones are the most volatile?",
    "Generate a full visualization report so I can view it in the browser.",
    "Based on all the data, give me your investment recommendations.",
  ];

  for (const query of queries) {
    console.log("─".repeat(60));
    console.log(`👤 User: ${query}\n`);

    const response = await agent.invoke({
      messages: [new HumanMessage(query)],
    });

    const lastMessage = response.messages[response.messages.length - 1];
    console.log(`🤖 Agent:\n${lastMessage.content}\n`);
  }

  console.log("═".repeat(60));
  console.log("✅ Agent session complete!");
  console.log("");
  console.log("💡 What the agent demonstrated:");
  console.log("   • Loaded and parsed CSV financial data (2500+ rows)");
  console.log("   • Ran statistical analysis (overview, sector, risk)");
  console.log("   • Generated interactive HTML report with Chart.js");
  console.log("   • Provided data-driven investment recommendations");
  console.log("   • All through natural language queries!");
}

main().catch(console.error);
