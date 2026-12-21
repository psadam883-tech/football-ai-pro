const express = require("express");
const path = require("path");
const app = express();
const PORT = process.env.PORT || 3000;
const API_KEY = process.env.APIFOOTBALL_KEY;
const API_BASE = "https://v3.football.api-sports.io";

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

async function football(pathname) {
  if (!API_KEY) throw new Error("Clé API absente. Configure APIFOOTBALL_KEY dans les variables d'environnement de Render.");
  const response = await fetch(`${API_BASE}${pathname}`, {
    headers: { "x-apisports-key": API_KEY }
  });
  const body = await response.json();
  if (!response.ok || body.errors && Object.keys(body.errors).length) {
    throw new Error("API-Football : " + JSON.stringify(body.errors || body.message || response.status));
  }
  return body.response || [];
}

app.get("/api/status", (_req, res) => res.json({ configured: Boolean(API_KEY) }));

app.get("/api/leagues", async (req, res) => {
  try {
    const season = Number(req.query.season) || new Date().getFullYear();
    const data = await football(`/leagues?season=${season}`);
    res.json(data.slice(0, 100).map(x => ({
      id: x.league.id, name: x.league.name, country: x.country.name,
      season: x.seasons?.find(s => s.year === season)?.year || season
    })));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get("/api/fixtures", async (req, res) => {
  try {
    const { league, season } = req.query;
    if (!league || !season) return res.status(400).json({ error: "Indique le championnat et la saison." });
    const data = await football(`/fixtures?league=${encodeURIComponent(league)}&season=${encodeURIComponent(season)}&last=20`);
    res.json(data.map(f => ({
      id: f.fixture.id, date: f.fixture.date, status: f.fixture.status.short,
      home: f.teams.home.name, away: f.teams.away.name,
      homeId: f.teams.home.id, awayId: f.teams.away.id,
      homeGoals: f.goals.home, awayGoals: f.goals.away,
      league: f.league.name
    })));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

function num(v) { const n = Number(v); return Number.isFinite(n) ? n : null; }
function poisson(k, lambda) {
  let fact = 1; for (let i=2;i<=k;i++) fact *= i;
  return Math.exp(-lambda) * Math.pow(lambda, k) / fact;
}
function predict(home, away) {
  let h=0, d=0, a=0, best={score:"1-1",p:0};
  for(let i=0;i<=5;i++) for(let j=0;j<=5;j++) {
    const p=poisson(i,home)*poisson(j,away);
    if(i>j) h+=p; else if(i===j) d+=p; else a+=p;
    if(p>best.p) best={score:`${i}-${j}`,p};
  }
  const total=h+d+a || 1;
  return { home: h/total, draw:d/total, away:a/total, score:best.score };
}
function extractGoals(stats) {
  const g = stats?.goals;
  const played = num(stats?.fixtures?.played?.total);
  const forTotal = num(g?.for?.total?.total);
  const againstTotal = num(g?.against?.total?.total);
  return { played, scored: forTotal, conceded: againstTotal,
    gf: played && forTotal !== null ? forTotal/played : null,
    ga: played && againstTotal !== null ? againstTotal/played : null };
}

app.get("/api/analyze/:fixtureId", async (req, res) => {
  try {
    const fixtureId = Number(req.params.fixtureId);
    const fixtureRows = await football(`/fixtures?id=${fixtureId}`);
    if (!fixtureRows.length) return res.status(404).json({ error: "Match introuvable." });
    const f = fixtureRows[0], league = f.league.id, season = f.league.season;
    const homeId = f.teams.home.id, awayId = f.teams.away.id;
    const [homeStatsRows, awayStatsRows, h2hRows, injuryRows] = await Promise.all([
      football(`/teams/statistics?league=${league}&season=${season}&team=${homeId}`).catch(()=>[]),
      football(`/teams/statistics?league=${league}&season=${season}&team=${awayId}`).catch(()=>[]),
      football(`/fixtures/headtohead?h2h=${homeId}-${awayId}&last=10`).catch(()=>[]),
      football(`/injuries?fixture=${fixtureId}`).catch(()=>[])
    ]);
    const hs = extractGoals(homeStatsRows), as = extractGoals(awayStatsRows);
    const h2hHome = h2hRows.filter(x => x.teams.home.id === homeId && x.goals.home > x.goals.away).length;
    const h2hDraw = h2hRows.filter(x => x.goals.home === x.goals.away).length;
    const h2hAway = h2hRows.filter(x => x.teams.away.id === awayId && x.goals.away > x.goals.home).length;
    const homeLambda = Math.max(0.25, Math.min(3.5, ((hs.gf ?? 1.35) + (as.ga ?? 1.25))/2 * 1.08));
    const awayLambda = Math.max(0.25, Math.min(3.5, ((as.gf ?? 1.15) + (hs.ga ?? 1.25))/2 * 0.94));
    const p = predict(homeLambda, awayLambda);
    const axes = [
      ["Forme récente", "Les derniers résultats du championnat sont récupérés ; une série détaillée est à compléter."],
      ["Confrontations directes", `${h2hRows.length} confrontation(s) récente(s) trouvée(s).`],
      ["Force offensive", `Moyenne buts/match : ${hs.gf?.toFixed(2) ?? "indisponible"} (domicile), ${as.gf?.toFixed(2) ?? "indisponible"} (extérieur).`],
      ["Solidité défensive", `Buts encaissés/match : ${hs.ga?.toFixed(2) ?? "indisponible"} et ${as.ga?.toFixed(2) ?? "indisponible"}.`],
      ["Avantage du terrain", "Un coefficient domicile est intégré au modèle de buts."],
      ["Absences et effectifs", `${injuryRows.length} entrée(s) d'absence/blessure renvoyée(s) par l'API.`],
      ["Tactique", "Données tactiques détaillées non disponibles dans les statistiques standard."],
      ["Fatigue et calendrier", "À compléter avec l'historique de calendrier et les minutes jouées."],
      ["Discipline", "Données disciplinaires détaillées non intégrées à cette première version."],
      ["Conditions du match", "Météo et état de la pelouse non intégrés à cette première version."],
      ["Cotes et marché", "Les cotes ne sont pas utilisées dans cette première version."],
      ["Modèle probabiliste", `Modèle de Poisson simplifié : ${homeLambda.toFixed(2)} buts attendus à domicile, ${awayLambda.toFixed(2)} à l'extérieur.`]
    ];
    res.json({
      match: `${f.teams.home.name} - ${f.teams.away.name}`,
      date: f.fixture.date, status: f.fixture.status.long,
      probabilities: { home: p.home, draw: p.draw, away: p.away, score: p.score },
      axes, h2h: { home: h2hHome, draw: h2hDraw, away: h2hAway, total: h2hRows.length },
      disclaimer: "Estimation statistique indicative, pas une garantie de résultat. Certaines dimensions nécessitent des données supplémentaires."
    });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get("*", (_req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
app.listen(PORT, () => console.log(`FOOTBALL AI PRO écoute sur le port ${PORT}`));