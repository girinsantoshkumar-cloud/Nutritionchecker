// ============================================================
// PROJECT PARADOX — SCORING ENGINES
// Layer 4: Nutri-Score (2023 algorithm, general foods) + NOVA
// Layer 5: Rule-based Health Risk Engine (WHO / ICMR-NIN / ADA / KDIGO / AHA)
// ============================================================

// ---------- NUTRI-SCORE (simplified general-food algorithm) ----------
// Negative points: energy, sugars, saturated fat, sodium
// Positive points: fiber, protein, fruit/veg/nuts/legumes (FVN) %

function pointsEnergy(kcal) {
  const kj = kcal * 4.184;
  const thresholds = [335, 670, 1005, 1340, 1675, 2010, 2345, 2680, 3015, 3350];
  for (let i = 0; i < thresholds.length; i++) if (kj <= thresholds[i]) return i;
  return 10;
}
function pointsSugar(g) {
  const t = [4.5, 9, 13.5, 18, 22.5, 27, 31, 36, 40, 45];
  for (let i = 0; i < t.length; i++) if (g <= t[i]) return i;
  return 10;
}
function pointsSatFat(g) {
  const t = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  for (let i = 0; i < t.length; i++) if (g <= t[i]) return i;
  return 10;
}
function pointsSodium(mg) {
  const t = [90, 180, 270, 360, 450, 540, 630, 720, 810, 900];
  for (let i = 0; i < t.length; i++) if (mg <= t[i]) return i;
  return 10;
}
function pointsFiber(g) {
  const t = [0.9, 1.9, 2.8, 3.7, 4.7];
  for (let i = 0; i < t.length; i++) if (g <= t[i]) return i;
  return 5;
}
function pointsProtein(g) {
  const t = [1.6, 3.2, 4.8, 6.4, 8.0];
  for (let i = 0; i < t.length; i++) if (g <= t[i]) return i;
  return 5;
}
function pointsFVN(percent) {
  if (percent <= 40) return 0;
  if (percent <= 60) return 1;
  if (percent <= 80) return 2;
  return 5;
}

function calculateNutriScore(n) {
  const negPts = pointsEnergy(n.energy_kcal) + pointsSugar(n.sugars_g) + pointsSatFat(n.saturated_fat_g) + pointsSodium(n.sodium_mg);
  const fvnPts = pointsFVN(n.fvn_percent || 0);
  let posPts = fvnPts + pointsFiber(n.fiber_g);
  // protein only counts if negative points < 11, or FVN points = 5
  if (negPts < 11 || fvnPts === 5) posPts += pointsProtein(n.protein_g);
  const netScore = negPts - posPts;

  let grade;
  if (netScore <= -1) grade = "A";
  else if (netScore <= 2) grade = "B";
  else if (netScore <= 10) grade = "C";
  else if (netScore <= 18) grade = "D";
  else grade = "E";

  return { negPts, posPts, netScore, grade };
}

const NOVA_LABELS = {
  1: { label: "Unprocessed / Minimally Processed", short: "Group 1" },
  2: { label: "Processed Culinary Ingredients", short: "Group 2" },
  3: { label: "Processed", short: "Group 2–3" },
  4: { label: "Ultra-Processed", short: "Group 4" }
};

function novaTier(group) {
  if (group <= 1) return "unprocessed";
  if (group <= 3) return "processed";
  return "ultra";
}

// ---------- RULE-BASED HEALTH RISK ENGINE ----------
// Thresholds adapted from WHO guidelines, ICMR-NIN dietary guidelines for Indians,
// ADA (diabetes), KDIGO (kidney), AHA (heart health)

function analyzeHealthRisk(nutrition, novaGroup, userProfile) {
  const risks = [];
  const conditions = userProfile.conditions || [];
  const allergies = (userProfile.allergies || []).map(a => a.toLowerCase());
  const ingredientsText = (userProfile._ingredientsText || "").toLowerCase();

  // --- Allergen detection ---
  const allergenMap = {
    "peanut": ["peanut", "groundnut"],
    "milk": ["milk", "dairy", "curd", "paneer", "cheese", "lactose"],
    "gluten": ["wheat", "maida", "gluten", "barley"],
    "soy": ["soy", "soya"],
    "egg": ["egg"],
    "tree nut": ["cashew", "almond", "walnut", "pistachio"],
    "shellfish": ["shrimp", "prawn", "crab", "shellfish"]
  };
  allergies.forEach(allergy => {
    const keys = allergenMap[allergy] || [allergy];
    const found = keys.some(k => ingredientsText.includes(k));
    if (found) {
      risks.push({
        level: "high",
        category: "Allergen",
        message: `Contains or likely contains ${allergy} — flagged from ingredient list.`,
        source: "Allergen Database"
      });
    }
  });

  // --- Diabetes (ADA-aligned: sugar & glycemic load proxy) ---
  if (conditions.includes("diabetes")) {
    if (nutrition.sugars_g >= 22.5) {
      risks.push({ level: "high", category: "Diabetes", message: `High sugar content (${nutrition.sugars_g}g/100g) — exceeds ADA-aligned threshold of 22.5g/100g for a high-sugar product.`, source: "ADA Guidelines" });
    } else if (nutrition.sugars_g >= 5) {
      risks.push({ level: "moderate", category: "Diabetes", message: `Moderate sugar content (${nutrition.sugars_g}g/100g) — monitor portion size.`, source: "ADA Guidelines" });
    }
    if (novaGroup >= 4) {
      risks.push({ level: "moderate", category: "Diabetes", message: "Ultra-processed foods are linked to faster blood glucose spikes — refined carbohydrates lack fiber to slow absorption.", source: "ADA Guidelines" });
    }
  }

  // --- Hypertension (WHO/AHA-aligned: sodium) ---
  if (conditions.includes("hypertension")) {
    if (nutrition.sodium_mg >= 600) {
      risks.push({ level: "high", category: "Hypertension", message: `High sodium content (${nutrition.sodium_mg}mg/100g) — WHO recommends under 2000mg sodium per day total; this exceeds the 'high sodium' food threshold of 600mg/100g.`, source: "WHO Guidelines" });
    } else if (nutrition.sodium_mg >= 300) {
      risks.push({ level: "moderate", category: "Hypertension", message: `Moderate sodium content (${nutrition.sodium_mg}mg/100g).`, source: "WHO Guidelines" });
    }
  }

  // --- Heart health (AHA-aligned: saturated fat) ---
  if (conditions.includes("heart")) {
    if (nutrition.saturated_fat_g >= 5) {
      risks.push({ level: "high", category: "Heart Health", message: `High saturated fat (${nutrition.saturated_fat_g}g/100g) — AHA recommends limiting saturated fat to under 6% of total daily calories.`, source: "AHA Guidelines" });
    } else if (nutrition.saturated_fat_g >= 1.5) {
      risks.push({ level: "moderate", category: "Heart Health", message: `Moderate saturated fat (${nutrition.saturated_fat_g}g/100g).`, source: "AHA Guidelines" });
    }
  }

  // --- Kidney disease (KDIGO-aligned: sodium + protein) ---
  if (conditions.includes("ckd")) {
    if (nutrition.sodium_mg >= 400) {
      risks.push({ level: "high", category: "Kidney Disease", message: `Sodium content (${nutrition.sodium_mg}mg/100g) is high for CKD patients — KDIGO recommends strict sodium restriction.`, source: "KDIGO Guidelines" });
    }
    if (nutrition.protein_g >= 15) {
      risks.push({ level: "moderate", category: "Kidney Disease", message: `Higher protein content (${nutrition.protein_g}g/100g) — CKD patients (especially pre-dialysis) often need restricted protein intake; consult your nephrologist on limits.`, source: "KDIGO Guidelines" });
    }
  }

  // --- Thyroid (general note on processed/soy/goitrogen-heavy items) ---
  if (conditions.includes("thyroid")) {
    if (ingredientsText.includes("soy") || ingredientsText.includes("soya")) {
      risks.push({ level: "moderate", category: "Thyroid", message: "Contains soy — soy can interfere with thyroid hormone medication absorption if consumed too close to dosing.", source: "General Clinical Guidance" });
    }
  }

  // --- General NOVA-based warning regardless of condition ---
  if (novaGroup >= 4 && conditions.length === 0) {
    risks.push({ level: "low", category: "General", message: "Ultra-processed food — generally best consumed occasionally rather than as a dietary staple.", source: "WHO Guidelines" });
  }

  // Sort by severity
  const order = { high: 0, moderate: 1, low: 2 };
  risks.sort((a, b) => order[a.level] - order[b.level]);

  // Overall risk = highest individual risk found, else "safe"
  let overall = "safe";
  if (risks.some(r => r.level === "high")) overall = "high";
  else if (risks.some(r => r.level === "moderate")) overall = "moderate";
  else if (risks.length > 0) overall = "low";

  return { risks, overall };
}

// ---------- RECOMMENDATION ENGINE (Layer 7) ----------
function generateRecommendation(nutriGrade, novaGroup, riskLevel) {
  // Combine Nutri-Score grade + NOVA tier + risk level into one of 4 buckets
  const gradeScore = { A: 1, B: 2, C: 3, D: 4, E: 5 }[nutriGrade] || 3;
  let bucket;

  if (riskLevel === "high") bucket = "avoid";
  else if (riskLevel === "moderate" && (gradeScore >= 4 || novaGroup >= 4)) bucket = "limit";
  else if (gradeScore <= 2 && novaGroup <= 2) bucket = "safe";
  else if (gradeScore <= 3 && novaGroup <= 3 && riskLevel !== "moderate") bucket = "occasional";
  else if (gradeScore >= 4 || novaGroup >= 4) bucket = "limit";
  else bucket = "occasional";

  const copy = {
    safe: { label: "Safe to Eat", sub: "Good choice", icon: "check" },
    occasional: { label: "Eat Occasionally", sub: "Moderate intake", icon: "alert-triangle" },
    limit: { label: "Limit Consumption", sub: "High in some nutrients", icon: "alert-octagon" },
    avoid: { label: "Avoid", sub: "Not recommended", icon: "x" }
  };
  return { bucket, ...copy[bucket] };
}
