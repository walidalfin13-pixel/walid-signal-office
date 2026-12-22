import "dotenv/config";
import express from "express";
import { randomUUID } from "node:crypto";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";

const app = express();
app.use(express.json({ limit: "1mb" }));

const PORT = Number(process.env.PORT || 3000);
const TOKEN = process.env.CONNECTOR_TOKEN;
const TWELVE_KEY = process.env.TWELVEDATA_API_KEY;
const GEMINI_KEY = process.env.GEMINI_API_KEY;
const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";

function auth(req, res, next) {
  if (!TOKEN || req.get("authorization") !== `Bearer ${TOKEN}`) {
    return res.status(401).json({ error: "Unauthorized: connector token missing or invalid." });
  }
  next();
}
function server() {
  const mcp = new McpServer({ name: "walid-signal-office", version: "1.0.0" });

  mcp.tool(
    "walid_market_data",
    "Ambil candle OHLCV terbaru untuk XAUUSD, BTCUSD, atau pair forex melalui Twelve Data.",
    {
      symbol: z.string().describe("Contoh: XAU/USD, BTC/USD, EUR/USD"),
      interval: z.enum(["1min", "5min", "15min", "30min", "1h"]),
      outputsize: z.number().int().min(30).max(500).default(100)
    },
    async ({ symbol, interval, outputsize }) => {
      if (!TWELVE_KEY) throw new Error("TWELVEDATA_API_KEY belum diatur di server.");
      const url = new URL("https://api.twelvedata.com/time_series");
      url.search = new URLSearchParams({
        symbol, interval, outputsize: String(outputsize),
        apikey: TWELVE_KEY, format: "JSON", timezone: "UTC"
      }).toString();
      const response = await fetch(url);
      const data = await response.json();
      if (!response.ok || data.status === "error" || !Array.isArray(data.values)) {
        throw new Error(data.message || `Twelve Data HTTP ${response.status}`);
      }
      const candles = data.values.slice().reverse().map(v => ({
        datetime: v.datetime, open: Number(v.open), high: Number(v.high),
        low: Number(v.low), close: Number(v.close),
        volume: v.volume == null ? null : Number(v.volume)
      }));
      return { content: [{ type: "text", text: JSON.stringify({
        symbol, interval, source: "Twelve Data", count: candles.length, candles
      }) }] };
    }
  );

  mcp.tool(
    "walid_gemini_analysis",
    "Minta Gemini menganalisis data candle/indikator dan menghasilkan keputusan BUY, SELL, atau WAIT beserta alasan, confidence, SL, dan TP. Ini analisis informasional, bukan eksekusi transaksi.",
    {
      symbol: z.string(),
      timeframe: z.enum(["M1", "M5", "M15", "M30", "H1"]),
      risk_reward: z.enum(["1:2", "1:3", "1:4"]).default("1:2"),
      market_data: z.string().min(20).describe("JSON candle/indikator dari walid_market_data atau data MT5 pengguna."),
      analyst_role: z.string().default("Manajer; rangkum lima sudut pandang: tren EMA, momentum RSI, breakout, anti-fakeout, pullback.")
    },
    async ({ symbol, timeframe, risk_reward, market_data, analyst_role }) => {
      if (!GEMINI_KEY) throw new Error("GEMINI_API_KEY belum diatur di server.");
      const genAI = new GoogleGenerativeAI(GEMINI_KEY);
      const model = genAI.getGenerativeModel({ model: MODEL });
      const prompt = `Anda adalah mesin analisis Walid Signal Office. Analisis data berikut secara disiplin.
Jangan mengarang harga atau indikator yang tidak tersedia. Jika data kurang, jawab WAIT dan sebutkan kekurangannya.
Beri lima penilaian terpisah: Raka (EMA/tren), Dewi (RSI/momentum), Bima (breakout), Sari (false breakout/liquidity sweep), Joko (pullback).
Lalu keputusan manajer BUY/SELL/WAIT. Sertakan confidence 0-100%, entry, stop loss, take profit, rasio risiko/imbalan, alasan, risiko utama, dan data yang perlu dikonfirmasi.
Jika tidak ada dasar untuk SL/TP numerik, tulis null. Jangan menyatakan kepastian profit.
Instrumen: ${symbol}; timeframe: ${timeframe}; risk/reward: ${risk_reward}.
Peran: ${analyst_role}
DATA:
${market_data}`;
      const result = await model.generateContent(prompt);
      return { content: [{ type: "text", text: result.response.text() }] };
    }
  );

  mcp.tool(
    "walid_gemini_chat",
    "Kirim pertanyaan atau instruksi ke asisten Gemini untuk proyek Walid Signal Office.",
    { message: z.string().min(1).max(12000) },
    async ({ message }) => {
      if (!GEMINI_KEY) throw new Error("GEMINI_API_KEY belum diatur di server.");
      const genAI = new GoogleGenerativeAI(GEMINI_KEY);
      const model = genAI.getGenerativeModel({ model: MODEL });
      const result = await model.generateContent(
        "Anda adalah asisten operasional Walid Signal Office. Jawab dalam Bahasa Indonesia. " +
        "Jangan mengarang data pasar dan jangan mengklaim telah mengeksekusi order.\n\n" + message
      );
      return { content: [{ type: "text", text: result.response.text() }] };
    }
  );
  return mcp;
}

app.get("/health", (_req, res) => res.json({
  ok: true, service: "Walid Signal Office MCP", geminiModel: MODEL,
  configured: { gemini: Boolean(GEMINI_KEY), twelveData: Boolean(TWELVE_KEY), token: Boolean(TOKEN) }
}));

app.post("/mcp", auth, async (req, res) => {
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true
  });
  res.on("close", () => transport.close());
  try {
    await server().connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    console.error("MCP request failed:", err);
    if (!res.headersSent) res.status(500).json({ error: "MCP request failed." });
  }
});
app.get("/mcp", auth, (_req, res) => res.status(405).send("Use POST for stateless MCP."));
app.delete("/mcp", auth, (_req, res) => res.status(405).send("Stateless MCP: no session to delete."));
app.listen(PORT, () => console.log(`Walid Signal Office MCP listening on ${PORT}`));
