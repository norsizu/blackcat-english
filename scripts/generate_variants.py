
import os
import urllib.request
import urllib.error
import json
import base64

API_KEY = "AIzaSyBywCi-JvUdfLBPS4q9cTYrouW5TLZeuyY"
MODEL = "gemini-3-pro-image-preview"
API_URL = f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent?key={API_KEY}"

OUTPUT_DIR = "pic/new_assets"
os.makedirs(OUTPUT_DIR, exist_ok=True)

# 5 different style variations for black cat mascot
VARIATIONS = {
    "variant_A": """
    A cute black cat mascot waving hello.
    Style: Ultra minimalist kawaii, like Line Friends stickers.
    - Solid black silhouette with simple shapes
    - Large round golden/yellow eyes
    - Very simple curves, almost no details
    - Chibi proportions (big head, tiny body)
    - Plain light mint green background
    - Flat 2D vector, no shading, no gradients
    """,
    
    "variant_B": """
    A cute black cat mascot waving hello.
    Style: Japanese manga chibi style.
    - Black cat with expressive anime eyes
    - Slight blush marks on cheeks
    - Dynamic cute pose
    - Clean black outlines
    - Big sparkly eyes
    - Plain soft pink background
    - 2D cartoon style with minimal shading
    """,
    
    "variant_C": """
    A cute black cat mascot waving hello.
    Style: Modern flat design icon.
    - Geometric simplified shapes
    - Solid colors, no outlines
    - Contemporary app icon aesthetic
    - Large circular head
    - Tiny stubby limbs
    - Plain white background
    - Material design inspired
    """,
    
    "variant_D": """
    A cute black cat mascot waving hello.
    Style: Picture book illustration.
    - Soft watercolor-like appearance
    - Round friendly shapes
    - Gentle pastel colors
    - Simple brush stroke texture
    - Warm cozy feeling
    - Plain cream/beige background
    - Children's storybook aesthetic
    """,
    
    "variant_E": """
    A cute black cat mascot waving hello.
    Style: Pixel art / retro game.
    - Clean pixel art style
    - Limited color palette
    - Crisp edges
    - 8-bit game character look
    - Nostalgic gaming aesthetic
    - Plain light blue background
    - Game sprite appearance
    """
}

def generate_image(prompt, filename):
    print(f"Generating {filename}...")
    
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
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
            print(f"Error: {result}")
            return False

        parts = result["candidates"][0]["content"]["parts"]
        
        for part in parts:
            if "inlineData" in part:
                if part["inlineData"]["mimeType"].startswith("image/"):
                    img_bytes = base64.b64decode(part["inlineData"]["data"])
                    with open(filename, "wb") as f:
                        f.write(img_bytes)
                    print(f"✓ Saved: {filename}")
                    return True
        
        print(f"✗ No image in response")
        return False

    except Exception as e:
        print(f"✗ Failed: {e}")
        return False

def main():
    print("=== Generating 5 Style Variations ===\n")
    for name, prompt in VARIATIONS.items():
        filename = os.path.join(OUTPUT_DIR, f"{name}.png")
        generate_image(prompt, filename)
    print("\n✅ All variations generated!")

if __name__ == "__main__":
    main()
