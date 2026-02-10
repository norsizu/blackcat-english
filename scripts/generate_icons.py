
import os
import urllib.request
import urllib.error
import json
import base64
import time

# --- CONFIGURATION ---
API_KEY = "AIzaSyBywCi-JvUdfLBPS4q9cTYrouW5TLZeuyY"
MODEL = "gemini-3-pro-image-preview"
API_URL = f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent?key={API_KEY}"

OUTPUT_DIR = "pic/new_assets"
os.makedirs(OUTPUT_DIR, exist_ok=True)

# --- STYLE A: Ultra Minimalist Kawaii ---
CAT_STYLE = """
A cute black cat mascot character.
Style: Ultra minimalist kawaii, exactly like Line Friends stickers.
Requirements:
- Solid black silhouette with simple rounded shapes  
- Large round golden/yellow eyes with black pupils
- Very simple curves, almost no details, no outlines
- Chibi/Q-version proportions (big head, tiny body)
- Pure solid colors, NO gradients, NO shading
- Plain solid light mint green background (#B8E5D1)
- Flat 2D vector style, sticker-like appearance
- Tiny stubby limbs, no fingers
- Small cute tail
"""

# --- Missing mascot #21 ---
MASCOT_21_PROMPT = "wearing a tiny superhero cape, flying pose with one paw forward, heroic determined expression"

# --- NEW: Mascot-themed Icons (black cat interacting with items) ---
# Instead of boring flat icons, each icon features the cute black cat!
MASCOT_ICONS = {
    "icon_book": "holding and reading a big colorful book, curious eyes peeking over the top",
    "icon_homework": "holding a clipboard checklist, looking focused and determined",
    "icon_vocabulary": "surrounded by floating ABC letters, excited expression, learning mode",
    "icon_listening": "wearing oversized cute headphones, eyes closed, enjoying music",
    "icon_speaking": "speaking into a tiny microphone, mouth open wide, singing",
    "icon_writing": "holding a giant pencil, ready to write, concentrated face",
    "icon_matching": "playing with colorful puzzle pieces, happy expression",
    "icon_thinking": "paw on chin, floating question marks and lightbulbs around head",
    "icon_success": "holding a golden trophy, super proud, sparkles around",
    "icon_streak": "running fast with fire trail behind, energetic motion lines",
    "icon_star": "hugging a big golden star, sparkly happy eyes"
}

def generate_image(prompt, filename, is_mascot_icon=False):
    if is_mascot_icon:
        full_prompt = f"{CAT_STYLE}\nAction: The cute black cat is {prompt}"
    else:
        full_prompt = f"{CAT_STYLE}\nAction: {prompt}"
    
    print(f"Generating {os.path.basename(filename)}...", end=" ", flush=True)
    
    payload = {
        "contents": [{"parts": [{"text": full_prompt}]}],
        "generationConfig": {
            "responseModalities": ["IMAGE"],
            "imageConfig": {
                "imageSize": "1K",
                "aspectRatio": "1:1"
            }
        }
    }
    
    data = json.dumps(payload).encode('utf-8')
    req = urllib.request.Request(API_URL, data=data, headers={
        'Content-Type': 'application/json'
    })
    
    try:
        with urllib.request.urlopen(req, timeout=120) as response:
            result = json.loads(response.read().decode('utf-8'))
        
        if "candidates" not in result:
            print(f"✗ Error: {result.get('error', {}).get('message', 'Unknown')}")
            return False

        parts = result["candidates"][0]["content"]["parts"]
        
        for part in parts:
            if "inlineData" in part:
                if part["inlineData"]["mimeType"].startswith("image/"):
                    img_bytes = base64.b64decode(part["inlineData"]["data"])
                    with open(filename, "wb") as f:
                        f.write(img_bytes)
                    print("✓")
                    return True
        
        print("✗ No image")
        return False

    except Exception as e:
        print(f"✗ {e}")
        return False

def main():
    print("=" * 50)
    print("Regenerating #21 + Mascot-themed Icons")
    print("=" * 50)
    
    # 1. Regenerate mascot #21
    print("\n[1/2] Regenerating mascot 21...")
    filename = os.path.join(OUTPUT_DIR, "21.png")
    generate_image(MASCOT_21_PROMPT, filename)
    time.sleep(1)
    
    # 2. Generate mascot-themed icons
    print("\n[2/2] Generating mascot-themed icons...")
    for name, prompt in MASCOT_ICONS.items():
        filename = os.path.join(OUTPUT_DIR, f"{name}.png")
        if os.path.exists(filename):
            print(f"⏭ {name}.png exists")
            continue
        generate_image(prompt, filename, is_mascot_icon=True)
        time.sleep(1)

    print("\n" + "=" * 50)
    print("✅ Complete!")
    print("=" * 50)

if __name__ == "__main__":
    main()
