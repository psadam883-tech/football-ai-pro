const $ = id => document.getElementById(id);
const season = $("season");
season.value = new Date().getFullYear();
async function request(url) {
  const r = await fetch(url); const data = await r.json();
  if (!r.ok) throw new Error(data.error || "Erreur de connexion");
  return data;
}
async function init() {
  try {
    const s = await request("/api/status");
    $("status").textContent = s.configured ? "Connexion au serveur prête. Choisis un championnat." : "La clé API-Football doit encore être configurée sur Render.";
    await loadLeagues();
  } catch(e) { $("status").textContent = e.message; }
}
async function loadLeagues() {
  $("league").innerHTML = '<option value="">Chargement…</option>';
  try {
    const rows = await request(`/api/leagues?season=${season.value}`);
    $("league").innerHTML = '<option value="">Choisir un championnat</option>' +
      rows.map(x => `<option value="${x.id}">${escapeHtml(x.country)} — ${escapeHtml(x.name)}</option>`).join("");
    $("status").textContent = `${rows.length} championnats chargés.`;
  } catch(e) { $("league").innerHTML = '<option value="">Indisponible</option>'; $("status").textContent = e.message; }
}
function escapeHtml(s) { return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
async function loadFixtures() {
  if (!$("league").value) return;
  $("fixture").innerHTML = '<option value="">Chargement des matchs…</option>';
  try {
    const rows = await request(`/api/fixtures?league=${$("league").value}&season=${season.value}`);
    $("fixture").innerHTML = '<option value="">Choisir un match</option>' +
      rows.map(x => `<option value="${x.id}">${escapeHtml(x.home)} - ${escapeHtml(x.away)} · ${new Date(x.date).toLocaleDateString("fr-FR")} · ${escapeHtml(x.status)}</option>`).join("");
    $("status").textContent = `${rows.length} match(s) trouvés.`;
    $("analyze").disabled = true;
  } catch(e) { $("fixture").innerHTML = '<option value="">Aucun match disponible</option>'; $("status").textContent = e.message; }
}
$("load").addEventListener("click", loadFixtures);
$("league").addEventListener("change", loadFixtures);
$("fixture").addEventListener("change", () => $("analyze").disabled = !$("fixture").value);
$("analyze").addEventListener("click", async () => {
  const id = $("fixture").value; if (!id) return;
  $("analyze").disabled = true; $("analyze").textContent = "Analyse en cours…";
  try {
    const a = await request(`/api/analyze/${id}`);
    $("results").classList.remove("hidden"); $("match-title").textContent = a.match;
    $("ph").textContent = (a.probabilities.home*100).toFixed(1)+"%";
    $("pd").textContent = (a.probabilities.draw*100).toFixed(1)+"%";
    $("pa").textContent = (a.probabilities.away*100).toFixed(1)+"%";
    $("score").textContent = a.probabilities.score;
    $("axes").innerHTML = a.axes.map(x=>`<li><strong>${escapeHtml(x[0])} :</strong> ${escapeHtml(x[1])}</li>`).join("");
    $("disclaimer").textContent = a.disclaimer;
    $("results").scrollIntoView({behavior:"smooth"});
  } catch(e) { $("status").textContent = e.message; }
  finally { $("analyze").disabled = false; $("analyze").textContent = "Lancer les 12 analyses"; }
});
init();