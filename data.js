// ============================================================
// PROJECT PARADOX — LOCAL FOOD DATABASE (fallback / offline mode)
// Mirrors fields from Open Food Facts + USDA FoodData Central
// ============================================================

const LOCAL_PRODUCTS = {
  // barcode -> packaged product record
  "8901058851925": {
    barcode: "8901058851925",
    name: "Maggi 2-Minute Noodles, Masala",
    brand: "Nestlé",
    category: "packaged",
    ingredients_text: "Noodles (Refined Wheat Flour (Maida), Edible Vegetable Oil (Palm Oil), Wheat Gluten, Salt, Guar Gum, Mineral (Calcium Carbonate)), Tastemaker (Mixed Spices, Salt, Sugar, Onion Powder, Wheat Flour, Hydrolyzed Groundnut Protein, Dried Garlic, Acidity Regulators, Flavour Enhancer (E635, E627), Vegetable Oil, Spice Extracts, Citric Acid, Colour (E150d), Antioxidant (E319), Dried Vegetables)",
    serving_size_g: 75,
    nutrition_per_100g: {
      energy_kcal: 444, sugars_g: 3.0, saturated_fat_g: 17.0, sodium_mg: 1080, fiber_g: 2.6, protein_g: 9.8, fvn_percent: 2
    },
    nova_group: 4
  },
  "8901030865447": {
    barcode: "8901030865447",
    name: "Lay's Classic Salted Potato Chips",
    brand: "PepsiCo",
    category: "packaged",
    ingredients_text: "Potatoes, Edible Vegetable Oil (Palmolein), Iodized Salt",
    serving_size_g: 52,
    nutrition_per_100g: {
      energy_kcal: 536, sugars_g: 0.6, saturated_fat_g: 6.8, sodium_mg: 650, fiber_g: 4.4, protein_g: 6.6, fvn_percent: 40
    },
    nova_group: 3
  },
  "8901491101047": {
    barcode: "8901491101047",
    name: "Britannia Marie Gold Biscuits",
    brand: "Britannia",
    category: "packaged",
    ingredients_text: "Wheat Flour, Sugar, Edible Vegetable Oil (Palm Oil), Invert Syrup, Raising Agents (E503(ii), E500(ii)), Salt, Milk Solids, Emulsifiers (E322, E472(e)), Artificial Flavouring Substances",
    serving_size_g: 28,
    nutrition_per_100g: {
      energy_kcal: 440, sugars_g: 19.0, saturated_fat_g: 5.0, sodium_mg: 420, fiber_g: 1.8, protein_g: 7.0, fvn_percent: 0
    },
    nova_group: 4
  },
  "5449000000996": {
    barcode: "5449000000996",
    name: "Coca-Cola Original Taste, 330ml",
    brand: "Coca-Cola",
    category: "packaged",
    ingredients_text: "Carbonated Water, Sugar, Colour (Caramel E150d), Acidity Regulator (Phosphoric Acid), Natural Flavouring Substances Including Caffeine",
    serving_size_g: 330,
    nutrition_per_100g: {
      energy_kcal: 42, sugars_g: 10.6, saturated_fat_g: 0, sodium_mg: 4, fiber_g: 0, protein_g: 0, fvn_percent: 0
    },
    nova_group: 4
  },
  "8901725133817": {
    barcode: "8901725133817",
    name: "Amul Masti Dahi (Curd)",
    brand: "Amul",
    category: "packaged",
    ingredients_text: "Toned Milk, Curd Culture",
    serving_size_g: 100,
    nutrition_per_100g: {
      energy_kcal: 67, sugars_g: 4.4, saturated_fat_g: 1.8, sodium_mg: 49, fiber_g: 0, protein_g: 3.5, fvn_percent: 0
    },
    nova_group: 1
  },
  "8906002971127": {
    barcode: "8906002971127",
    name: "24 Mantra Organic Toor Dal (Whole)",
    brand: "24 Mantra Organic",
    category: "packaged",
    ingredients_text: "100% Organic Toor Dal (Pigeon Pea)",
    serving_size_g: 100,
    nutrition_per_100g: {
      energy_kcal: 343, sugars_g: 2.0, saturated_fat_g: 0.5, sodium_mg: 17, fiber_g: 15.0, protein_g: 22.0, fvn_percent: 0
    },
    nova_group: 1
  },
  "8901063151935": {
    barcode: "8901063151935",
    name: "Haldiram's Aloo Bhujia",
    brand: "Haldiram's",
    category: "packaged",
    ingredients_text: "Gram Flour, Edible Vegetable Oil (Palmolein), Potato, Salt, Spices, Asafoetida",
    serving_size_g: 40,
    nutrition_per_100g: {
      energy_kcal: 540, sugars_g: 1.2, saturated_fat_g: 7.0, sodium_mg: 980, fiber_g: 5.0, protein_g: 13.0, fvn_percent: 5
    },
    nova_group: 4
  },
  "8901719101012": {
    barcode: "8901719101012",
    name: "Kellogg's Corn Flakes Original",
    brand: "Kellogg's",
    category: "packaged",
    ingredients_text: "Corn Grits, Sugar, Malt Extract, Salt, Iron, Niacin, Vitamin B6, Vitamin B2, Vitamin B1, Folic Acid, Vitamin D, Vitamin B12",
    serving_size_g: 30,
    nutrition_per_100g: {
      energy_kcal: 378, sugars_g: 9.0, saturated_fat_g: 0.5, sodium_mg: 660, fiber_g: 3.0, protein_g: 7.5, fvn_percent: 0
    },
    nova_group: 4
  }
};

// Dish / meal database — used when a photo is identified as a "dish" rather than packaged item
// Nutrition values approximate USDA FoodData Central style, per typical serving
const LOCAL_DISHES = {
  "idli sambar": {
    name: "Idli Sambar",
    ingredients: ["Idli (fermented rice & urad dal cakes)", "Sambar (toor dal, tamarind, vegetables, spices)", "Coconut chutney"],
    typical_serving_g: 300,
    nutrition_per_100g: {
      energy_kcal: 110, sugars_g: 1.5, saturated_fat_g: 0.8, sodium_mg: 320, fiber_g: 2.8, protein_g: 4.5, fvn_percent: 25
    },
    nova_group: 1
  },
  "chicken biryani": {
    name: "Chicken Biryani",
    ingredients: ["Basmati rice", "Chicken", "Yogurt", "Fried onions", "Ghee/oil", "Whole & ground spices", "Mint, coriander"],
    typical_serving_g: 350,
    nutrition_per_100g: {
      energy_kcal: 195, sugars_g: 1.8, saturated_fat_g: 4.2, sodium_mg: 480, fiber_g: 1.2, protein_g: 9.5, fvn_percent: 10
    },
    nova_group: 2
  },
  "masala dosa": {
    name: "Masala Dosa",
    ingredients: ["Fermented rice & urad dal batter", "Potato masala filling (potato, onion, mustard, turmeric)", "Oil", "Coconut chutney", "Sambar"],
    typical_serving_g: 250,
    nutrition_per_100g: {
      energy_kcal: 168, sugars_g: 1.0, saturated_fat_g: 2.0, sodium_mg: 350, fiber_g: 2.0, protein_g: 3.8, fvn_percent: 18
    },
    nova_group: 2
  },
  "paneer butter masala": {
    name: "Paneer Butter Masala",
    ingredients: ["Paneer (cottage cheese)", "Tomato gravy", "Butter", "Cream", "Cashew paste", "Spices"],
    typical_serving_g: 250,
    nutrition_per_100g: {
      energy_kcal: 230, sugars_g: 4.5, saturated_fat_g: 9.5, sodium_mg: 420, fiber_g: 1.5, protein_g: 8.0, fvn_percent: 12
    },
    nova_group: 2
  },
  "grilled chicken salad": {
    name: "Grilled Chicken Salad",
    ingredients: ["Grilled chicken breast", "Mixed greens", "Tomato", "Cucumber", "Olive oil dressing"],
    typical_serving_g: 300,
    nutrition_per_100g: {
      energy_kcal: 120, sugars_g: 1.8, saturated_fat_g: 1.5, sodium_mg: 220, fiber_g: 2.2, protein_g: 15.0, fvn_percent: 55
    },
    nova_group: 1
  },
  "cheeseburger and fries": {
    name: "Cheeseburger and Fries",
    ingredients: ["Beef patty", "Cheese", "Burger bun", "Lettuce, tomato, onion", "Fried potatoes", "Ketchup/mayo"],
    typical_serving_g: 400,
    nutrition_per_100g: {
      energy_kcal: 280, sugars_g: 3.5, saturated_fat_g: 6.0, sodium_mg: 560, fiber_g: 2.0, protein_g: 11.0, fvn_percent: 8
    },
    nova_group: 4
  },
  "pizza margherita": {
    name: "Pizza Margherita",
    ingredients: ["Wheat flour dough", "Tomato sauce", "Mozzarella cheese", "Basil", "Olive oil"],
    typical_serving_g: 300,
    nutrition_per_100g: {
      energy_kcal: 250, sugars_g: 3.2, saturated_fat_g: 5.5, sodium_mg: 460, fiber_g: 1.8, protein_g: 10.0, fvn_percent: 10
    },
    nova_group: 3
  }
};

// Chemical synonym engine — maps common ingredient names to standardized descriptors
// (Simulates ChEMBL/PubChem/FDA food descriptor lookups)
const CHEMICAL_SYNONYMS = {
  "maida": "refined wheat flour",
  "refined wheat flour": "refined wheat flour",
  "palm oil": "palm oil (saturated fat source)",
  "palmolein": "palm oil (saturated fat source)",
  "e150d": "caramel colour (sulphite ammonia process)",
  "e319": "tertiary butylhydroquinone (TBHQ, synthetic antioxidant)",
  "e635": "disodium 5'-ribonucleotides (flavour enhancer)",
  "e627": "disodium guanylate (flavour enhancer)",
  "e503(ii)": "ammonium carbonate (raising agent)",
  "e500(ii)": "sodium bicarbonate (raising agent)",
  "e472(e)": "diacetyl tartaric acid esters of mono- and diglycerides (emulsifier)",
  "e322": "lecithin (emulsifier)",
  "invert syrup": "invert sugar syrup",
  "hydrolyzed groundnut protein": "hydrolyzed peanut protein (flavour base)",
  "iodized salt": "sodium chloride with potassium iodate"
};

function lookupChemicalSynonym(ingredient) {
  const key = ingredient.trim().toLowerCase();
  return CHEMICAL_SYNONYMS[key] || null;
}
