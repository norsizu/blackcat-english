// utils/vocabularyManifestLoader.js
// 从后端 JSON 清单动态加载词库与系列配置。

(function () {
  const DEFAULT_GRADIENT = 'from-[#4F46E5] to-[#0EA5E9]';

  const normalizeTags = (tags) => {
    if (!Array.isArray(tags)) return [];
    return tags.filter((item) => typeof item === 'string' && item.trim().length > 0);
  };

  const ensureArrayCategory = (dataKey) => {
    if (!window.vocabularyByCategory) {
      window.vocabularyByCategory = {};
    }
    if (!Array.isArray(window.vocabularyByCategory[dataKey])) {
      window.vocabularyByCategory[dataKey] = [];
    }
    return window.vocabularyByCategory[dataKey];
  };

  const toCategoryPayload = (series) => ({
    id: typeof series.id === 'string' && series.id.trim() ? series.id.trim() : `series_${series.dataKey}`,
    name: typeof series.name === 'string' && series.name.trim() ? series.name.trim() : series.dataKey,
    dataKey: series.dataKey,
    cover: typeof series.cover === 'string' ? series.cover : null,
    gradient: typeof series.gradient === 'string' && series.gradient.trim() ? series.gradient : DEFAULT_GRADIENT,
    description: typeof series.description === 'string' ? series.description : '',
    tags: normalizeTags(series.tags)
  });

  const upsertSeries = (series) => {
    if (!window.COURSE_CATALOG) {
      window.COURSE_CATALOG = [];
    }

    const payload = toCategoryPayload(series);
    const index = window.COURSE_CATALOG.findIndex(
      (item) => item && (item.id === payload.id || item.dataKey === payload.dataKey)
    );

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
    if (!word || typeof word !== 'object') return null;
    if (typeof word.word !== 'string' || !word.word.trim()) return null;

    return {
      word: word.word.trim(),
      phonetic: typeof word.phonetic === 'string' ? word.phonetic : '',
      translation: typeof word.translation === 'string' ? word.translation : '',
      word_audio: typeof word.word_audio === 'string' ? word.word_audio : '',
      sentence: typeof word.sentence === 'string' ? word.sentence : '',
      sentence_translation: typeof word.sentence_translation === 'string' ? word.sentence_translation : '',
      sentence_audio: typeof word.sentence_audio === 'string' ? word.sentence_audio : ''
    };
  };

  const normalizeUnit = (unitJson, unitConfig) => {
    if (!unitJson || typeof unitJson !== 'object') return null;

    const rawWords = Array.isArray(unitJson.words) ? unitJson.words : [];
    const words = rawWords
      .map(normalizeWordItem)
      .filter(Boolean);

    if (words.length === 0) return null;

    const subCategory =
      (unitConfig && typeof unitConfig.subCategory === 'string' && unitConfig.subCategory.trim()) ||
      (typeof unitJson.subCategory === 'string' && unitJson.subCategory.trim()) ||
      (typeof unitJson.name === 'string' && unitJson.name.trim()) ||
      '未命名单元';

    return {
      subCategory,
      words
    };
  };

  const upsertUnit = (dataKey, unitData) => {
    const target = ensureArrayCategory(dataKey);
    const index = target.findIndex((item) => item && item.subCategory === unitData.subCategory);

    if (index >= 0) {
      target[index] = unitData;
    } else {
      target.push(unitData);
    }
  };

  const buildWordIdSeed = () => {
    if (!window.vocabularyByCategory) return 1;

    let maxId = 0;
    Object.values(window.vocabularyByCategory).forEach((series) => {
      if (!Array.isArray(series)) return;
      series.forEach((unit) => {
        if (!unit || !Array.isArray(unit.words)) return;
        unit.words.forEach((word) => {
          if (!word || typeof word.id !== 'string') return;
          const match = word.id.match(/^word_(\d+)_/);
          if (match) {
            const value = parseInt(match[1], 10);
            if (!Number.isNaN(value)) {
              maxId = Math.max(maxId, value);
            }
          }
        });
      });
    });

    return maxId + 1;
  };

  const ensureWordIds = () => {
    if (!window.vocabularyByCategory) return;

    let nextId = buildWordIdSeed();
    Object.values(window.vocabularyByCategory).forEach((series) => {
      if (!Array.isArray(series)) return;
      series.forEach((unit) => {
        if (!unit || !Array.isArray(unit.words)) return;
        unit.words.forEach((word) => {
          if (!word || (typeof word.id === 'string' && word.id.trim())) return;
          const safeWord = typeof word.word === 'string' ? word.word : `word_${nextId}`;
          word.id = `word_${nextId++}_${safeWord.replace(/\s/g, '-')}`;
        });
      });
    });
  };

  const fetchJson = async (source) => {
    const response = await fetch(`${source}?v=${Date.now()}`, { cache: 'no-store' });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${source}`);
    }
    return response.json();
  };

  const loadFromManifest = async (manifestPath) => {
    const safeManifestPath =
      typeof manifestPath === 'string' && manifestPath.trim()
        ? manifestPath
        : './data/manifest/vocabulary-manifest.json';

    let manifest;
    try {
      manifest = await fetchJson(safeManifestPath);
    } catch (error) {
      console.warn('[VocabularyManifestLoader] 清单加载失败，跳过动态词库。', error);
      ensureWordIds();
      return { loadedSeries: 0, loadedUnits: 0 };
    }

    const seriesList = Array.isArray(manifest.series) ? manifest.series : [];
    let loadedSeries = 0;
    let loadedUnits = 0;

    for (const series of seriesList) {
      if (!series || typeof series !== 'object') continue;
      if (typeof series.dataKey !== 'string' || !series.dataKey.trim()) continue;

      const dataKey = series.dataKey.trim();
      upsertSeries({ ...series, dataKey });
      ensureArrayCategory(dataKey);
      loadedSeries += 1;

      const units = Array.isArray(series.units) ? series.units : [];
      for (const unit of units) {
        const unitSource = typeof unit === 'string' ? unit : unit && unit.source;
        if (typeof unitSource !== 'string' || !unitSource.trim()) continue;

        try {
          const rawUnit = await fetchJson(unitSource.trim());
          const normalized = normalizeUnit(rawUnit, unit);
          if (!normalized) {
            console.warn('[VocabularyManifestLoader] 跳过无效词库:', unitSource);
            continue;
          }

          upsertUnit(dataKey, normalized);
          loadedUnits += 1;
        } catch (error) {
          console.warn(`[VocabularyManifestLoader] 词库加载失败: ${unitSource}`, error);
        }
      }
    }

    ensureWordIds();
    return { loadedSeries, loadedUnits };
  };

  window.VocabularyManifestLoader = {
    loadFromManifest,
    ensureWordIds
  };
})();
