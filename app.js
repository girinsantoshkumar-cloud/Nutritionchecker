const BACKEND_URL = "http://localhost:8000";

const state = {
  mode: "packaged",
  pkgFile: null,
  dishImageBase64: null,
  profile: { conditions: [], allergies: [] }
};

document.getElementById("session-id").textContent = "PX-" + Math.floor(Math.random() * 900000 + 100000);

document.querySelectorAll(".tab").forEach(tab => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
    tab.classList.add("active");
    state.mode = tab.dataset.mode;
    document.getElementById("mode-packaged").classList.toggle("hidden", state.mode !== "packaged");
    document.getElementById("mode-dish").classList.toggle("hidden", state.mode !== "dish");
  });
});

document.querySelectorAll("#conditions-row .chip").forEach(chip => {
  chip.addEventListener("click", () => {
    chip.classList.toggle("selected");
    const val = chip.dataset.val;
    const idx = state.profile.conditions.indexOf(val);
    if (chip.classList.contains("selected") && idx === -1) state.profile.conditions.push(val);
    if (!chip.classList.contains("selected") && idx !== -1) state.profile.conditions.splice(idx, 1);
  });
});

document.querySelectorAll(".sample-barcode").forEach(a => {
  a.addEventListener("click", e => {
    e.preventDefault();
    document.getElementById("barcode-input").value = a.dataset.code;
    state.pkgFile = null;
  });
});
document.querySelectorAll(".sample-dish").forEach(a => {
  a.addEventListener("click", e => {
    e.preventDefault();
    state.sampleDish = a.dataset.dish;
    document.getElementById("dish-capture-box").innerHTML =
      `<div class="capture-icon">◎</div><p class="small muted" style="margin:0;">Sample selected: <b>${a.dataset.dish}</b></p>`;
  });
});

function wireCaptureBox(boxId, fileId, onLoaded) {
  const box = document.getElementById(boxId);
  const file = document.getElementById(fileId);
  box.addEventListener("click", () => file.click());
  file.addEventListener("change", () => {
    const f = file.files[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = e => {
      box.classList.add("has-image");
      box.innerHTML = `<img src="${e.target.result}" alt="uploaded">`;
      onLoaded(f, e.target.result);
    };
    reader.readAsDataURL(f);
  });
}


wireCaptureBox("pkg-capture-box", "pkg-file", (file, dataUrl) => {
  state.pkgFile = file;
  state.pkgImageBase64 = dataUrl;
});

wireCaptureBox("dish-capture-box", "dish-file", (file, dataUrl) => {
  state.dishImageBase64 = dataUrl;
  state.dishFile = file;
  state.sampleDish = null;
});


function readProfile() {
  state.profile.age    = document.getElementById("p-age").value || null;
  state.profile.gender = document.getElementById("p-gender").value;
  state.profile.diet   = document.getElementById("p-diet").value;
  const allergyRaw = document.getElementById("p-allergies").value || "";
  state.profile.allergies = allergyRaw.split(",").map(s => s.trim()).filter(Boolean);
  return state.profile;
}

function showError(msg) {
  const box = document.getElementById("input-error");
  box.className = "error-box fade-in";
  box.innerHTML = `<b>Couldn't process that input.</b> ${msg}`;
}
function clearError() {
  const box = document.getElementById("input-error");
  box.className = "hidden";
  box.innerHTML = "";
}

//Api call backend
async function callBackendOcr(file) {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${BACKEND_URL}/ocr`, { method: "POST", body: form });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error("OCR backend error: " + (err.error || res.status));
  }
  return res.json();
}

async function callBackendAgent(context) {
  const res = await fetch(`${BACKEND_URL}/agent`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(context)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error("Agent backend error: " + (err.error || res.status));
  }
  return res.json();  // { agent_text: "..." }
}

function base64FromDataUrl(dataUrl) { return dataUrl.split(",")[1]; }
function mediaTypeFromDataUrl(dataUrl) {
  const m = dataUrl.match(/^data:(image\/[a-zA-Z]+);base64,/);
  return m ? m[1] : "image/jpeg";
}

function extractJson(text) {
  let cleaned = text.replace(/```json|```/g, "").trim();
  const start = cleaned.indexOf("{");
  const end   = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1) throw new Error("No JSON found in response");
  return JSON.parse(cleaned.slice(start, end + 1));
}


let traceLines = [];
function traceReset() {
  traceLines = [];
  document.getElementById("trace-log").innerHTML = "";
  document.getElementById("sec-trace").classList.remove("hidden");
}
function traceAdd(label) {
  const line = document.createElement("div");
  line.className = "trace-line live";
  line.innerHTML = `<span class="dot"></span><span>${label}</span>`;
  document.getElementById("trace-log").appendChild(line);
  if (typeof line.scrollIntoView === "function") line.scrollIntoView({ behavior: "smooth", block: "nearest" });
  return line;
}
function traceDone(line, suffix) {
  line.classList.remove("live");
  line.classList.add("done");
  if (suffix) line.querySelector("span:last-child").innerHTML += ` <span class="muted">— ${suffix}</span>`;
}
function setRailActive(n) {
  document.querySelectorAll(".rail-item").forEach(item => {
    const layer = parseInt(item.dataset.layer);
    item.classList.toggle("active", layer === n);
    item.classList.toggle("done", layer < n);
  });
  document.getElementById("layers-active").textContent = Math.min(n, 8) + " / 8";
}

function delay(ms) { return new Promise(r => setTimeout(r, ms)); }

document.getElementById("btn-scan-packaged").addEventListener("click", async () => {
  clearError();
  const barcode = document.getElementById("barcode-input").value.trim();

  if (!barcode && !state.pkgFile) {
    showError("Enter a barcode number OR upload a packaging photo to scan via OCR.");
    return;
  }

  readProfile();
  document.getElementById("results").classList.add("hidden");
  document.getElementById("results").innerHTML = "";
  traceReset();
  setRailActive(1);

  try {
    let product = null;

  
    if (barcode) {
      const l1 = traceAdd("Scanning barcode " + barcode + "…");
      await delay(300);
      traceDone(l1, "barcode read");

      const l2 = traceAdd("Querying Open Food Facts API…");
      product = await fetchFromOpenFoodFacts(barcode);
      if (product) {
        traceDone(l2, "live match found");
        document.getElementById("db-status").textContent = "Database: Open Food Facts (live)";
      } else if (LOCAL_PRODUCTS[barcode]) {
        traceDone(l2, "no live match — using local fallback");
        product = normalizeLocalProduct(LOCAL_PRODUCTS[barcode]);
      } else {
        traceDone(l2, "no match found");
      }
    }

    if (!product && state.pkgFile) {
      const l3 = traceAdd("Sending label photo to backend OCR (pytesseract + Gemini)…");
      try {
        product = await callBackendOcr(state.pkgFile);
        traceDone(l3, `"${product.name}" parsed via OCR`);
        document.getElementById("db-status").textContent = "Source: pytesseract + Gemini Flash (backend)";
      } catch (e) {
        traceDone(l3, "OCR failed: " + e.message);
        showError(e.message + " — Is the backend running? Run: uvicorn main:app --reload");
        return;
      }
    }

    if (!product) {
      showError("We couldn't find that barcode. Try one of the sample barcodes or upload a packaging photo.");
      return;
    }

    await runPipelineForProduct(product);
  } catch (err) {
    console.error(err);
    traceAdd("Error: " + err.message);
    showError(err.message);
  }
});


document.getElementById("btn-scan-dish").addEventListener("click", async () => {
  clearError();
  if (!state.dishImageBase64 && !state.sampleDish) {
    showError("Upload a photo of your meal, or pick a sample dish.");
    return;
  }
  readProfile();
  document.getElementById("results").classList.add("hidden");
  document.getElementById("results").innerHTML = "";
  traceReset();
  setRailActive(1);

  try {
    let dish = null;

    if (state.dishImageBase64) {
      const l1 = traceAdd("Sending dish photo to backend for Gemini Vision identification…");
      try {
      
        const context = {
          mode: "dish_vision",
          imageBase64: base64FromDataUrl(state.dishImageBase64),
          mimeType: mediaTypeFromDataUrl(state.dishImageBase64)
        };
        const result = await callBackendAgent(context);
        if (result.dish) {
          dish = result.dish;
          traceDone(l1, `identified as "${dish.name}"`);
        } else {
          traceDone(l1, "identification failed");
        }
      } catch (e) {
        traceDone(l1, "vision failed: " + e.message);
      }
    }


    if (!dish && state.sampleDish) {
      const l1 = traceAdd("Using sample dish: " + state.sampleDish + "…");
      await delay(300);
      const key = state.sampleDish;
      const d = LOCAL_DISHES[key];
      dish = {
        name: d.name, ingredients: d.ingredients, confidence: 0.95,
        servingGrams: d.typical_serving_g, nutrition_per_100g: d.nutrition_per_100g,
        nova_group: d.nova_group, category: "dish", source: "local"
      };
      traceDone(l1, "loaded");
    }

    if (!dish) {
      showError("We couldn't identify the food. Try a clearer photo or pick a sample dish.");
      return;
    }

    await runPipelineForProduct(dish);
  } catch (err) {
    console.error(err);
    traceAdd("Error: " + err.message);
    showError(err.message);
  }
});


async function fetchFromOpenFoodFacts(barcode) {
  try {
    const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${barcode}.json`);
    if (!res.ok) return null;
    const data = await res.json();
    if (data.status !== 1 || !data.product) return null;
    const p = data.product;
    const n = p.nutriments || {};
    if (n["energy-kcal_100g"] === undefined && n["energy-kcal"] === undefined) return null;
    return {
      name: p.product_name || p.product_name_en || "Unnamed product",
      brand: p.brands || "Unknown brand",
      category: "packaged",
      ingredients_text: p.ingredients_text || p.ingredients_text_en || "",
      servingGrams: parseInt(p.serving_quantity) || 100,
      nutrition_per_100g: {
        energy_kcal:     Number(n["energy-kcal_100g"] ?? n["energy-kcal"] ?? 0) || 0,
        sugars_g:        Number(n["sugars_100g"] ?? 0) || 0,
        saturated_fat_g: Number(n["saturated-fat_100g"] ?? 0) || 0,
        sodium_mg:       (Number(n["sodium_100g"] ?? 0) || 0) * 1000,
        fiber_g:         Number(n["fiber_100g"] ?? 0) || 0,
        protein_g:       Number(n["proteins_100g"] ?? 0) || 0,
        fvn_percent:     Number(p.fruits_vegetables_nuts_estimate_from_ingredients_100g) || 0
      },
      nova_group: p.nova_group || estimateNovaFromIngredients(p.ingredients_text || ""),
      source: "openfoodfacts"
    };
  } catch (e) { return null; }
}

function normalizeLocalProduct(p) {
  return {
    name: p.name, brand: p.brand, category: "packaged",
    ingredients_text: p.ingredients_text, servingGrams: p.serving_size_g,
    nutrition_per_100g: p.nutrition_per_100g, nova_group: p.nova_group, source: "local"
  };
}

function estimateNovaFromIngredients(text) {
  const t = text.toLowerCase();
  const ultraMarkers = ["e1","e2","e3","e4","e5","e6","flavour","syrup","hydrolyzed","maltodextrin","isolate"];
  if (ultraMarkers.some(m => t.includes(m))) return 4;
  if (t.split(",").length > 6) return 3;
  return 2;
}


async function runPipelineForProduct(product) {

  
  setRailActive(2);
  const l2a = traceAdd("Normalizing ingredient list…");
  await delay(250);
  const ingredientsList = parseIngredientList(product.ingredients_text || (product.ingredients || []).join(", "));
  traceDone(l2a, ingredientsList.length + " ingredients identified");

  const l2b = traceAdd("Mapping to standard chemical / food descriptors…");
  await delay(250);
  const mappedIngredients = ingredientsList.map(ing => ({ raw: ing, standardized: lookupChemicalSynonym(ing) }));
  traceDone(l2b, mappedIngredients.filter(m => m.standardized).length + " mapped");

 
  setRailActive(3);
  const l3 = traceAdd("Building nutrition profile (per 100g)…");
  await delay(300);
  const nutrition = normalizeNutrition(product.nutrition_per_100g);
  traceDone(l3, "profile complete");

  
  setRailActive(4);
  const l4a = traceAdd("Calculating Nutri-Score…");
  await delay(250);
  const nutriScore = calculateNutriScore(nutrition);
  traceDone(l4a, "Grade " + nutriScore.grade);

  const l4b = traceAdd("Classifying NOVA processing level…");
  await delay(200);
  const novaGroup = product.nova_group || 2;
  traceDone(l4b, NOVA_LABELS[novaGroup] ? NOVA_LABELS[novaGroup].label : "Group " + novaGroup);

  
  setRailActive(5);
  const l5 = traceAdd("Running rule-based health risk engine…");
  await delay(350);
  const profile = { ...state.profile, _ingredientsText: product.ingredients_text || (product.ingredients || []).join(", ") };
  const riskAnalysis = analyzeHealthRisk(nutrition, novaGroup, profile);
  traceDone(l5, riskAnalysis.risks.length + " factor(s) flagged — overall: " + riskAnalysis.overall);

  const recommendation = generateRecommendation(nutriScore.grade, novaGroup, riskAnalysis.overall);

  
  setRailActive(6);
  const l6 = traceAdd("Gemini AI Health Agent generating explanation via backend…");
  let agentText = "";
  try {
    const context = {
      product, nutrition, nutriScore, novaGroup, riskAnalysis, recommendation, profile
    };
    const agentResult = await callBackendAgent(context);
    agentText = agentResult.agent_text || "";
    traceDone(l6, "explanation generated by Gemini Flash");
  } catch (e) {
    console.error(e);
    agentText = buildFallbackAgentText(product, nutriScore, novaGroup, riskAnalysis, recommendation);
    traceDone(l6, "fallback used — " + e.message);
  }


  setRailActive(7);
  const l7 = traceAdd("Generating recommendation…");
  await delay(200);
  traceDone(l7, recommendation.label);


  setRailActive(8);
  const l8 = traceAdd("Building final dashboard…");
  await delay(250);
  traceDone(l8, "ready");

  renderDashboard({ product, ingredientsList, mappedIngredients, nutrition, nutriScore, novaGroup, riskAnalysis, recommendation, agentText });
}

function parseIngredientList(text) {
  if (!text) return [];
  return text.split(/,|\(|\)/).map(s => s.trim()).filter(s => s.length > 1 && !/^\d+(\.\d+)?%?$/.test(s));
}

function normalizeNutrition(n) {
  n = n || {};
  const safe = v => (typeof v === "number" && !isNaN(v)) ? v : 0;
  return {
    energy_kcal:     safe(n.energy_kcal),
    sugars_g:        safe(n.sugars_g),
    saturated_fat_g: safe(n.saturated_fat_g),
    sodium_mg:       safe(n.sodium_mg),
    fiber_g:         safe(n.fiber_g),
    protein_g:       safe(n.protein_g),
    fvn_percent:     safe(n.fvn_percent)
  };
}

function buildFallbackAgentText(product, nutriScore, novaGroup, riskAnalysis, recommendation) {
  const novaLabel = NOVA_LABELS[novaGroup] ? NOVA_LABELS[novaGroup].label.toLowerCase() : "processed";
  let text = `${product.name} scores a Nutri-Score of ${nutriScore.grade} and is classified as "${novaLabel}". `;
  if (riskAnalysis.risks.length > 0) {
    text += `Based on your profile, ${riskAnalysis.risks.length} risk factor(s) were flagged, especially around ${riskAnalysis.risks[0].category.toLowerCase()}. `;
  } else {
    text += `No specific risk factors were flagged for your profile. `;
  }
  text += `Overall recommendation: "${recommendation.label}" — ${recommendation.sub.toLowerCase()}.`;
  return text;
}
