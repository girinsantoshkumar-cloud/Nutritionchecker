const NUTRI_ORDER = ["A", "B", "C", "D", "E"];

function renderDashboard(d) {
  const { product, ingredientsList, mappedIngredients, nutrition, nutriScore, novaGroup, riskAnalysis, recommendation, agentText } = d;

  const novaInfo = NOVA_LABELS[novaGroup] || NOVA_LABELS[2];
  const tier = novaTier(novaGroup);

  const html = `
  <div class="section fade-in" data-layer="8">
    <div class="section-head">
      <span class="section-eyebrow">08 — Output layer</span>
      <h2 class="section-title">Final report</h2>
    </div>

    <div class="panel">
      <div class="divider-label" style="margin-top:0;">Food / product details</div>
      <h3 class="serif" style="font-size:19px;margin:0 0 4px;">${escapeHtml(product.name)}</h3>
      <p class="small muted" style="margin:0 0 12px;">${product.brand ? escapeHtml(product.brand) + " · " : ""}${product.category === "dish" ? "Identified meal" : "Packaged product"} · source: <span class="mono">${escapeHtml(product.source || "unknown")}</span>${product.confidence ? ` · confidence ${(product.confidence * 100).toFixed(0)}%` : ""}</p>
      <div class="legend-strip">
        <span>Serving size: ${product.servingGrams || 100}g</span>
      </div>
    </div>

    <div class="grid2" style="margin-top:14px;">
      <div class="panel">
        <div class="divider-label" style="margin-top:0;">Ingredients (normalized)</div>
        <div style="max-height:220px;overflow-y:auto;">
          ${ingredientsList.length ? mappedIngredients.map(m => `
            <div style="padding:7px 0;border-top:1px solid var(--hairline);font-size:13px;" class="ing-row">
              <span>${escapeHtml(m.raw)}</span>
              ${m.standardized ? `<span class="small muted" style="display:block;margin-top:2px;">→ ${escapeHtml(m.standardized)}</span>` : ""}
            </div>
          `).join("") : `<p class="small muted">No detailed ingredient list available — nutrition estimated from food category.</p>`}
        </div>
      </div>

      <div class="panel">
        <div class="divider-label" style="margin-top:0;">Nutrition profile (per 100g)</div>
        <table class="nutri-table">
          <tr><td>Energy</td><td>${round1(nutrition.energy_kcal)} kcal</td></tr>
          <tr><td>Total sugars</td><td>${round1(nutrition.sugars_g)} g</td></tr>
          <tr><td>Saturated fat</td><td>${round1(nutrition.saturated_fat_g)} g</td></tr>
          <tr><td>Sodium</td><td>${round1(nutrition.sodium_mg)} mg</td></tr>
          <tr><td>Fiber</td><td>${round1(nutrition.fiber_g)} g</td></tr>
          <tr><td>Protein</td><td>${round1(nutrition.protein_g)} g</td></tr>
          <tr><td>Fruit / veg / nuts / legumes</td><td>${round1(nutrition.fvn_percent || 0)}%</td></tr>
        </table>
      </div>
    </div>

    <!-- LAYER 4: scoring -->
    <div class="grid2" style="margin-top:14px;">
      <div class="panel">
        <div class="divider-label" style="margin-top:0;">Nutri-Score</div>
        <div class="nutriscore-row">
          ${NUTRI_ORDER.map(letter => `<div class="ns-letter ns-${letter} ${letter === nutriScore.grade ? "current" : ""}">${letter}</div>`).join("")}
        </div>
        <p class="small muted">Net score ${nutriScore.netScore} &nbsp;(negative points ${nutriScore.negPts} − positive points ${nutriScore.posPts})</p>
      </div>

      <div class="panel">
        <div class="divider-label" style="margin-top:0;">Processing level — NOVA</div>
        <div class="nova-row">
          <div class="nova-card ${tier === "unprocessed" ? "current" : ""}"><div class="n-icon">🌿</div><div class="n-label">Unprocessed /<br>Minimal</div></div>
          <div class="nova-card ${tier === "processed" ? "current" : ""}"><div class="n-icon">⚙️</div><div class="n-label">Processed<br>(Group 2–3)</div></div>
          <div class="nova-card ${tier === "ultra" ? "current" : ""}"><div class="n-icon">🏭</div><div class="n-label">Ultra-<br>Processed</div></div>
        </div>
        <p class="small muted" style="margin-top:10px;">${novaInfo.label} (${novaInfo.short})</p>
      </div>
    </div>

    <!-- LAYER 5: risk analysis -->
    <div class="panel" style="margin-top:14px;">
      <div class="divider-label" style="margin-top:0;">Health risk analysis</div>
      ${riskAnalysis.risks.length === 0
        ? `<p class="small" style="color:var(--green);font-weight:600;">No risk factors flagged against your current profile.</p>`
        : riskAnalysis.risks.map(r => `
          <div class="risk-row">
            <span class="risk-level ${r.level}">${r.level}</span>
            <div class="risk-text">
              <span><b>${escapeHtml(r.category)}:</b> ${escapeHtml(r.message)}</span>
              <span class="risk-source">Source: ${escapeHtml(r.source)}</span>
            </div>
          </div>
        `).join("")}
    </div>

    <!-- LAYER 6: AI agent -->
    <div style="margin-top:14px;">
      <div class="agent-box">
        <span class="agent-tag">AI Health Agent</span>
        ${agentText.split(/\n+/).filter(Boolean).map(p => `<p>${escapeHtml(p)}</p>`).join("")}
      </div>
    </div>

    <!-- LAYER 7: Recommendation -->
    <div style="margin-top:14px;">
      <div class="rec-banner ${recommendation.bucket}">
        <div class="rec-icon">${recIconFor(recommendation.bucket)}</div>
        <div>
          <p class="rec-label">${recommendation.label}</p>
          <p class="rec-sub">${recommendation.sub}</p>
        </div>
      </div>
    </div>

    <div class="btn-row">
      <button class="btn outline" id="btn-rescan">Scan another item</button>
    </div>
  </div>
  `;

  const resultsEl = document.getElementById("results");
  resultsEl.innerHTML = html;
  resultsEl.classList.remove("hidden");
  if (typeof resultsEl.scrollIntoView === "function") resultsEl.scrollIntoView({ behavior: "smooth", block: "start" });

  document.getElementById("btn-rescan").addEventListener("click", () => {
    document.getElementById("sec-trace").classList.add("hidden");
    resultsEl.classList.add("hidden");
    resultsEl.innerHTML = "";
    setRailActive(1);
    const sec1 = document.getElementById("sec-1");
    if (typeof sec1.scrollIntoView === "function") sec1.scrollIntoView({ behavior: "smooth" });
  });
}

function recIconFor(bucket) {
  return { safe: "✓", occasional: "△", limit: "⛔", avoid: "✕" }[bucket] || "•";
}
function round1(n) {
  if (n === undefined || n === null || isNaN(n)) return "0";
  return Math.round(n * 10) / 10;
}
function escapeHtml(str) {
  if (str === undefined || str === null) return "";
  return String(str).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
