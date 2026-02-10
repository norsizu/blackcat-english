const fs = require('fs');
const path = require('path');

const targetDir = "/Volumes/Data/MyAI/grace_english/data/dialogues/textbook/grade6b";
const files = fs.readdirSync(targetDir).filter(f => f.endsWith('.json') && f.startsWith('unit')).sort();

const library = [];
files.forEach(file => {
    const filePath = path.join(targetDir, file);
    try {
        const payload = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        const dialogues = Array.isArray(payload) ? payload : (Array.isArray(payload.dialogues) ? payload.dialogues : []);
        library.push(...dialogues);
    } catch (e) {
        process.stderr.write(`Error processing ${file}: ${e.message}\n`);
    }
});

console.log(JSON.stringify(library, null, 2));
