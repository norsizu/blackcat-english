import json
from pathlib import Path

# Configuration
INPUT_JSON = Path("/Volumes/Data/MyAI/grace_english/data/manifest/temp_dialogues.json")
OUTPUT_MANIFEST = Path("/Volumes/Data/MyAI/grace_english/data/manifest/dialogue_manifest.json")

VOICE_MAP = {
    "male": "en-US-Journey-D",
    "female": "en-US-Journey-F"
}

def main():
    if not INPUT_JSON.exists():
        print(f"Input file not found: {INPUT_JSON}")
        return
        
    with open(INPUT_JSON, 'r', encoding='utf-8') as f:
        dialogues = json.load(f)
        
    items = []
    print(f"Loaded {len(dialogues)} dialogues. Processing items...")
    
    for dialogue in dialogues:
        lines = dialogue.get('lines', [])
        scene_id = dialogue.get('id', 'unknown')
        
        for line in lines:
            text = line.get('text')
            gender = line.get('voice_gender', 'female').lower() 
            rel_path = line.get('audio')
            
            if not text or not rel_path:
                print(f"Skipping invalid line in {scene_id}: {line}")
                continue
                
            voice = VOICE_MAP.get(gender, "en-US-Journey-F")
            
            items.append({
                "text": text,
                "audio_path": rel_path,
                "voice_override": voice,
                "type": "dialogue",
                "source_id": scene_id
            })
            
    output_data = {"items": items}
    
    OUTPUT_MANIFEST.parent.mkdir(parents=True, exist_ok=True)
    with open(OUTPUT_MANIFEST, 'w', encoding='utf-8') as f:
        json.dump(output_data, f, indent=2, ensure_ascii=False)
        
    print(f"Generated manifest with {len(items)} items at {OUTPUT_MANIFEST}")

if __name__ == "__main__":
    main()
