import sys
import os
import json
import re
import argparse
import textwrap
import base64
from dotenv import load_dotenv
load_dotenv()

GEMINI_API_KEY =os.environ.get("GCP_API_KEY")
GEMINI_MODEL = "gemini-2.5-flash"



def call_gemini_text(prompt: str, temperature: float = 0.3, max_tokens: int = 1024) -> str:
    """Send a text-only prompt to Gemini and return the response string."""
    import urllib.request
    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{GEMINI_MODEL}:generateContent?key={GEMINI_API_KEY}"
    )
    body = json.dumps({
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"temperature": temperature, "maxOutputTokens": max_tokens}
    }).encode()
    req = urllib.request.Request(url, data=body, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        data = json.loads(resp.read())
    return data["candidates"][0]["content"]["parts"][0]["text"]


def call_gemini_vision(prompt: str, image_path: str, temperature: float = 0.1, max_tokens: int = 1200) -> str:
    """Send an image + text prompt to Gemini Vision and return the response string."""
    import urllib.request
    with open(image_path, "rb") as f:
        img_bytes = f.read()
    img_b64 = base64.b64encode(img_bytes).decode()

    ext = os.path.splitext(image_path)[1].lower()
    mime = {"jpg": "image/jpeg", "jpeg": "image/jpeg", "png": "image/png",
            "webp": "image/webp", "gif": "image/gif"}.get(ext.lstrip("."), "image/jpeg")

    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{GEMINI_MODEL}:generateContent?key={GEMINI_API_KEY}"
    )
    body = json.dumps({
        "contents": [{
            "parts": [
                {"text": prompt},
                {"inline_data": {"mime_type": mime, "data": img_b64}}
            ]
        }],
        "generationConfig": {"temperature": temperature, "maxOutputTokens": max_tokens}
    }).encode()
    req = urllib.request.Request(url, data=body, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        data = json.loads(resp.read())
    return data["candidates"][0]["content"]["parts"][0]["text"]


def extract_json(text: str) -> dict:
    cleaned = re.sub(r"```(?:json)?|```", "", text).strip()
    start = cleaned.find("{")
    end   = cleaned.rfind("}")
    if start == -1 or end == -1:
        raise ValueError(f"No JSON in Gemini response: {text[:300]}")
    return json.loads(cleaned[start:end+1])


def estimate_nova(ingredients_text: str) -> int:
    t = ingredients_text.lower()
    ultra = ["e1", "e2", "e3", "e4", "e5", "e6", "flavour", "syrup",
             "hydrolyzed", "maltodextrin", "isolate", "colour", "color"]
    if any(m in t for m in ultra):
        return 4
    if len(t.split(",")) > 6:
        return 3
    return 2



def run_ocr(image_path: str):
    """
    Send the food label image directly to Gemini Vision.
    Gemini reads AND structures the nutrition info in one step.
    No Tesseract needed.
    """
    prompt = textwrap.dedent("""
        This is a photo of a packaged food product label.
        Read the product name, brand, ingredients list, and nutrition facts table.
        Return ONLY a raw JSON object (no markdown, no explanation) in this exact shape:

        {
          "name": string,
          "brand": string,
          "ingredients_text": string,
          "servingGrams": number,
          "nutrition_per_100g": {
            "energy_kcal": number,
            "sugars_g": number,
            "saturated_fat_g": number,
            "sodium_mg": number,
            "fiber_g": number,
            "protein_g": number,
            "fvn_percent": number
          }
        }

        Rules:
        - If a nutrition value is not visible, estimate it based on the food type and ingredients.
        - sodium_mg: if the label shows grams, multiply by 1000.
        - fvn_percent: estimate % weight that is fruit/vegetable/nut/legume (0 for cookies/biscuits).
        - Return ONLY the JSON object, nothing else.
    """)

    try:
        result = call_gemini_vision(prompt, image_path)
        parsed = extract_json(result)
        parsed["category"] = "packaged"
        parsed["source"] = "gemini-vision-ocr"
        parsed["nova_group"] = estimate_nova(parsed.get("ingredients_text", ""))
        print(json.dumps(parsed, ensure_ascii=False))
    except Exception as e:
        print(json.dumps({"error": f"Gemini Vision OCR failed: {e}"}))
        sys.exit(1)


def run_dish_vision(image_path: str):
    prompt = (
        "Identify the dish or meal in this photo. "
        "Return ONLY a raw JSON object (no markdown) in this exact shape:\n"
        '{"name": string, "ingredients": [string], "confidence": number (0-1), '
        '"servingGrams": number, "nutrition_per_100g": {"energy_kcal": number, '
        '"sugars_g": number, "saturated_fat_g": number, "sodium_mg": number, '
        '"fiber_g": number, "protein_g": number, "fvn_percent": number}, '
        '"nova_group": number (1-4, NOVA classification)}. '
        "Base nutrition estimates on standard USDA FoodData Central values per 100g. "
        "Return ONLY the JSON object."
    )
    try:
        result = call_gemini_vision(prompt, image_path)
        parsed = extract_json(result)
        parsed["category"] = "dish"
        parsed["source"] = "gemini-vision"
        print(json.dumps(parsed, ensure_ascii=False))
    except Exception as e:
        print(json.dumps({"error": f"Gemini Vision dish ID failed: {e}"}))
        sys.exit(1)



def run_agent(context_path: str):
    try:
        with open(context_path, "r", encoding="utf-8") as f:
            ctx = json.load(f)
    except Exception as e:
        print(json.dumps({"error": f"Could not read context file: {e}"}))
        sys.exit(1)

    product        = ctx.get("product", {})
    nutrition      = ctx.get("nutrition", {})
    nutri_score    = ctx.get("nutriScore", {})
    nova_group     = ctx.get("novaGroup", 2)
    risk_analysis  = ctx.get("riskAnalysis", {})
    recommendation = ctx.get("recommendation", {})
    profile        = ctx.get("profile", {})

    nova_labels = {
        1: "Unprocessed / Minimally Processed",
        2: "Processed Culinary Ingredients",
        3: "Processed",
        4: "Ultra-Processed"
    }

    conditions_text = ", ".join(profile.get("conditions", [])) or "none reported"
    allergies_text  = ", ".join(profile.get("allergies", []))  or "none reported"
    risks = risk_analysis.get("risks", [])
    risks_text = "\n".join(
        f"  - [{r['level'].upper()}] {r['category']}: {r['message']}"
        for r in risks
    ) if risks else "  No specific risk factors flagged."

    prompt = textwrap.dedent(f"""
        You are a friendly AI Health Agent in a food-analysis system.
        Write a short, warm, clear explanation (3-5 sentences, 1-2 paragraphs) for the user
        about the food item below, given their health profile.
        Be direct and specific to the actual numbers. Do NOT use markdown, headers, or bullet points.
        Plain prose only.

        Food: {product.get('name', 'Unknown')}{' by ' + product['brand'] if product.get('brand') else ''}
        Nutrition per 100g:
          energy {nutrition.get('energy_kcal', 0)} kcal,
          sugars {nutrition.get('sugars_g', 0)}g,
          saturated fat {nutrition.get('saturated_fat_g', 0)}g,
          sodium {nutrition.get('sodium_mg', 0)}mg,
          fiber {nutrition.get('fiber_g', 0)}g,
          protein {nutrition.get('protein_g', 0)}g
        Nutri-Score: {nutri_score.get('grade', 'C')}
        NOVA processing group: {nova_group} ({nova_labels.get(nova_group, '')})
        User medical conditions: {conditions_text}
        User allergies: {allergies_text}
        Flagged risk factors:
{risks_text}
        System recommendation: {recommendation.get('label', '')}

        Write the explanation now.
    """)

    try:
        text = call_gemini_text(prompt, temperature=0.7, max_tokens=512)
        print(json.dumps({"agent_text": text.strip()}, ensure_ascii=False))
    except Exception as e:
        print(json.dumps({"error": f"Gemini agent failed: {e}"}))
        sys.exit(1)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="NutriCheck OCR + Gemini Agent")
    sub = parser.add_subparsers(dest="mode", required=True)

    ocr_p = sub.add_parser("ocr",   help="Read food label image via Gemini Vision → nutrition JSON")
    ocr_p.add_argument("image",     help="Path to image file")

    dish_p = sub.add_parser("dish", help="Identify dish via Gemini Vision → nutrition JSON")
    dish_p.add_argument("image",    help="Path to dish image file")

    agent_p = sub.add_parser("agent", help="Generate health explanation via Gemini → agent_text JSON")
    agent_p.add_argument("context",   help="Path to context JSON file")

    args = parser.parse_args()

    if args.mode == "ocr":
        run_ocr(args.image)
    elif args.mode == "dish":
        run_dish_vision(args.image)
    elif args.mode == "agent":
        run_agent(args.context)