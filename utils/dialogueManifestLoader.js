// utils/dialogueManifestLoader.js
// 从 JSON 清单动态加载对话库。

(function () {
  const ensureLibrary = () => {
    if (!Array.isArray(window.DIALOGUE_LIBRARY)) {
      window.DIALOGUE_LIBRARY = [];
    }
    return window.DIALOGUE_LIBRARY;
  };

  const fetchJson = async (source) => {
    const response = await fetch(`${source}?v=${Date.now()}`, { cache: 'no-store' });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${source}`);
    }
    return response.json();
  };

  const normalizeRole = (role) => {
    if (!role || typeof role !== 'object') return null;
    if (typeof role.id !== 'string' || !role.id.trim()) return null;
    return {
      id: role.id.trim(),
      name: typeof role.name === 'string' && role.name.trim() ? role.name.trim() : role.id.trim(),
      avatar: typeof role.avatar === 'string' ? role.avatar : null,
      voice_gender: typeof role.voice_gender === 'string' ? role.voice_gender : ''
    };
  };

  const normalizeLine = (line) => {
    if (!line || typeof line !== 'object') return null;
    if (typeof line.role !== 'string' || !line.role.trim()) return null;
    if (typeof line.text !== 'string' || !line.text.trim()) return null;
    return {
      role: line.role.trim(),
      voice_gender: typeof line.voice_gender === 'string' ? line.voice_gender : '',
      text: line.text.trim(),
      translation: typeof line.translation === 'string' ? line.translation : '',
      audio: typeof line.audio === 'string' ? line.audio : ''
    };
  };

  const normalizeDialogue = (dialogue, fallbackMeta = {}) => {
    if (!dialogue || typeof dialogue !== 'object') return null;
    if (typeof dialogue.id !== 'string' || !dialogue.id.trim()) return null;

    const roles = Array.isArray(dialogue.roles) ? dialogue.roles.map(normalizeRole).filter(Boolean) : [];
    const lines = Array.isArray(dialogue.lines) ? dialogue.lines.map(normalizeLine).filter(Boolean) : [];
    if (lines.length === 0) return null;

    return {
      ...dialogue,
      id: dialogue.id.trim(),
      title: typeof dialogue.title === 'string' ? dialogue.title : dialogue.id.trim(),
      grade: typeof dialogue.grade === 'string' && dialogue.grade.trim()
        ? dialogue.grade.trim()
        : (fallbackMeta.grade || ''),
      semester: typeof dialogue.semester === 'string' && dialogue.semester.trim()
        ? dialogue.semester.trim()
        : (fallbackMeta.semester || ''),
      unit: typeof dialogue.unit === 'string' && dialogue.unit.trim()
        ? dialogue.unit.trim()
        : (fallbackMeta.unit || ''),
      lesson: typeof dialogue.lesson === 'string' ? dialogue.lesson : '',
      scene: typeof dialogue.scene === 'string' ? dialogue.scene : '',
      roles,
      lines
    };
  };

  const upsertDialogues = (dialogues) => {
    const library = ensureLibrary();
    const nextIds = new Set(dialogues.map((item) => item.id));
    const kept = library.filter((item) => item && !nextIds.has(item.id));
    window.DIALOGUE_LIBRARY = [...kept, ...dialogues];
  };

  const normalizeDialogueList = (unitJson, fallbackMeta) => {
    if (Array.isArray(unitJson)) {
      return unitJson.map((item) => normalizeDialogue(item, fallbackMeta)).filter(Boolean);
    }
    if (unitJson && Array.isArray(unitJson.dialogues)) {
      return unitJson.dialogues
        .map((item) => normalizeDialogue(item, {
          grade: unitJson.grade || fallbackMeta.grade,
          semester: unitJson.semester || fallbackMeta.semester,
          unit: unitJson.unit || fallbackMeta.unit
        }))
        .filter(Boolean);
    }
    return [];
  };

  const loadFromManifest = async (manifestPath) => {
    const safeManifestPath =
      typeof manifestPath === 'string' && manifestPath.trim()
        ? manifestPath
        : './data/manifest/dialogue-manifest.json';

    let manifest;
    try {
      manifest = await fetchJson(safeManifestPath);
    } catch (error) {
      console.warn('[DialogueManifestLoader] 清单加载失败，跳过对话数据。', error);
      ensureLibrary();
      return { loadedSeries: 0, loadedDialogues: 0 };
    }

    const seriesList = Array.isArray(manifest.series) ? manifest.series : [];
    let loadedSeries = 0;
    let loadedDialogues = 0;

    // 收集所有需要加载的任务
    const fetchTasks = [];

    for (const series of seriesList) {
      if (!series || typeof series !== 'object') continue;
      const units = Array.isArray(series.units) ? series.units : [];
      loadedSeries += 1;

      for (const unit of units) {
        const source = typeof unit === 'string' ? unit : unit && unit.source;
        if (typeof source !== 'string' || !source.trim()) continue;
        fetchTasks.push({
          source: source.trim(),
          meta: {
            grade: series.grade || series.name || '',
            semester: series.semester || '',
            unit: unit && unit.unit
          }
        });
      }
    }

    // 并行加载所有对话 (Promise.allSettled)
    const results = await Promise.allSettled(
      fetchTasks.map(async ({ source, meta }) => {
        const unitJson = await fetchJson(source);
        return { source, meta, unitJson };
      })
    );

    // 处理结果
    for (const result of results) {
      if (result.status === 'fulfilled') {
        const { source, meta, unitJson } = result.value;
        const dialogues = normalizeDialogueList(unitJson, meta);
        if (dialogues.length === 0) continue;
        upsertDialogues(dialogues);
        loadedDialogues += dialogues.length;
      } else {
        console.warn(`[DialogueManifestLoader] 对话加载失败:`, result.reason);
      }
    }

    console.log(`[DialogueManifestLoader] 并行加载完成: ${loadedDialogues} 个对话`);
    return { loadedSeries, loadedDialogues };
  };

  window.DialogueManifestLoader = {
    loadFromManifest
  };
})();
