#!/usr/bin/env python3
"""Generate badge and series icon images using Gemini API"""

import os
import json
import base64
import urllib.request
import urllib.error
import time

# --- CONFIGURATION (same as generate_assets.py) ---
API_KEY = "AIzaSyBywCi-JvUdfLBPS4q9cTYrouW5TLZeuyY"
MODEL = "gemini-3-pro-image-preview"
API_URL = f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent?key={API_KEY}"
OUTPUT_DIR = "pic/new_assets/badges"

CAT_STYLE = """
A cute BLACK CAT mascot character in minimalist kawaii style.
Style: Ultra minimalist kawaii, like Line Friends stickers.
- Solid BLACK silhouette with pointy triangular CAT EARS
- Large round golden/yellow eyes
- Chibi proportions (big head, tiny body)
- Pure solid colors, NO gradients
- Flat 2D vector style, sticker-like
- Plain solid light mint green background (#B8E5D1)
"""

# Badge prompts - organized by category
BADGE_PROMPTS = {
    # Checkin achievements
    "first_checkin": "Black cat planting a small green seedling, nurturing gesture",
    "checkin_10": "Black cat holding number 10 sign proudly",
    "checkin_30": "Black cat with calendar showing 30 days, checkmarks visible",
    "checkin_100": "Black cat celebrating with 100 balloons, confetti",
    "streak_7": "Black cat with small flame aura, 7 fire emojis around",
    "streak_30": "Black cat as fire master, surrounded by flames",
    "streak_100": "Black cat wearing golden crown, royal fire theme",
    "speed": "Black cat running super fast, motion blur lines",
    "speed_5": "Black cat as The Flash, lightning bolt costume",
    "perfect": "Black cat as archer hitting bullseye target",
    "perfect_5": "Black cat holding golden trophy, sparkles",
    "perfect_20": "Black cat on podium with gold medal, champion pose",
    "night_owl": "Black cat wearing moon hat, starry night scene",
    "early_bird": "Black cat watching sunrise, coffee cup in hand",
    "lucky": "Black cat finding four-leaf clover, rainbow background",
    
    # Vocabulary achievements
    "vocab_clear": "Black cat reading a big blue book, focused",
    "vocab_5": "Black cat surrounded by stack of colorful books",
    "vocab_10": "Black cat as brain professor with glasses",
    "vocab_20": "Black cat in graduation cap and gown",
    "words_50": "Black cat holding big number 50, word bubbles around",
    "words_100": "Black cat forming letters ABC floating around",
    "words_300": "Black cat as wise owl on stack of dictionaries",
    
    # Error achievements
    "error_clear": "Black cat with sparkly clean sponge, erasing mistakes",
    "resolver_20": "Black cat as mechanic with wrench fixing bugs",
    
    # Dialogue achievements
    "dialogue_1": "Black cat with speech bubble, first conversation",
    "dialogue_10": "Black cat teaching another cat, microphone",
    "dialogue_30": "Black cat as radio host with headphones",
    "dialogue_50": "Black cat as theater performer on stage",
    "actor": "Black cat in two costumes split screen A/B roles",
    "actor_master": "Black cat as Hollywood star with Oscar statue",
    
    # Exam achievements
    "exam_first": "Black cat taking test with pencil, paper",
    "exam_5": "Black cat with clipboard checking off exams",
    "exam_20": "Black cat as data analyst with charts",
    "exam_90": "Black cat with silver medal, score 90 shown",
    "exam_perfect": "Black cat with gold crown and 100 score",
    
    # Plan achievements
    "plan_creator": "Black cat arranging puzzle pieces cleverly",
    "plan_finisher": "Black cat checking off big green checkmark",
    "plan_5": "Black cat as architect with blueprints",
    
    # Gallery achievements
    "gallery_10": "Black cat in art museum looking at frames",
    "gallery_30": "Black cat as artist with palette painting"
}

# Series icons for secondary pages
SERIES_ICONS = {
    "series_grammar": "核心语法考点",
    "series_vocabulary": "高频词汇突击", 
    "series_primary": "小学必背单词",
    "series_textbook": "课本配套词汇"
}

SERIES_PROMPTS = {
    "series_grammar": "Black cat as professor pointing at chalkboard with grammar rules",
    "series_vocabulary": "Black cat surrounded by floating vocabulary words, lightning speed",
    "series_primary": "Black cat wearing backpack going to school, primary colorful",
    "series_textbook": "Black cat reading textbook with open pages, studious"
}

def generate_image(prompt, filename):
    """Generate image using Gemini API"""
    full_prompt = f"{CAT_STYLE}\n\nAction: {prompt}"
    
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
    os.makedirs(OUTPUT_DIR, exist_ok=True)
    
    # Generate badges
    print(f"\n=== Generating {len(BADGE_PROMPTS)} Badge Images ===\n")
    
    for badge_id, prompt in BADGE_PROMPTS.items():
        filename = os.path.join(OUTPUT_DIR, f"{badge_id}.png")
        if os.path.exists(filename):
            print(f"⊙ {badge_id}.png (exists)")
            continue
        generate_image(prompt, filename)
        time.sleep(2)  # Rate limiting
    
    # Generate series icons
    print(f"\n=== Generating {len(SERIES_PROMPTS)} Series Icons ===\n")
    
    for series_id, prompt in SERIES_PROMPTS.items():
        filename = os.path.join(OUTPUT_DIR, f"{series_id}.png")
        if os.path.exists(filename):
            print(f"⊙ {series_id}.png (exists)")
            continue
        generate_image(prompt, filename)
        time.sleep(2)
    
    print("\n=== Done ===")

if __name__ == "__main__":
    main()
