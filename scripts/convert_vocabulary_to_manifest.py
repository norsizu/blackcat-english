import json
import argparse
from pathlib import Path

def convert_vocabulary_to_manifest(input_dirs, output_manifest):
    items = []
    
    for input_dir_str in input_dirs:
        input_dir = Path(input_dir_str)
        if not input_dir.exists():
            print(f"Directory not found: {input_dir}")
            continue
            
        print(f"Scanning directory: {input_dir}")
        json_files = sorted(input_dir.glob("*.json"))
        
        for json_file in json_files:
            print(f"  Processing {json_file.name}...")
            try:
                with open(json_file, 'r', encoding='utf-8') as f:
                    data = json.load(f)
                    
                words = data.get('words', [])
                for entry in words:
                    # extract Word
                    word_text = entry.get('word')
                    word_path = entry.get('word_audio')
                    if word_text and word_path:
                        items.append({
                            "text": word_text,
                            "audio_path": word_path,
                            "type": "word",
                            "source_file": json_file.name
                        })
                        
                    # extract Sentence
                    sent_text = entry.get('sentence')
                    sent_path = entry.get('sentence_audio')
                    if sent_text and sent_path:
                        items.append({
                            "text": sent_text,
                            "audio_path": sent_path,
                            "type": "sentence",
                            "source_file": json_file.name
                        })
                        
            except json.JSONDecodeError as e:
                print(f"Error parsing {json_file.name}: {e}")
                
    # Save Manifest
    output_path = Path(output_manifest)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    
    wrapper = {"items": items}
    with open(output_path, 'w', encoding='utf-8') as f:
        json.dump(wrapper, f, indent=2, ensure_ascii=False)
        
    print(f"\nGenerated manifest with {len(items)} items at: {output_path}")

def main():
    parser = argparse.ArgumentParser(description="Convert Vocabulary JSONs to Audio Generation Manifest")
    parser.add_argument('--inputs', nargs='+', required=True, help="Input directories to scan")
    parser.add_argument('--output', required=True, help="Output manifest path")
    
    args = parser.parse_args()
    convert_vocabulary_to_manifest(args.inputs, args.output)

if __name__ == "__main__":
    main()
