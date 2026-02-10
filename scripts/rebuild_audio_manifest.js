#!/usr/bin/env node
/**
 * Rebuild audio generation manifest files.
 *
 * Scope:
 * - Rebuild exam-points items from `data/vocabulary/exam_points/*.js`.
 * - Rebuild textbook vocabulary items from `data/manifest/vocabulary-manifest.json`.
 * - Rebuild dialogue line items from nested json/js files under `data/dialogues/`.
 * - Regenerate:
 *   - audio_generation_manifest.json
 *   - audio_generation_manifest.csv
 *   - audio_tts_tasks.tsv
 *   - audio_paths_only.txt
 *   - english_words.txt / english_words_unique.txt
 *   - english_sentences.txt / english_sentences_unique.txt
 */

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = process.cwd();
const MANIFEST_DIR = path.join(ROOT, "data", "manifest");
const FULL_MANIFEST_JSON = path.join(MANIFEST_DIR, "audio_generation_manifest.json");
const FULL_MANIFEST_CSV = path.join(MANIFEST_DIR, "audio_generation_manifest.csv");
const TASKS_TSV = path.join(MANIFEST_DIR, "audio_tts_tasks.tsv");
const AUDIO_PATHS_TXT = path.join(MANIFEST_DIR, "audio_paths_only.txt");
const WORDS_TXT = path.join(MANIFEST_DIR, "english_words.txt");
const WORDS_UNIQUE_TXT = path.join(MANIFEST_DIR, "english_words_unique.txt");
const SENTENCES_TXT = path.join(MANIFEST_DIR, "english_sentences.txt");
const SENTENCES_UNIQUE_TXT = path.join(MANIFEST_DIR, "english_sentences_unique.txt");
const VOCAB_MANIFEST = path.join(MANIFEST_DIR, "vocabulary-manifest.json");

function readJson(filePath, fallback = {}) {
  if (!fs.existsSync(filePath)) return fallback;
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function writeJson(filePath, payload) {
  fs.writeFileSync(filePath, JSON.stringify(payload, null, 2) + "\n", "utf8");
}

function csvEscape(value) {
  const raw = value == null ? "" : String(value);
  if (/[",\n]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

function toCsv(rows, headers) {
  const lines = [headers.join(",")];
  rows.forEach((row) => {
    lines.push(headers.map((h) => csvEscape(row[h])).join(","));
  });
  return lines.join("\n") + "\n";
}

function toTsv(rows, headers) {
  const lines = [headers.join("\t")];
  rows.forEach((row) => {
    lines.push(headers.map((h) => (row[h] == null ? "" : String(row[h]))).join("\t"));
  });
  return lines.join("\n") + "\n";
}

function normalizeText(value) {
  if (value == null) return "";
  return String(value).trim();
}

function normalizeGender(value) {
  const raw = normalizeText(value).toLowerCase();
  if (!raw) return "";
  if (["male", "man", "boy", "m", "男", "男生", "男声"].includes(raw)) return "male";
  if (["female", "woman", "girl", "f", "女", "女生", "女声"].includes(raw)) return "female";
  return "";
}

function listExamPointFiles() {
  const dir = path.join(ROOT, "data", "vocabulary", "exam_points");
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((name) => name.endsWith(".js"))
    .map((name) => path.join(dir, name))
    .sort();
}

function loadExamPointUnit(filePath) {
  const rawCode = fs.readFileSync(filePath, "utf8");
  const transformed = rawCode.replace(
    /const\s+(exam_points_[A-Za-z0-9_]+)\s*=/,
    "globalThis.$1 ="
  );

  const context = {
    console
  };
  vm.createContext(context);
  vm.runInContext(transformed, context, { filename: filePath });

  const unitVarMatch = rawCode.match(/const\s+(exam_points_[A-Za-z0-9_]+)\s*=/);
  if (!unitVarMatch) return null;
  const unitVar = unitVarMatch[1];
  return context[unitVar] || context.globalThis?.[unitVar] || null;
}

function buildExamPointItems() {
  const files = listExamPointFiles();
  const items = [];

  files.forEach((filePath) => {
    const sourceFile = path.relative(ROOT, filePath).replace(/\\/g, "/");
    const unit = loadExamPointUnit(filePath);
    if (!unit || !Array.isArray(unit.words)) return;

    const unitLabel = normalizeText(unit.subCategory) || "核心考点";
    unit.words.forEach((wordItem) => {
      const word = normalizeText(wordItem.word);
      if (!word) return;
      const translation = normalizeText(wordItem.translation);
      const phonetic = normalizeText(wordItem.phonetic);
      const wordAudio = normalizeText(wordItem.word_audio);
      const sentence = normalizeText(wordItem.sentence);
      const sentenceTranslation = normalizeText(wordItem.sentence_translation);
      const sentenceAudio = normalizeText(wordItem.sentence_audio);

      if (wordAudio) {
        items.push({
          category: "vocabulary",
          series: "核心考点",
          unit: unitLabel,
          type: "word",
          text: word,
          translation,
          phonetic,
          audio_path: wordAudio,
          source_file: sourceFile
        });
      }

      if (sentence && sentenceAudio) {
        items.push({
          category: "vocabulary",
          series: "核心考点",
          unit: unitLabel,
          type: "sentence",
          text: sentence,
          translation: sentenceTranslation,
          word,
          audio_path: sentenceAudio,
          source_file: sourceFile
        });
      }
    });
  });

  return items;
}

function buildTextbookItems() {
  const vocabularyManifest = readJson(VOCAB_MANIFEST, {});
  const seriesList = Array.isArray(vocabularyManifest.series) ? vocabularyManifest.series : [];
  const items = [];

  seriesList.forEach((series) => {
    const seriesName = normalizeText(series.name) || normalizeText(series.dataKey) || "教材词库";
    const units = Array.isArray(series.units) ? series.units : [];
    units.forEach((unitConfig) => {
      const source = typeof unitConfig === "string" ? unitConfig : unitConfig && unitConfig.source;
      if (!source) return;
      const sourcePath = path.resolve(ROOT, source);
      if (!fs.existsSync(sourcePath)) return;

      const unitJson = readJson(sourcePath, {});
      const unitLabel =
        normalizeText(unitJson.subCategory) ||
        normalizeText((unitConfig && unitConfig.subCategory) || "") ||
        "未命名单元";

      const words = Array.isArray(unitJson.words) ? unitJson.words : [];
      words.forEach((wordItem) => {
        const word = normalizeText(wordItem.word);
        if (!word) return;
        const translation = normalizeText(wordItem.translation);
        const phonetic = normalizeText(wordItem.phonetic);
        const wordAudio = normalizeText(wordItem.word_audio);
        const sentence = normalizeText(wordItem.sentence);
        const sentenceTranslation = normalizeText(wordItem.sentence_translation);
        const sentenceAudio = normalizeText(wordItem.sentence_audio);

        if (wordAudio) {
          items.push({
            category: "vocabulary",
            series: seriesName,
            unit: unitLabel,
            type: "word",
            text: word,
            audio_path: wordAudio,
            source_file: path.relative(ROOT, sourcePath).replace(/\\/g, "/"),
            translation,
            phonetic
          });
        }

        if (sentence && sentenceAudio) {
          items.push({
            category: "vocabulary",
            series: seriesName,
            unit: unitLabel,
            type: "sentence",
            text: sentence,
            audio_path: sentenceAudio,
            source_file: path.relative(ROOT, sourcePath).replace(/\\/g, "/"),
            translation: sentenceTranslation,
            word
          });
        }
      });
    });
  });

  return items;
}

function listDialogueFiles() {
  const rootDir = path.join(ROOT, "data", "dialogues");
  if (!fs.existsSync(rootDir)) return [];

  const out = [];
  const walk = (dir) => {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    entries.forEach((entry) => {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
        return;
      }
      if (!entry.isFile()) return;
      const isJs = entry.name.endsWith(".js");
      const isJson = entry.name.endsWith(".json");
      if (!isJs && !isJson) return;
      if (entry.name === "sample.js") return;
      if (entry.name === "sample.json") return;
      out.push(fullPath);
    });
  };

  walk(rootDir);
  out.sort();

  const jsonStemSet = new Set(
    out
      .filter((item) => item.endsWith(".json"))
      .map((item) => item.slice(0, -5))
  );

  return out.filter((item) => {
    if (item.endsWith(".json")) return true;
    if (!item.endsWith(".js")) return true;
    const stem = item.slice(0, -3);
    return !jsonStemSet.has(stem);
  });
}

function loadDialoguesFromFile(filePath) {
  if (filePath.endsWith(".json")) {
    const payload = readJson(filePath, {});
    if (Array.isArray(payload)) return payload;
    if (payload && Array.isArray(payload.dialogues)) return payload.dialogues;
    return [];
  }

  const code = fs.readFileSync(filePath, "utf8");
  const context = {
    window: {},
    console
  };
  vm.createContext(context);
  vm.runInContext(code, context, { filename: filePath });
  const library = context.window && Array.isArray(context.window.DIALOGUE_LIBRARY)
    ? context.window.DIALOGUE_LIBRARY
    : [];
  return library;
}

function buildDialogueItems() {
  const dialogueFiles = listDialogueFiles();
  const items = [];

  dialogueFiles.forEach((filePath) => {
    const sourceFile = path.relative(ROOT, filePath).replace(/\\/g, "/");
    const dialogues = loadDialoguesFromFile(filePath);
    dialogues.forEach((dialogue) => {
      if (!dialogue || !Array.isArray(dialogue.lines)) return;
      const roleList = Array.isArray(dialogue.roles) ? dialogue.roles : [];
      const roleNameById = new Map();
      const roleGenderById = new Map();

      roleList.forEach((role) => {
        const roleId = normalizeText(role && role.id);
        if (!roleId) return;
        const roleName = normalizeText(role && role.name) || roleId;
        const explicitGender = normalizeGender(
          (role && role.voice_gender) ||
          (role && role.voiceGender) ||
          (role && role.gender)
        );
        const inferredGender = explicitGender || "unknown";
        roleNameById.set(roleId, roleName);
        roleGenderById.set(roleId, inferredGender || "unknown");
      });

      const grade = normalizeText(dialogue.grade || dialogue.category);
      const semester = normalizeText(dialogue.semester);
      const series = normalizeText(`${grade}${semester}`) || normalizeText(dialogue.category) || "对话练习";
      const unit = [dialogue.unit, dialogue.lesson, dialogue.scene]
        .map((part) => normalizeText(part))
        .filter(Boolean)
        .join(" ");
      const unitLabel = unit || normalizeText(dialogue.title) || "未命名对话";

      dialogue.lines.forEach((line, index) => {
        const text = normalizeText(line && line.text);
        const audioPath = normalizeText(line && line.audio);
        if (!text || !audioPath) return;
        const roleId = normalizeText(line && line.role);
        const speakerName = roleNameById.get(roleId) || roleId || `角色${index + 1}`;
        const explicitLineGender = normalizeGender(
          (line && line.voice_gender) ||
          (line && line.voiceGender) ||
          (line && line.gender)
        );
        const speakerGender = explicitLineGender ||
          roleGenderById.get(roleId) ||
          "unknown";

        items.push({
          category: "dialogue",
          series,
          unit: unitLabel,
          type: "line",
          line_no: index + 1,
          role: roleId,
          speaker_name: speakerName,
          speaker_gender: speakerGender || "unknown",
          text,
          translation: normalizeText(line && line.translation),
          audio_path: audioPath,
          source_file: sourceFile
        });
      });
    });
  });

  return items;
}

function uniqueByKey(items, keyFn) {
  const seen = new Set();
  const out = [];
  items.forEach((item) => {
    const key = keyFn(item);
    if (seen.has(key)) return;
    seen.add(key);
    out.push(item);
  });
  return out;
}

function buildManifestItems() {
  const examPointItems = buildExamPointItems();
  const textbookItems = buildTextbookItems();
  const dialogueItems = buildDialogueItems();

  const merged = [...examPointItems, ...textbookItems, ...dialogueItems];
  // Deduplicate by audio path (first one wins, keeping order).
  return uniqueByKey(merged, (item) => normalizeText(item.audio_path));
}

function countBy(items, predicate) {
  return items.reduce((sum, item) => sum + (predicate(item) ? 1 : 0), 0);
}

function writeDerivedTextFiles(vocabularyItems) {
  const words = vocabularyItems
    .filter((item) => item.type === "word")
    .map((item) => normalizeText(item.text))
    .filter(Boolean);
  const sentences = vocabularyItems
    .filter((item) => item.type === "sentence")
    .map((item) => normalizeText(item.text))
    .filter(Boolean);

  const uniqueWords = Array.from(new Set(words));
  const uniqueSentences = Array.from(new Set(sentences));

  fs.writeFileSync(WORDS_TXT, words.join("\n") + "\n", "utf8");
  fs.writeFileSync(WORDS_UNIQUE_TXT, uniqueWords.join("\n") + "\n", "utf8");
  fs.writeFileSync(SENTENCES_TXT, sentences.join("\n") + "\n", "utf8");
  fs.writeFileSync(SENTENCES_UNIQUE_TXT, uniqueSentences.join("\n") + "\n", "utf8");
}

function main() {
  const items = buildManifestItems();

  const examPointsCount = countBy(items, (item) =>
    normalizeText(item.source_file).startsWith("data/vocabulary/exam_points/")
  );
  const textbookCount = countBy(items, (item) =>
    item.category === "vocabulary" &&
    !normalizeText(item.source_file).startsWith("data/vocabulary/exam_points/")
  );

  const payload = {
    summary: {
      generated_at: new Date().toISOString().slice(0, 19),
      total_items: items.length,
      counts: {
        vocabulary_word: countBy(items, (item) => item.category === "vocabulary" && item.type === "word"),
        vocabulary_sentence: countBy(items, (item) => item.category === "vocabulary" && item.type === "sentence"),
        dialogue_line: countBy(items, (item) => item.category === "dialogue" && item.type === "line"),
        exam_points: examPointsCount,
        textbook: textbookCount
      }
    },
    items
  };

  writeJson(FULL_MANIFEST_JSON, payload);

  const csvHeaders = [
    "category",
    "series",
    "unit",
    "type",
    "line_no",
    "role",
    "speaker_name",
    "speaker_gender",
    "text",
    "translation",
    "word",
    "phonetic",
    "audio_path",
    "source_file"
  ];
  fs.writeFileSync(FULL_MANIFEST_CSV, toCsv(items, csvHeaders), "utf8");

  const tsvHeaders = ["audio_path", "category", "series", "unit", "type", "role", "speaker_name", "speaker_gender", "text", "translation"];
  fs.writeFileSync(TASKS_TSV, toTsv(items, tsvHeaders), "utf8");

  const audioPaths = items
    .map((item) => normalizeText(item.audio_path))
    .filter(Boolean);
  fs.writeFileSync(AUDIO_PATHS_TXT, audioPaths.join("\n") + "\n", "utf8");

  const vocabularyItems = items.filter((item) => item.category === "vocabulary");
  writeDerivedTextFiles(vocabularyItems);

  console.log(`[manifest] rebuilt ${items.length} items`);
  console.log(`[manifest] exam_points=${examPointsCount}, textbook=${textbookCount}, dialogue=${payload.summary.counts.dialogue_line}`);
}

main();
