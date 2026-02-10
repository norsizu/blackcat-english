
import os
import urllib.request
import json
import base64

API_KEY = "AIzaSyBywCi-JvUdfLBPS4q9cTYrouW5TLZeuyY"
MODEL = "gemini-3-pro-image-preview"
API_URL = f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent?key={API_KEY}"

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

prompt = "wearing a tiny red superhero cape, flying pose with one paw forward like Superman, heroic determined expression, cape flowing behind"
full_prompt = f"{CAT_STYLE}\nAction: {prompt}"

print("Retrying 21.png...")

payload = {
    "contents": [{"parts": [{"text": full_prompt}]}],
    "generationConfig": {
        "responseModalities": ["IMAGE"],
        "imageConfig": {"imageSize": "1K", "aspectRatio": "1:1"}
    }
}

data = json.dumps(payload).encode('utf-8')
req = urllib.request.Request(API_URL, data=data, headers={'Content-Type': 'application/json'})

with urllib.request.urlopen(req, timeout=120) as response:
    result = json.loads(response.read().decode('utf-8'))

parts = result["candidates"][0]["content"]["parts"]
for part in parts:
    if "inlineData" in part:
        img_bytes = base64.b64decode(part["inlineData"]["data"])
        with open("pic/new_assets/21.png", "wb") as f:
            f.write(img_bytes)
        print("✓ Saved 21.png!")
        break
