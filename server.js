import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const app = express();
const PORT = process.env.PORT || 3000;
const dataDir = path.join(__dirname, "data");
const statsFile = path.join(dataDir, "stats.json");

app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

const ensureStatsFile = () => {
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  if (!fs.existsSync(statsFile)) {
    fs.writeFileSync(
      statsFile,
      JSON.stringify({ matches: [], bots: {} }, null, 2),
      "utf-8"
    );
  }
};

app.get("/api/stats", (_req, res) => {
  ensureStatsFile();
  const raw = fs.readFileSync(statsFile, "utf-8");
  res.json(JSON.parse(raw));
});

app.post("/api/stats", (req, res) => {
  ensureStatsFile();
  const payload = req.body;
  if (!payload || !payload.matchId || !payload.mode) {
    return res.status(400).json({ error: "Nieprawidłowe dane statystyk." });
  }
  const raw = fs.readFileSync(statsFile, "utf-8");
  const stats = JSON.parse(raw);
  stats.matches.push({
    ...payload,
    savedAt: new Date().toISOString()
  });
  const updateBot = (botName, outcome) => {
    if (!botName) {
      return;
    }
    if (!stats.bots[botName]) {
      stats.bots[botName] = { wins: 0, losses: 0, draws: 0 };
    }
    if (outcome === "win") stats.bots[botName].wins += 1;
    if (outcome === "loss") stats.bots[botName].losses += 1;
    if (outcome === "draw") stats.bots[botName].draws += 1;
  };

  if (payload.botResults) {
    payload.botResults.forEach(({ bot, outcome }) => updateBot(bot, outcome));
  }

  fs.writeFileSync(statsFile, JSON.stringify(stats, null, 2), "utf-8");
  return res.json({ status: "ok" });
});

app.listen(PORT, () => {
  console.log(`WaC UI działa na http://localhost:${PORT}`);
});
