
import os
import urllib.request
import urllib.error
import json
import base64
import time
import sys

# --- CONFIGURATION ---
API_KEY = "AIzaSyBywCi-JvUdfLBPS4q9cTYrouW5TLZeuyY"
MODEL = "gemini-3-pro-image-preview"
API_URL = f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent?key={API_KEY}"

OUTPUT_DIR = "pic/new_assets"
os.makedirs(OUTPUT_DIR, exist_ok=True)

# --- STYLE A: Ultra Minimalist Kawaii (Line Friends style) ---
COMMON_STYLE = """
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
- No accessories unless specified in action
- Tiny stubby limbs, no fingers
- Small cute tail
"""

# --- 23 MASCOT EXPRESSIONS/ACTIONS ---
MASCOT_PROMPTS = {
    "01": "waving hello with one paw raised, friendly smile",
    "02": "jumping with joy, arms up, celebrating with sparkles",
    "03": "reading a small book, focused curious eyes",
    "04": "holding a pencil, ready to write, determined look",
    "05": "cheering pose, energetic, excited expression",
    "06": "wearing headphones, eyes closed, enjoying music",
    "07": "speaking into a microphone, mouth open",
    "08": "running fast, motion lines, excited",
    "09": "sleeping peacefully, curled up, Zzz",
    "10": "thinking pose, paw on chin, question mark above",
    "11": "confused face, sweat drop, dizzy eyes",
    "12": "giving thumbs up, winking, approval gesture",
    "13": "holding a golden star, proud sparkly eyes",
    "14": "hugging a heart, blushing",
    "15": "surprised expression, wide eyes, exclamation mark",
    "16": "meditating, peaceful closed eyes, zen pose",
    "17": "eating a fish, happy munching",
    "18": "looking through magnifying glass, detective mode",
    "19": "lightbulb moment, idea pose, sparkle",
    "20": "wearing tiny wizard hat, magical stars",
    "21": "wearing superhero cape, heroic pose",
    "22": "high-five gesture, paw up",
    "23": "waving goodbye, looking over shoulder"
}

# --- UI ICONS (minimalist flat style) ---
ICON_PROMPTS = {
    "icon_book": "open book, simple flat icon, pastel colors, minimal",
    "icon_homework": "clipboard with checklist, simple flat icon, minimal",
    "icon_vocabulary": "lightning bolt, yellow orange, simple flat icon",
    "icon_headphones": "headphones with music notes, simple flat icon",
    "icon_pencil": "pencil writing, simple flat icon, minimal",
    "icon_speech": "speech bubble, simple flat icon, minimal",
    "icon_puzzle": "puzzle pieces, simple flat icon, colorful",
    "icon_calendar": "calendar page, simple flat icon, minimal",
    "icon_fire": "flame fire, orange red, simple flat icon",
    "icon_clock": "clock face, simple flat icon, minimal",
    "icon_target": "target bullseye, simple flat icon, colorful"
}

def generate_image(prompt, filename, is_icon=False):
    if is_icon:
        full_prompt = f"Minimalist flat vector icon. {prompt}. Plain white background, no text."
    else:
        full_prompt = f"{COMMON_STYLE}\nAction: {prompt}"
    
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

    except urllib.error.HTTPError as e:
        print(f"✗ HTTP {e.code}")
        return False
    except Exception as e:
        print(f"✗ {e}")
        return False

def main():
    print("=" * 50)
    print("Generating 23 Mascot Images (Style A)")
    print("=" * 50)
    
    success_count = 0
    
    for i in range(1, 24):
        key_str = f"{i:02d}"
        prompt = MASCOT_PROMPTS.get(key_str, MASCOT_PROMPTS["01"])
        filename = os.path.join(OUTPUT_DIR, f"{key_str}.png")
        
        if os.path.exists(filename):
            print(f"⏭ {key_str}.png exists, skipping")
            success_count += 1
            continue
            
        if generate_image(prompt, filename):
            success_count += 1
            time.sleep(1)
        else:
            time.sleep(3)

    print("\n" + "=" * 50)
    print("Generating UI Icons")
    print("=" * 50)
    
    for name, prompt in ICON_PROMPTS.items():
        filename = os.path.join(OUTPUT_DIR, f"{name}.png")
        
        if os.path.exists(filename):
            print(f"⏭ {name}.png exists, skipping")
            continue
            
        if generate_image(prompt, filename, is_icon=True):
            time.sleep(1)
        else:
            time.sleep(3)

    print("\n" + "=" * 50)
    print(f"✅ Complete! {success_count}/23 mascots generated")
    print("=" * 50)

if __name__ == "__main__":
    main()
