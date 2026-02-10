
import os
import urllib.request
import json
import base64

API_KEY = "AIzaSyBywCi-JvUdfLBPS4q9cTYrouW5TLZeuyY"
MODEL = "gemini-3-pro-image-preview"
API_URL = f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent?key={API_KEY}"

CAT_STYLE = """
A cute BLACK CAT mascot character with pointy cat ears on top of head.
Style: Ultra minimalist kawaii, exactly like Line Friends stickers.
Requirements:
- Solid BLACK silhouette body with pointy triangular CAT EARS clearly visible
- Large round golden/yellow eyes with black pupils
- Very simple curves, almost no details, no outlines
- Chibi/Q-version proportions (big head, tiny body)
- Pure solid colors, NO gradients, NO shading
- Plain solid light mint green background (#B8E5D1)
- Flat 2D vector style, sticker-like appearance
- Tiny stubby limbs, no fingers
- Small cute tail
- MUST BE A BLACK CAT with cat ears, not any other animal
"""

prompt = "holding a big colorful open book with both paws, reading it with curious eyes peeking over the top of the book, cat ears visible above the book"
full_prompt = f"{CAT_STYLE}\nAction: The cute BLACK CAT is {prompt}"

print("Regenerating icon_book.png with clearer cat features...")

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
        with open("pic/new_assets/icon_book.png", "wb") as f:
            f.write(img_bytes)
        print("✓ Saved icon_book.png!")
        break
