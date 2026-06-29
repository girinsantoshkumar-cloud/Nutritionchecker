"""
NutriCheck FastAPI Backend
Run:  uvicorn main:app --reload --port 8000
"""

from fastapi import FastAPI, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import tempfile, os, json, subprocess, sys, base64

app = FastAPI(title="NutriCheck Backend")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

OCR_SCRIPT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ocr.py")
PYTHON = sys.executable


@app.get("/")
def root():
    return {"status": "NutriCheck Backend Running", "endpoints": ["/ocr", "/agent"]}


@app.post("/ocr")
async def ocr_endpoint(file: UploadFile = File(...)):
    """Accepts a food label image → runs pytesseract OCR + Gemini → returns nutrition JSON."""
    suffix = os.path.splitext(file.filename or ".jpg")[1] or ".jpg"
    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
        tmp.write(await file.read())
        tmp_path = tmp.name
    try:
        result = subprocess.run(
            [PYTHON, OCR_SCRIPT, "ocr", tmp_path],
            capture_output=True, text=True, timeout=60
        )
        print("RETURN CODE:", result.returncode)
        print("STDOUT:", repr(result.stdout))
        print("STDERR:", repr(result.stderr))
    finally:
        os.remove(tmp_path)

    if result.returncode != 0:
        return JSONResponse(status_code=500, content={"error": result.stderr or "OCR failed"})
    try:
        return json.loads(result.stdout)
    except json.JSONDecodeError:
        return JSONResponse(status_code=500, content={"error": f"Non-JSON output: {result.stdout[:200]}"})


@app.post("/agent")
async def agent_endpoint(context: dict):
    """
    Two modes:
    1. mode == "dish_vision": identify dish from base64 image via Gemini Vision
    2. default: generate health explanation text from nutrition + risk context
    """

    # ── Mode 1: dish vision identification ──────────────────────────────────
    if context.get("mode") == "dish_vision":
        image_b64 = context.get("imageBase64", "")
        mime_type  = context.get("mimeType", "image/jpeg")
        if not image_b64:
            return JSONResponse(status_code=400, content={"error": "No imageBase64 provided"})

        # Write image to temp file and call Gemini via ocr.py vision mode
        suffix = ".jpg" if "jpeg" in mime_type else f".{mime_type.split('/')[-1]}"
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            tmp.write(base64.b64decode(image_b64))
            tmp_path = tmp.name

        try:
            result = subprocess.run(
                [PYTHON, OCR_SCRIPT, "dish", tmp_path],
                capture_output=True, text=True, timeout=60
            )
        finally:
            os.remove(tmp_path)

        if result.returncode != 0:
            return JSONResponse(status_code=500, content={"error": result.stderr or "Vision failed"})
        try:
            dish_data = json.loads(result.stdout)
            return {"dish": dish_data}
        except json.JSONDecodeError:
            return JSONResponse(status_code=500, content={"error": f"Non-JSON: {result.stdout[:200]}"})

    # ── Mode 2: health agent text generation ────────────────────────────────
    with tempfile.NamedTemporaryFile(delete=False, suffix=".json", mode="w", encoding="utf-8") as tmp:
        json.dump(context, tmp)
        tmp_path = tmp.name

    try:
        result = subprocess.run(
            [PYTHON, OCR_SCRIPT, "agent", tmp_path],
            capture_output=True, text=True, timeout=60
        )
    finally:
        os.remove(tmp_path)

    if result.returncode != 0:
        return JSONResponse(status_code=500, content={"error": result.stderr or "Agent failed"})
    try:
        return json.loads(result.stdout)
    except json.JSONDecodeError:
        return JSONResponse(status_code=500, content={"error": f"Non-JSON: {result.stdout[:200]}"})
