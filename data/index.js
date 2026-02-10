// data/index.js
// 词库总入口：考点 + 教材都在这里注册与加载。

const vocabularyByCategory = {
  "考点": [
    exam_points_01,
    exam_points_02,
    exam_points_03,
    exam_points_04,
    exam_points_05,
    exam_points_06,
    exam_points_07,
    exam_points_08,
    exam_points_09,
    exam_points_10,
    exam_points_11,
    exam_points_12,
    exam_points_13,
    exam_points_14,
    exam_points_15,
    exam_points_16
  ],
  "高频词汇": [],
  "小学必背单词": [],
  "教材": [],
  "六年级下册": []
};

window.vocabularyByCategory = vocabularyByCategory;

// 词库注册表：后续新增词库只需改这里。
const TEXTBOOK_SERIES_REGISTRY = [
  {
    id: "high_frequency",
    name: "高频词汇",
    dataKey: "高频词汇",
    cover: null,
    gradient: "from-[#1DD1A1] to-[#10AC84]",
    description: "阅读理解与听力高频词汇突击",
    tags: ["词汇", "提升"],
    units: [
      "./data/vocabulary/high_frequency/01-level-1.json",
      "./data/vocabulary/high_frequency/02-level-2.json",
      "./data/vocabulary/high_frequency/03-level-3.json",
      "./data/vocabulary/high_frequency/04-level-4.json",
      "./data/vocabulary/high_frequency/05-level-5.json"
    ]
  },
  {
    id: "primary_required",
    name: "小学必背单词",
    dataKey: "小学必背单词",
    cover: null,
    gradient: "from-[#60A5FA] to-[#2563EB]",
    description: "小学阶段高频必背词与例句",
    tags: ["小学", "必背"],
    units: [
      "./data/vocabulary/primary_required/01-school-supplies.json",
      "./data/vocabulary/primary_required/02-body-parts.json",
      "./data/vocabulary/primary_required/03-colors.json",
      "./data/vocabulary/primary_required/04-animals.json",
      "./data/vocabulary/primary_required/05-people.json",
      "./data/vocabulary/primary_required/06-jobs.json",
      "./data/vocabulary/primary_required/07-food-drink.json",
      "./data/vocabulary/primary_required/08-plants.json",
      "./data/vocabulary/primary_required/09-clothing.json",
      "./data/vocabulary/primary_required/10-transport.json",
      "./data/vocabulary/primary_required/11-miscellaneous-items.json",
      "./data/vocabulary/primary_required/12-scenery.json",
      "./data/vocabulary/primary_required/13-plants.json",
      "./data/vocabulary/primary_required/14-places.json",
      "./data/vocabulary/primary_required/15-weather.json",
      "./data/vocabulary/primary_required/16-days-of-the-week.json",
      "./data/vocabulary/primary_required/17-months.json",
      "./data/vocabulary/primary_required/18-seasons.json",
      "./data/vocabulary/primary_required/19-countries.json",
      "./data/vocabulary/primary_required/20-ball-games.json",
      "./data/vocabulary/primary_required/21-directions.json",
      "./data/vocabulary/primary_required/22-illness.json",
      "./data/vocabulary/primary_required/23-numbers.json",
      "./data/vocabulary/primary_required/24-adjectives.json",
      "./data/vocabulary/primary_required/25-prepositions.json",
      "./data/vocabulary/primary_required/26-pronouns.json",
      "./data/vocabulary/primary_required/27-action-verbs.json",
      "./data/vocabulary/primary_required/28-action-phrases.json",
      "./data/vocabulary/primary_required/29-category-29.json"
    ]
  },
  {
    id: "grade6b",
    name: "六年级下册",
    dataKey: "六年级下册",
    cover: null,
    gradient: "from-[#FFD166] to-[#F4A261]",
    description: "六年级下册课本词汇与句型练习",
    tags: ["课本", "六下"],
    units: [
      "./data/vocabulary/textbook/grade6b/unit1.json",
      "./data/vocabulary/textbook/grade6b/unit2.json",
      "./data/vocabulary/textbook/grade6b/unit3.json",
      "./data/vocabulary/textbook/grade6b/unit4.json",
      "./data/vocabulary/textbook/grade6b/unit5.json",
      "./data/vocabulary/textbook/grade6b/unit6.json"
    ]
  }
];

window.TEXTBOOK_SERIES_REGISTRY = TEXTBOOK_SERIES_REGISTRY;

const normalizeTags = (tags) => {
  if (!Array.isArray(tags)) return [];
  return tags.filter((item) => typeof item === "string" && item.trim());
};

const upsertSeriesMeta = (series) => {
  if (!Array.isArray(window.COURSE_CATALOG)) {
    window.COURSE_CATALOG = [];
  }

  const payload = {
    id: series.id,
    name: series.name,
    dataKey: series.dataKey,
    cover: typeof series.cover === "string" ? series.cover : null,
    gradient: typeof series.gradient === "string" && series.gradient.trim()
      ? series.gradient.trim()
      : "from-[#4F46E5] to-[#0EA5E9]",
    description: typeof series.description === "string" ? series.description : "",
    tags: normalizeTags(series.tags)
  };

  const index = window.COURSE_CATALOG.findIndex((item) => (
    item && (item.id === payload.id || item.dataKey === payload.dataKey)
  ));

  if (index >= 0) {
    window.COURSE_CATALOG[index] = {
      ...window.COURSE_CATALOG[index],
      ...payload
    };
  } else {
    window.COURSE_CATALOG.push(payload);
  }
};

const normalizeWordItem = (word) => {
  if (!word || typeof word !== "object") return null;
  if (typeof word.word !== "string" || !word.word.trim()) return null;

  return {
    word: word.word.trim(),
    phonetic: typeof word.phonetic === "string" ? word.phonetic : "",
    translation: typeof word.translation === "string" ? word.translation : "",
    word_audio: typeof word.word_audio === "string" ? word.word_audio : "",
    sentence: typeof word.sentence === "string" ? word.sentence : "",
    sentence_translation: typeof word.sentence_translation === "string" ? word.sentence_translation : "",
    sentence_audio: typeof word.sentence_audio === "string" ? word.sentence_audio : ""
  };
};

const normalizeUnit = (unitJson) => {
  if (!unitJson || typeof unitJson !== "object") return null;

  const words = (Array.isArray(unitJson.words) ? unitJson.words : [])
    .map(normalizeWordItem)
    .filter(Boolean);

  if (words.length === 0) return null;

  const subCategory = typeof unitJson.subCategory === "string" && unitJson.subCategory.trim()
    ? unitJson.subCategory.trim()
    : "未命名单元";

  return { subCategory, words };
};

const upsertUnit = (dataKey, unitData) => {
  if (!Array.isArray(vocabularyByCategory[dataKey])) {
    vocabularyByCategory[dataKey] = [];
  }
  const target = vocabularyByCategory[dataKey];
  const index = target.findIndex((item) => item && item.subCategory === unitData.subCategory);
  if (index >= 0) {
    target[index] = unitData;
  } else {
    target.push(unitData);
  }
};

const getMaxWordIdSeed = () => {
  let maxId = 0;
  Object.values(vocabularyByCategory).forEach((series) => {
    if (!Array.isArray(series)) return;
    series.forEach((unit) => {
      if (!unit || !Array.isArray(unit.words)) return;
      unit.words.forEach((word) => {
        if (!word || typeof word.id !== "string") return;
        const match = word.id.match(/^word_(\d+)_/);
        if (!match) return;
        const parsed = parseInt(match[1], 10);
        if (!Number.isNaN(parsed)) {
          maxId = Math.max(maxId, parsed);
        }
      });
    });
  });
  return maxId;
};

const ensureWordIds = () => {
  let next = getMaxWordIdSeed() + 1;
  Object.values(vocabularyByCategory).forEach((series) => {
    if (!Array.isArray(series)) return;
    series.forEach((unit) => {
      if (!unit || !Array.isArray(unit.words)) return;
      unit.words.forEach((word) => {
        if (!word || (typeof word.id === "string" && word.id.trim())) return;
        const safeWord = typeof word.word === "string" && word.word.trim()
          ? word.word.trim()
          : `word_${next}`;
        word.id = `word_${next++}_${safeWord.replace(/\s/g, "-")}`;
      });
    });
  });
};

const fetchJson = async (source) => {
  const response = await fetch(`${source}?v=${Date.now()}`, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${source}`);
  }
  return response.json();
};

const loadTextbookVocabularyFromRegistry = async () => {
  let loadedSeries = 0;
  let loadedUnits = 0;

  // 收集所有需要加载的任务
  const fetchTasks = [];

  for (const series of TEXTBOOK_SERIES_REGISTRY) {
    if (!series || typeof series !== "object") continue;
    if (typeof series.dataKey !== "string" || !series.dataKey.trim()) continue;

    const dataKey = series.dataKey.trim();
    if (!Array.isArray(vocabularyByCategory[dataKey])) {
      vocabularyByCategory[dataKey] = [];
    }

    upsertSeriesMeta({
      ...series,
      dataKey
    });
    loadedSeries += 1;

    const unitSources = Array.isArray(series.units) ? series.units : [];
    for (const source of unitSources) {
      if (typeof source !== "string" || !source.trim()) continue;
      // 收集 fetch 任务
      fetchTasks.push({ dataKey, source: source.trim() });
    }
  }

  // 并行加载所有词库 (Promise.all)
  const results = await Promise.allSettled(
    fetchTasks.map(async ({ dataKey, source }) => {
      const unitJson = await fetchJson(source);
      return { dataKey, source, unitJson };
    })
  );

  // 处理结果
  for (const result of results) {
    if (result.status === "fulfilled") {
      const { dataKey, source, unitJson } = result.value;
      const normalized = normalizeUnit(unitJson);
      if (!normalized) {
        console.warn("[VocabularyRegistry] 跳过无效词库:", source);
        continue;
      }
      upsertUnit(dataKey, normalized);
      loadedUnits += 1;
    } else {
      console.warn(`[VocabularyRegistry] 词库加载失败:`, result.reason);
    }
  }

  ensureWordIds();
  console.log(`[VocabularyRegistry] 并行加载完成: ${loadedUnits} 个单元`);
  return { loadedSeries, loadedUnits };
};

window.loadTextbookVocabularyFromRegistry = loadTextbookVocabularyFromRegistry;
ensureWordIds();
