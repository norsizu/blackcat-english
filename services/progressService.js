// services/progressService.js - 学习进度管理服务

window.ProgressService = {
    STORAGE_KEY: 'grace_english_progress',
    LEGACY_TEST_HISTORY_KEY: 'grace_test_history',
    SYNC_PATH: '/state/progress',
    DEFAULT_SYNC_CLIENT_ID: 'default',
    syncState: {
        bootstrapStarted: false,
        bootstrapDone: false,
        inFlight: false,
        timer: null,
        pendingData: null
    },
    NON_REPEATABLE_BADGES: new Set([
        'first_checkin',
        'checkin_10',
        'checkin_30',
        'checkin_100',
        'perfect_5',
        'perfect_20',
        'speed_5',
        'vocab_clear',
        'vocab_5',
        'vocab_10',
        'vocab_20',
        'words_50',
        'words_100',
        'words_300',
        'error_clear',
        'resolver_20',
        'dialogue_1',
        'dialogue_10',
        'dialogue_30',
        'dialogue_50',
        'actor',
        'actor_master',
        'exam_first',
        'exam_5',
        'exam_20',
        'exam_90',
        'exam_perfect',
        'plan_creator',
        'plan_finisher',
        'plan_5',
        'gallery_10',
        'gallery_30'
    ]),

    getConfig() {
        return window.APP_CONFIG || {};
    },

    getSyncConfig() {
        const cfg = this.getConfig();
        const enabled = cfg.PROGRESS_SYNC !== false;
        const base = (cfg.ASR_API_URL || '/api').trim().replace(/\/$/, '');
        const clientId = (cfg.PROGRESS_SYNC_CLIENT_ID || this.DEFAULT_SYNC_CLIENT_ID || 'default').trim() || 'default';
        const timeoutMs = Math.max(2000, Number(cfg.PROGRESS_SYNC_TIMEOUT_MS || 8000));
        const debounceMs = Math.max(200, Number(cfg.PROGRESS_SYNC_DEBOUNCE_MS || 1200));
        return {
            enabled,
            base,
            clientId,
            timeoutMs,
            debounceMs
        };
    },

    getSyncEndpointUrl() {
        const cfg = this.getSyncConfig();
        return `${cfg.base}${this.SYNC_PATH}`;
    },

    cloneData(data) {
        return JSON.parse(JSON.stringify(data));
    },

    getIsoNow() {
        return new Date().toISOString();
    },

    getTodayDateKey() {
        return this.getIsoNow().split('T')[0];
    },

    getDateKeyFromIso(isoText) {
        if (typeof isoText !== 'string' || !isoText) return '';
        const parsed = Date.parse(isoText);
        if (!Number.isFinite(parsed)) {
            return isoText.includes('T') ? isoText.split('T')[0] : '';
        }
        return new Date(parsed).toISOString().split('T')[0];
    },

    normalizeDailyDialogueCount(value) {
        const normalized = Math.round(Number(value));
        if (!Number.isFinite(normalized) || normalized < 1) {
            return 3;
        }
        return Math.min(10, normalized);
    },

    calculateSpeedThresholdMinutes(wordCount) {
        const count = Math.max(1, Number(wordCount || 1));
        // 放宽闪电手阈值：按每词约 1.35 分钟计算，兼顾移动端录音/网络延迟。
        const threshold = count * 1.35;
        return Math.max(1.2, Math.round(threshold * 10) / 10);
    },

    getDialogueCountForDay(data, dayKey) {
        if (!data || !Array.isArray(data.dialogueHistory)) return 0;
        const target = typeof dayKey === 'string' && dayKey ? dayKey : this.getTodayDateKey();
        return data.dialogueHistory.reduce((count, record) => {
            if (!record || typeof record !== 'object') return count;
            const recordDay = record.dayKey || this.getDateKeyFromIso(record.completedAt || record.date || '');
            return recordDay === target ? count + 1 : count;
        }, 0);
    },

    toTimestamp(isoText) {
        const value = Date.parse(isoText || '');
        return Number.isFinite(value) ? value : 0;
    },

    getDataUpdatedAt(data) {
        return data && data._meta && typeof data._meta.updatedAt === 'string'
            ? data._meta.updatedAt
            : null;
    },

    markDataUpdatedAt(data, explicitIso) {
        if (!data || typeof data !== 'object') return;
        if (!data._meta || typeof data._meta !== 'object') {
            data._meta = {};
        }
        data._meta.updatedAt = explicitIso || this.getIsoNow();
        if (!data._meta.schemaVersion) {
            data._meta.schemaVersion = 1;
        }
    },

    readJsonFromLocalStorage(key, fallbackValue = null) {
        try {
            const raw = localStorage.getItem(key);
            if (!raw) return fallbackValue;
            return JSON.parse(raw);
        } catch (e) {
            console.warn(`[ProgressService] 读取 localStorage 失败: ${key}`, e);
            return fallbackValue;
        }
    },

    writeJsonToLocalStorage(key, value) {
        try {
            localStorage.setItem(key, JSON.stringify(value));
            return true;
        } catch (e) {
            console.warn(`[ProgressService] 写入 localStorage 失败: ${key}`, e);
            return false;
        }
    },

    mirrorLegacyExamHistory(data) {
        try {
            const history = (data && data.examProgress && Array.isArray(data.examProgress.history))
                ? data.examProgress.history
                : [];
            const legacyHistory = history.slice(0, 20).map((item, index) => ({
                id: item.id || `exam_${index}_${Date.now()}`,
                date: item.date || item.completedAt || this.getIsoNow(),
                score: Number(item.score || 0),
                correct: Number(item.correct || 0),
                wrong: Number(item.wrong || 0),
                details: Array.isArray(item.details) ? item.details : []
            }));
            this.writeJsonToLocalStorage(this.LEGACY_TEST_HISTORY_KEY, legacyHistory);
        } catch (e) {
            console.warn('[ProgressService] 同步 legacy 模考历史失败', e);
        }
    },

    scheduleRemoteSync(data, delayMs) {
        const cfg = this.getSyncConfig();
        if (!cfg.enabled) return;

        this.syncState.pendingData = this.cloneData(data);

        if (this.syncState.timer) {
            clearTimeout(this.syncState.timer);
            this.syncState.timer = null;
        }

        const delay = Number.isFinite(delayMs) ? Math.max(0, delayMs) : cfg.debounceMs;
        this.syncState.timer = setTimeout(() => {
            this.syncState.timer = null;
            this.flushRemoteSync();
        }, delay);
    },

    async fetchWithTimeout(url, options = {}, timeoutMs = 8000) {
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
        try {
            return await fetch(url, {
                ...options,
                signal: controller ? controller.signal : undefined
            });
        } finally {
            if (timer) clearTimeout(timer);
        }
    },

    async pushRemoteData(snapshot) {
        const cfg = this.getSyncConfig();
        if (!cfg.enabled) return false;

        const endpoint = this.getSyncEndpointUrl();
        const payload = {
            client_id: cfg.clientId,
            data: snapshot,
            updated_at: this.getDataUpdatedAt(snapshot) || this.getIsoNow()
        };

        const response = await this.fetchWithTimeout(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        }, cfg.timeoutMs);
        if (!response.ok) {
            throw new Error(`remote_save_failed_${response.status}`);
        }
        return true;
    },

    async pullRemoteData() {
        const cfg = this.getSyncConfig();
        if (!cfg.enabled) return null;

        const endpoint = this.getSyncEndpointUrl();
        const query = `?client_id=${encodeURIComponent(cfg.clientId)}`;
        const response = await this.fetchWithTimeout(`${endpoint}${query}`, {
            method: 'GET'
        }, cfg.timeoutMs);
        if (!response.ok) {
            throw new Error(`remote_load_failed_${response.status}`);
        }
        const payload = await response.json();
        if (!payload || payload.ok === false || !payload.found || !payload.data) {
            return null;
        }
        return {
            data: payload.data,
            updatedAt: payload.updated_at || null
        };
    },

    async flushRemoteSync() {
        const cfg = this.getSyncConfig();
        if (!cfg.enabled || this.syncState.inFlight) return;

        const snapshot = this.syncState.pendingData;
        if (!snapshot) return;

        this.syncState.pendingData = null;
        this.syncState.inFlight = true;
        try {
            await this.pushRemoteData(snapshot);
        } catch (e) {
            console.warn('[ProgressService] 远端保存失败，将稍后重试', e);
            this.scheduleRemoteSync(snapshot, 3000);
        } finally {
            this.syncState.inFlight = false;
        }
    },

    async bootstrapRemoteSync(localData) {
        if (this.syncState.bootstrapStarted) return;
        this.syncState.bootstrapStarted = true;

        const cfg = this.getSyncConfig();
        if (!cfg.enabled) {
            this.syncState.bootstrapDone = true;
            return;
        }

        try {
            const remote = await this.pullRemoteData();
            if (remote && remote.data) {
                const remoteData = remote.data;
                const remoteTs = this.toTimestamp(remote.updatedAt || this.getDataUpdatedAt(remoteData));
                const localTs = this.toTimestamp(this.getDataUpdatedAt(localData));

                if (remoteTs > localTs) {
                    this.normalizeData(remoteData);
                    this.saveData(remoteData, {
                        skipRemote: true,
                        preserveUpdatedAt: true
                    });
                    window.dispatchEvent(new CustomEvent('grace-progress-reloaded', {
                        detail: { source: 'remote', updatedAt: remote.updatedAt || this.getDataUpdatedAt(remoteData) }
                    }));
                } else {
                    this.scheduleRemoteSync(localData, 0);
                }
            } else {
                this.scheduleRemoteSync(localData, 0);
            }
        } catch (e) {
            console.warn('[ProgressService] 远端初始化同步失败，保持本地模式', e);
        } finally {
            this.syncState.bootstrapDone = true;
            if (this.syncState.pendingData) {
                this.scheduleRemoteSync(this.syncState.pendingData, 200);
            }
        }
    },

    // 默认配置
    defaultSettings: {
        dailyWordCount: 10,
        dailyDialogueCount: 3,
        adminPassword: '0000',
        requiredReads: 3,
        masteryThreshold: 5,
        debugMode: false
    },

    // 获取完整进度数据
    getData() {
        let data = this.readJsonFromLocalStorage(this.STORAGE_KEY, null);
        if (!data || typeof data !== 'object') {
            data = this.initializeData();
        }

        if (this.normalizeData(data)) {
            this.saveData(data, { skipRemote: true, preserveUpdatedAt: true });
        }

        if (!this.syncState.bootstrapStarted) {
            this.bootstrapRemoteSync(data);
        }

        return data;
    },

    // 初始化数据
    initializeData() {
        const data = {
            settings: { ...this.defaultSettings },
            vocabularies: {},
            dialogueProgress: {},
            checkInProgress: {},
            examProgress: {},
            customPlanProgress: {},
            errorBook: [],
            badges: [],
            unlockedRewards: [], // 新增: 已解锁奖励
            customPlans: [], // 新增: 自定义专项训练计划
            streakDays: 0,
            lastCheckInDate: null,
            totalWordsLearned: 0,
            _meta: {
                schemaVersion: 1,
                updatedAt: this.getIsoNow()
            }
        };
        this.saveData(data, { skipRemote: true, preserveUpdatedAt: true });
        return data;
    },

    normalizeData(data) {
        let changed = false;

        if (!data.settings || typeof data.settings !== 'object') {
            data.settings = { ...this.defaultSettings };
            changed = true;
        }
        const normalizedDailyDialogueCount = this.normalizeDailyDialogueCount(data.settings.dailyDialogueCount);
        if (data.settings.dailyDialogueCount !== normalizedDailyDialogueCount) {
            data.settings.dailyDialogueCount = normalizedDailyDialogueCount;
            changed = true;
        }
        if (!data.vocabularies || typeof data.vocabularies !== 'object') {
            data.vocabularies = {};
            changed = true;
        }
        if (!Array.isArray(data.errorBook)) {
            data.errorBook = [];
            changed = true;
        }
        if (!Array.isArray(data.badges)) {
            data.badges = [];
            changed = true;
        }
        if (!Array.isArray(data.unlockedRewards)) {
            data.unlockedRewards = [];
            changed = true;
        }
        if (!Array.isArray(data.customPlans)) {
            data.customPlans = [];
            changed = true;
        }
        if (typeof data.streakDays !== 'number') {
            data.streakDays = 0;
            changed = true;
        }
        if (typeof data.lastCheckInDate === 'undefined') {
            data.lastCheckInDate = null;
            changed = true;
        }
        if (typeof data.totalWordsLearned !== 'number') {
            data.totalWordsLearned = 0;
            changed = true;
        }
        if (!Array.isArray(data.dialogueHistory)) {
            data.dialogueHistory = [];
            changed = true;
        }
        if (!data._meta || typeof data._meta !== 'object') {
            data._meta = {
                schemaVersion: 1,
                updatedAt: this.getIsoNow()
            };
            changed = true;
        }
        if (typeof data._meta.schemaVersion !== 'number') {
            data._meta.schemaVersion = 1;
            changed = true;
        }
        if (!data._meta.updatedAt || typeof data._meta.updatedAt !== 'string') {
            data._meta.updatedAt = this.getIsoNow();
            changed = true;
        }

        changed = this.ensureDialogueData(data) || changed;
        changed = this.ensureCheckInData(data) || changed;
        changed = this.ensureExamData(data) || changed;
        changed = this.ensureCustomPlanData(data) || changed;

        // 兼容旧版本：从已有徽章和历史记录回填部分统计字段
        const badgeMap = {};
        (data.badges || []).forEach((badge) => {
            badgeMap[badge.id] = Math.max(1, Number(badge.count || 1));
        });

        if ((data.checkInProgress.totalCompleted || 0) === 0 && badgeMap.first_checkin) {
            data.checkInProgress.totalCompleted = 1;
            changed = true;
        }
        if ((data.checkInProgress.speedCount || 0) < (badgeMap.speed || 0)) {
            data.checkInProgress.speedCount = badgeMap.speed;
            changed = true;
        }
        if ((data.checkInProgress.perfectCount || 0) < (badgeMap.perfect || 0)) {
            data.checkInProgress.perfectCount = badgeMap.perfect;
            changed = true;
        }
        if ((data.checkInProgress.earlyBirdCount || 0) < (badgeMap.early_bird || 0)) {
            data.checkInProgress.earlyBirdCount = badgeMap.early_bird;
            changed = true;
        }
        if ((data.checkInProgress.nightOwlCount || 0) < (badgeMap.night_owl || 0)) {
            data.checkInProgress.nightOwlCount = badgeMap.night_owl;
            changed = true;
        }

        if ((data.examProgress.totalCompleted || 0) === 0) {
            try {
                const history = this.readJsonFromLocalStorage(this.LEGACY_TEST_HISTORY_KEY, []);
                if (Array.isArray(history) && history.length > 0) {
                    const scores = history.map((item) => Number(item.score || 0));
                    data.examProgress.totalCompleted = history.length;
                    data.examProgress.highScore90Count = scores.filter((s) => s >= 90).length;
                    data.examProgress.perfectScoreCount = scores.filter((s) => s >= 100).length;
                    data.examProgress.bestScore = scores.length > 0 ? Math.max(...scores) : 0;
                    data.examProgress.history = history.map((item, idx) => ({
                        id: item.id || `legacy_exam_${idx}_${Date.now()}`,
                        score: Math.max(0, Math.min(100, Math.round(Number(item.score || 0)))),
                        correct: Math.max(0, Math.round(Number(item.correct || 0))),
                        wrong: Math.max(0, Math.round(Number(item.wrong || 0))),
                        total: Math.max(
                            Math.round(Number(item.total || 0)),
                            Math.round(Number(item.correct || 0)) + Math.round(Number(item.wrong || 0))
                        ),
                        details: Array.isArray(item.details) ? item.details : [],
                        date: item.date || item.completedAt || this.getIsoNow(),
                        completedAt: item.completedAt || item.date || this.getIsoNow()
                    }));
                    changed = true;
                }
            } catch (e) {
                // ignore invalid legacy history
            }
        }

        if ((data.customPlanProgress.created || 0) === 0 && Array.isArray(data.customPlans) && data.customPlans.length > 0) {
            data.customPlanProgress.created = data.customPlans.length;
            changed = true;
        }
        if ((data.customPlanProgress.completed || 0) === 0 && Array.isArray(data.customPlans)) {
            const completedCount = data.customPlans.filter((plan) => plan && plan.completed).length;
            if (completedCount > 0) {
                data.customPlanProgress.completed = completedCount;
                changed = true;
            }
        }

        return changed;
    },

    // 确保对话统计结构完整
    ensureDialogueData(data) {
        let changed = false;
        if (!data.dialogueProgress || typeof data.dialogueProgress !== 'object') {
            data.dialogueProgress = {};
            changed = true;
        }
        if (typeof data.dialogueProgress.totalCompleted !== 'number') {
            data.dialogueProgress.totalCompleted = 0;
            changed = true;
        }
        if (typeof data.dialogueProgress.totalCorrect !== 'number') {
            data.dialogueProgress.totalCorrect = 0;
            changed = true;
        }
        if (typeof data.dialogueProgress.totalRetry !== 'number') {
            data.dialogueProgress.totalRetry = 0;
            changed = true;
        }
        if (!data.dialogueProgress.byDialogue || typeof data.dialogueProgress.byDialogue !== 'object') {
            data.dialogueProgress.byDialogue = {};
            changed = true;
        }
        if (!data.dialogueProgress.byRole || typeof data.dialogueProgress.byRole !== 'object') {
            data.dialogueProgress.byRole = {};
            changed = true;
        }
        if (!Array.isArray(data.dialogueHistory)) {
            data.dialogueHistory = [];
            changed = true;
        }
        return changed;
    },

    // 确保打卡统计结构完整
    ensureCheckInData(data) {
        let changed = false;
        if (!data.checkInProgress || typeof data.checkInProgress !== 'object') {
            data.checkInProgress = {};
            changed = true;
        }
        if (typeof data.checkInProgress.totalCompleted !== 'number') {
            data.checkInProgress.totalCompleted = 0;
            changed = true;
        }
        if (typeof data.checkInProgress.perfectCount !== 'number') {
            data.checkInProgress.perfectCount = 0;
            changed = true;
        }
        if (typeof data.checkInProgress.speedCount !== 'number') {
            data.checkInProgress.speedCount = 0;
            changed = true;
        }
        if (typeof data.checkInProgress.earlyBirdCount !== 'number') {
            data.checkInProgress.earlyBirdCount = 0;
            changed = true;
        }
        if (typeof data.checkInProgress.nightOwlCount !== 'number') {
            data.checkInProgress.nightOwlCount = 0;
            changed = true;
        }
        return changed;
    },

    // 确保模考统计结构完整
    ensureExamData(data) {
        let changed = false;
        if (!data.examProgress || typeof data.examProgress !== 'object') {
            data.examProgress = {};
            changed = true;
        }
        if (typeof data.examProgress.totalCompleted !== 'number') {
            data.examProgress.totalCompleted = 0;
            changed = true;
        }
        if (typeof data.examProgress.highScore90Count !== 'number') {
            data.examProgress.highScore90Count = 0;
            changed = true;
        }
        if (typeof data.examProgress.perfectScoreCount !== 'number') {
            data.examProgress.perfectScoreCount = 0;
            changed = true;
        }
        if (typeof data.examProgress.bestScore !== 'number') {
            data.examProgress.bestScore = 0;
            changed = true;
        }
        if (!Array.isArray(data.examProgress.history)) {
            data.examProgress.history = [];
            changed = true;
        }
        return changed;
    },

    // 确保专项计划统计结构完整
    ensureCustomPlanData(data) {
        let changed = false;
        if (!data.customPlanProgress || typeof data.customPlanProgress !== 'object') {
            data.customPlanProgress = {};
            changed = true;
        }
        if (typeof data.customPlanProgress.created !== 'number') {
            data.customPlanProgress.created = 0;
            changed = true;
        }
        if (typeof data.customPlanProgress.completed !== 'number') {
            data.customPlanProgress.completed = 0;
            changed = true;
        }
        return changed;
    },

    // 保存数据
    saveData(data, options = {}) {
        if (!data || typeof data !== 'object') return;

        const skipRemote = !!options.skipRemote;
        const preserveUpdatedAt = !!options.preserveUpdatedAt;

        if (!preserveUpdatedAt || !this.getDataUpdatedAt(data)) {
            this.markDataUpdatedAt(data);
        }

        this.writeJsonToLocalStorage(this.STORAGE_KEY, data);
        this.mirrorLegacyExamHistory(data);

        if (skipRemote) return;

        if (!this.syncState.bootstrapDone) {
            this.syncState.pendingData = this.cloneData(data);
            return;
        }

        this.scheduleRemoteSync(data);
    },

    // 获取设置
    getSettings() {
        const data = this.getData();
        // 合并默认设置和存储的设置，防止旧数据缺少字段
        return { ...this.defaultSettings, ...data.settings };
    },

    isStatisticsMuted() {
        const settings = this.getSettings();
        return !!(settings && settings.debugMode);
    },

    // 更新设置
    updateSettings(newSettings) {
        const data = this.getData();
        data.settings = { ...data.settings, ...newSettings };
        if (Object.prototype.hasOwnProperty.call(newSettings || {}, 'dailyDialogueCount')) {
            data.settings.dailyDialogueCount = this.normalizeDailyDialogueCount(data.settings.dailyDialogueCount);
        }
        this.saveData(data);
    },

    // 验证管理密码
    verifyPassword(password) {
        // 允许新密码 0000 或原设置密码
        return password === '0000' || this.getSettings().adminPassword === password;
    },

    // 获取单词进度
    getWordProgress(vocabularyId, wordId) {
        const data = this.getData();
        if (!data.vocabularies[vocabularyId]) {
            data.vocabularies[vocabularyId] = { wordProgress: {}, completed: false };
        }
        if (!data.vocabularies[vocabularyId].wordProgress[wordId]) {
            data.vocabularies[vocabularyId].wordProgress[wordId] = {
                correctCount: 0,
                mastered: false,
                errorCount: 0,
                lastPractice: null,
                reviewStage: 0,
                nextReviewDate: null
            };
        }
        return data.vocabularies[vocabularyId].wordProgress[wordId];
    },

    // 更新单词进度（答对）
    recordCorrect(vocabularyId, wordId) {
        if (this.isStatisticsMuted()) {
            return this.getWordProgressSnapshot(this.getData(), vocabularyId, wordId);
        }
        const data = this.getData();

        // 确保词库条目存在
        if (!data.vocabularies[vocabularyId]) {
            data.vocabularies[vocabularyId] = { wordProgress: {}, completed: false };
        }
        if (!data.vocabularies[vocabularyId].wordProgress[wordId]) {
            data.vocabularies[vocabularyId].wordProgress[wordId] = {
                correctCount: 0,
                mastered: false,
                errorCount: 0,
                lastPractice: null,
                reviewStage: 0,
                nextReviewDate: null
            };
        }

        const progress = data.vocabularies[vocabularyId].wordProgress[wordId];
        progress.correctCount++;
        progress.lastPractice = new Date().toISOString().split('T')[0];
        let newlyMastered = false;

        // 达到掌握阈值
        if (progress.correctCount >= data.settings.masteryThreshold && !progress.mastered) {
            progress.mastered = true;
            progress.reviewStage = 1;
            progress.nextReviewDate = this.calculateNextReview(1);
            data.totalWordsLearned++;
            newlyMastered = true;
        }

        data.vocabularies[vocabularyId].wordProgress[wordId] = progress;
        this.saveData(data);

        if (newlyMastered) {
            this.checkVocabularyCompletion(vocabularyId);
        }

        // 从错题本移除
        this.removeFromErrorBook(wordId);
        return progress;
    },

    // 记录错误
    recordError(vocabularyId, wordId, word, errorType = 'spelling') {
        if (this.isStatisticsMuted()) {
            return this.getWordProgressSnapshot(this.getData(), vocabularyId, wordId);
        }
        const data = this.getData();

        // 确保词库条目存在
        if (!data.vocabularies[vocabularyId]) {
            data.vocabularies[vocabularyId] = { wordProgress: {}, completed: false };
        }
        if (!data.vocabularies[vocabularyId].wordProgress[wordId]) {
            data.vocabularies[vocabularyId].wordProgress[wordId] = {
                correctCount: 0,
                mastered: false,
                errorCount: 0,
                lastPractice: null,
                reviewStage: 0,
                nextReviewDate: null
            };
        }

        const progress = data.vocabularies[vocabularyId].wordProgress[wordId];
        progress.errorCount++;
        progress.lastPractice = new Date().toISOString().split('T')[0];

        // 添加到错题本
        const existing = data.errorBook.find(e => e.wordId === wordId);
        if (existing) {
            existing.errorCount++;
            existing.lastError = new Date().toISOString();
        } else {
            data.errorBook.push({
                wordId,
                word,
                vocabularyId,
                errorType,
                errorCount: 1,
                consecutiveCorrect: 0,
                resolved: false,
                firstError: new Date().toISOString(),
                lastError: new Date().toISOString()
            });
        }

        data.vocabularies[vocabularyId].wordProgress[wordId] = progress;
        this.saveData(data);
        return progress;
    },

    // 从错题本移除（连续答对3次后）
    removeFromErrorBook(wordId) {
        if (this.isStatisticsMuted()) {
            return;
        }
        const data = this.getData();
        const item = data.errorBook.find(e => e.wordId === wordId && !e.resolved);
        let resolvedNow = false;
        if (item) {
            item.consecutiveCorrect++;
            if (item.consecutiveCorrect >= 3) {
                item.resolved = true;
                resolvedNow = true;
            }
        }
        this.saveData(data);

        if (resolvedNow) {
            const resolvedCount = (data.errorBook || []).filter(e => e.resolved).length;
            if (resolvedCount >= 20) this.checkBadge('resolver_20');

            const activeErrors = (data.errorBook || []).filter(e => !e.resolved).length;
            if (activeErrors === 0 && (data.errorBook || []).length > 0) {
                this.checkBadge('error_clear');
            }
        }
    },

    // 获取错题本（未解决的）
    getActiveErrors() {
        return this.getData().errorBook.filter(e => !e.resolved);
    },

    // 计算下次复习日期（艾宾浩斯）
    calculateNextReview(stage) {
        const intervals = [1, 3, 7, 14, 30]; // 天数
        const days = intervals[Math.min(stage - 1, intervals.length - 1)];
        const date = new Date();
        date.setDate(date.getDate() + days);
        return date.toISOString().split('T')[0];
    },

    // 获取需要复习的单词
    getWordsForReview() {
        const data = this.getData();
        const today = new Date().toISOString().split('T')[0];
        const reviewWords = [];

        for (const vocabId in data.vocabularies) {
            const vocab = data.vocabularies[vocabId];
            for (const wordId in vocab.wordProgress) {
                const progress = vocab.wordProgress[wordId];
                if (progress.mastered && progress.nextReviewDate && progress.nextReviewDate <= today) {
                    reviewWords.push({ vocabId, wordId, ...progress });
                }
            }
        }
        return reviewWords;
    },

    // 复习结果处理
    handleReviewResult(vocabularyId, wordId, success) {
        if (this.isStatisticsMuted()) {
            return;
        }
        const data = this.getData();
        const progress = data.vocabularies[vocabularyId].wordProgress[wordId];

        if (success) {
            progress.reviewStage++;
            if (progress.reviewStage > 5) {
                progress.nextReviewDate = null; // 永久掌握
            } else {
                progress.nextReviewDate = this.calculateNextReview(progress.reviewStage);
            }
        } else {
            // 复习失败，重回学习池
            progress.mastered = false;
            progress.correctCount = 0;
            progress.reviewStage = 0;
            progress.nextReviewDate = null;
        }

        this.saveData(data);
    },

    // 检查词库是否完成
    checkVocabularyCompletion(vocabularyId) {
        if (this.isStatisticsMuted()) {
            return false;
        }
        const data = this.getData();
        const vocab = data.vocabularies[vocabularyId];
        if (!vocab) return false;

        // 检查是否所有词都已掌握
        const allMastered = Object.values(vocab.wordProgress).every(p => p.mastered);
        if (allMastered && Object.keys(vocab.wordProgress).length > 0) {
            vocab.completed = true;
        }
        this.saveData(data);

        const completedCount = Object.values(data.vocabularies || {}).filter(v => v && v.completed).length;
        if (completedCount >= 1) this.checkBadge('vocab_clear');
        if (completedCount >= 5) this.checkBadge('vocab_5');
        if (completedCount >= 10) this.checkBadge('vocab_10');
        if (completedCount >= 20) this.checkBadge('vocab_20');

        const totalWords = Number(data.totalWordsLearned || 0);
        if (totalWords >= 50) this.checkBadge('words_50');
        if (totalWords >= 100) this.checkBadge('words_100');
        if (totalWords >= 300) this.checkBadge('words_300');

        return vocab.completed;
    },

    // 每日打卡
    checkIn() {
        if (this.isStatisticsMuted()) {
            const data = this.getData();
            return {
                success: false,
                muted: true,
                streakDays: Number(data.streakDays || 0),
                message: '测试模式：不计入打卡统计'
            };
        }
        const data = this.getData();
        const today = this.getTodayDateKey();

        if (data.lastCheckInDate === today) {
            return { success: false, message: '今天已打卡' };
        }

        const yesterday = new Date();
        yesterday.setUTCDate(yesterday.getUTCDate() - 1);
        const yesterdayStr = yesterday.toISOString().split('T')[0];

        if (data.lastCheckInDate === yesterdayStr) {
            data.streakDays++;
        } else {
            data.streakDays = 1;
        }

        data.lastCheckInDate = today;
        this.saveData(data);

        // 检查连续打卡徽章
        const streakBadges = this.checkStreakBadges(data.streakDays);

        return { success: true, streakDays: data.streakDays, streakBadges };
    },

    // 检查连续打卡徽章
    checkStreakBadges(streak) {
        if (this.isStatisticsMuted()) return [];
        const unlocked = [];
        if (streak % 7 === 0) unlocked.push(this.awardBadge('streak_7'));
        if (streak % 30 === 0) unlocked.push(this.awardBadge('streak_30'));
        if (streak % 100 === 0) unlocked.push(this.awardBadge('streak_100'));
        return unlocked.filter(Boolean);
    },

    hasBadge(badgeId) {
        const data = this.getData();
        return (data.badges || []).some(b => b.id === badgeId);
    },

    // 检查并授予徽章
    checkBadge(badgeId) {
        if (this.isStatisticsMuted()) return null;
        const data = this.getData();
        const badge = data.badges.find(b => b.id === badgeId);

        // 里程碑徽章只授予一次
        if (this.NON_REPEATABLE_BADGES.has(badgeId) && badge) return null;

        return this.awardBadge(badgeId);
    },

    // 授予徽章
    awardBadge(badgeId) {
        if (this.isStatisticsMuted()) return null;
        const data = this.getData();
        const existing = data.badges.find(b => b.id === badgeId);

        if (existing) {
            existing.count++;
            existing.dates.push(new Date().toISOString());
        } else {
            data.badges.push({
                id: badgeId,
                count: 1,
                dates: [new Date().toISOString()]
            });
        }

        this.saveData(data);
        return badgeId;
    },

    // 统一打卡结算入口
    recordCheckInSession(payload = {}) {
        const wordCount = Math.max(1, Number(payload.wordCount || 10));
        const durationMinutes = Math.max(0, Number(payload.durationMinutes || 0));
        const speedThreshold = this.calculateSpeedThresholdMinutes(wordCount);

        if (this.isStatisticsMuted()) {
            const data = this.getData();
            this.ensureCheckInData(data);
            return {
                success: true,
                checkInSuccess: false,
                muted: true,
                streakDays: Number(data.streakDays || 0),
                message: '测试模式：本次练习不计入统计',
                reward: null,
                unlockedBadges: [],
                checkInProgress: { ...data.checkInProgress },
                durationMinutes,
                speedThreshold,
                isSpeed: false
            };
        }

        const checkInResult = this.checkIn();
        const checkInSuccess = !!checkInResult.success;

        const data = this.getData();
        this.ensureCheckInData(data);

        data.checkInProgress.totalCompleted += 1;

        const isPerfect = !!payload.isPerfect;
        const isSpeed = payload.isSpeed === true || (durationMinutes > 0 && durationMinutes <= speedThreshold);
        const hour = Number.isFinite(payload.hour) ? payload.hour : new Date().getHours();
        const isNightOwl = hour >= 22;
        const isEarlyBird = hour < 6;

        if (isPerfect) data.checkInProgress.perfectCount += 1;
        if (isSpeed) data.checkInProgress.speedCount += 1;
        if (isEarlyBird) data.checkInProgress.earlyBirdCount += 1;
        if (isNightOwl) data.checkInProgress.nightOwlCount += 1;

        this.saveData(data);

        const unlockedBadges = [];
        if (checkInSuccess && Array.isArray(checkInResult.streakBadges)) {
            checkInResult.streakBadges.forEach((badgeId) => {
                if (badgeId && !unlockedBadges.includes(badgeId)) {
                    unlockedBadges.push(badgeId);
                }
            });
        }
        const tryBadge = (badgeId) => {
            const awarded = this.checkBadge(badgeId);
            if (awarded && !unlockedBadges.includes(awarded)) {
                unlockedBadges.push(awarded);
            }
        };

        if (checkInSuccess || data.checkInProgress.totalCompleted === 1) {
            tryBadge('first_checkin');
        }

        if (isPerfect) tryBadge('perfect');
        if (isSpeed) tryBadge('speed');
        if (isNightOwl) tryBadge('night_owl');
        if (isEarlyBird) tryBadge('early_bird');

        const chance = Number(payload.luckyChance);
        const luckyChance = Number.isFinite(chance) ? chance : 0.01;
        if (Math.random() < luckyChance) tryBadge('lucky');

        const checkInTotal = data.checkInProgress.totalCompleted || 0;
        const perfectCount = data.checkInProgress.perfectCount || 0;
        const speedCount = data.checkInProgress.speedCount || 0;

        if (checkInTotal >= 10) tryBadge('checkin_10');
        if (checkInTotal >= 30) tryBadge('checkin_30');
        if (checkInTotal >= 100) tryBadge('checkin_100');

        if (perfectCount >= 5) tryBadge('perfect_5');
        if (perfectCount >= 20) tryBadge('perfect_20');

        if (speedCount >= 5) tryBadge('speed_5');

        const reward = payload.skipReward ? null : this.unlockReward();
        if (reward) {
            const rewardCount = this.getUnlockedRewards().length;
            if (rewardCount >= 10) tryBadge('gallery_10');
            if (rewardCount >= 30) tryBadge('gallery_30');
        }

        return {
            success: true,
            checkInSuccess,
            streakDays: checkInSuccess ? checkInResult.streakDays : data.streakDays,
            message: checkInSuccess ? '打卡成功' : (checkInResult.message || '今天已打卡'),
            reward,
            unlockedBadges,
            checkInProgress: { ...data.checkInProgress },
            durationMinutes,
            speedThreshold,
            isSpeed
        };
    },

    // 统一模考结算入口
    recordMockExamResult(payload = {}) {
        if (this.isStatisticsMuted()) {
            const data = this.getData();
            this.ensureExamData(data);
            return {
                muted: true,
                unlockedBadges: [],
                stats: { ...data.examProgress }
            };
        }
        const data = this.getData();
        this.ensureExamData(data);

        const score = Math.max(0, Math.min(100, Math.round(Number(payload.score || 0))));
        const correct = Math.max(0, Math.round(Number(payload.correct || 0)));
        const wrong = Math.max(0, Math.round(Number(payload.wrong || 0)));
        const total = Math.max(correct + wrong, Math.round(Number(payload.total || 0)));
        const details = Array.isArray(payload.details) ? payload.details : [];
        const now = new Date().toISOString();

        data.examProgress.totalCompleted += 1;
        if (score >= 90) data.examProgress.highScore90Count += 1;
        if (score >= 100) data.examProgress.perfectScoreCount += 1;
        data.examProgress.bestScore = Math.max(Number(data.examProgress.bestScore || 0), score);

        data.examProgress.history.unshift({
            id: `exam_${Date.now()}`,
            score,
            correct,
            wrong,
            total,
            details,
            date: now,
            completedAt: now
        });
        if (data.examProgress.history.length > 50) {
            data.examProgress.history = data.examProgress.history.slice(0, 50);
        }

        this.saveData(data);

        const unlockedBadges = [];
        const tryBadge = (badgeId) => {
            const awarded = this.checkBadge(badgeId);
            if (awarded && !unlockedBadges.includes(awarded)) {
                unlockedBadges.push(awarded);
            }
        };

        if (data.examProgress.totalCompleted >= 1) tryBadge('exam_first');
        if (data.examProgress.totalCompleted >= 5) tryBadge('exam_5');
        if (data.examProgress.totalCompleted >= 20) tryBadge('exam_20');
        if (data.examProgress.highScore90Count >= 1) tryBadge('exam_90');
        if (data.examProgress.perfectScoreCount >= 1) tryBadge('exam_perfect');

        return {
            unlockedBadges,
            stats: { ...data.examProgress }
        };
    },

    // 获取所有徽章
    getBadges() {
        return this.getData().badges || [];
    },

    // 获取已解锁奖励
    getUnlockedRewards() {
        return this.getData().unlockedRewards || [];
    },

    getRewardSeriesConfig() {
        const configured = (typeof window !== 'undefined' && Array.isArray(window.REWARD_SERIES))
            ? window.REWARD_SERIES
            : [];

        const normalized = configured
            .filter((series) => series && typeof series.id === 'string' && series.id.trim())
            .map((series) => {
                const total = Math.max(0, Math.round(Number(series.total || 0)));
                const format = typeof series.format === 'string' && series.format.trim()
                    ? series.format.trim().replace(/^\./, '').toLowerCase()
                    : 'jpg';
                return {
                    id: series.id.trim(),
                    total,
                    format,
                    unlockType: typeof series.unlockType === 'string' ? series.unlockType : 'random'
                };
            })
            .filter((series) => series.total > 0);

        if (normalized.length > 0) {
            return normalized;
        }

        return [{
            id: 'hei',
            total: 48,
            format: 'jpg',
            unlockType: 'random'
        }];
    },

    buildRewardImageId(index, total, format) {
        const width = Math.max(2, String(Math.max(1, Number(total) || 1)).length);
        return `${String(index).padStart(width, '0')}.${format}`;
    },

    // 解锁新奖励 (返回解锁的图片信息，如果没有可解锁的则返回null)
    unlockReward() {
        if (this.isStatisticsMuted()) {
            return null;
        }

        const data = this.getData();
        const unlocked = data.unlockedRewards || []; // 防御旧数据
        const seriesList = this.getRewardSeriesConfig();

        const availableBySeries = seriesList.map((series) => {
            const ownedIds = new Set(
                unlocked
                    .filter((item) => item && item.series === series.id)
                    .map((item) => item.id)
            );
            const availableIds = [];
            for (let i = 1; i <= series.total; i++) {
                const imageId = this.buildRewardImageId(i, series.total, series.format);
                if (!ownedIds.has(imageId)) {
                    availableIds.push(imageId);
                }
            }
            return { series, availableIds };
        }).filter((item) => item.availableIds.length > 0);

        if (availableBySeries.length === 0) return null; // 全部收集齐了

        // 按剩余数量加权随机一个系列
        const totalWeight = availableBySeries.reduce((sum, item) => sum + item.availableIds.length, 0);
        let random = Math.random() * totalWeight;
        let selected = availableBySeries[availableBySeries.length - 1];
        for (const item of availableBySeries) {
            random -= item.availableIds.length;
            if (random <= 0) {
                selected = item;
                break;
            }
        }

        const newId = selected.availableIds[Math.floor(Math.random() * selected.availableIds.length)];
        const newReward = {
            series: selected.series.id,
            id: newId,
            date: new Date().toISOString()
        };

        // 确保数组存在
        if (!data.unlockedRewards) data.unlockedRewards = [];
        data.unlockedRewards.push(newReward);

        this.saveData(data);
        return newReward;
    },

    // 获取统计数据
    getStats() {
        const data = this.getData();
        this.ensureDialogueData(data);
        this.ensureCheckInData(data);
        this.ensureExamData(data);
        this.ensureCustomPlanData(data);
        this.saveData(data);
        // 防御性编程：处理旧数据可能缺少的字段
        const errorBook = data.errorBook || [];
        const badges = data.badges || [];
        return {
            totalWordsLearned: data.totalWordsLearned || 0,
            streakDays: data.streakDays || 0,
            errorBookSize: errorBook.filter(e => !e.resolved).length,
            badgesCount: badges.length,
            dialoguesCompleted: data.dialogueProgress.totalCompleted || 0,
            lastCheckIn: data.lastCheckInDate || null
        };
    },

    // 获取单元掌握统计（管理后台可视化）
    getUnitMasteryStats(options = {}) {
        const includeWords = options.includeWords !== false;
        const data = this.getData();
        const byCategory = window.vocabularyByCategory || {};
        const categoryStats = [];

        Object.keys(byCategory).forEach((category) => {
            const units = Array.isArray(byCategory[category]) ? byCategory[category] : [];
            const unitStats = [];

            units.forEach((unit, idx) => {
                const words = Array.isArray(unit && unit.words) ? unit.words : [];
                if (words.length === 0) return;

                const vocabularyId = `${category}_${idx}`;
                let masteredWords = 0;
                let practicedWords = 0;
                let correctAttempts = 0;
                let errorAttempts = 0;
                let lastPractice = null;
                const wordStats = [];

                words.forEach((word) => {
                    const progress = this.getWordProgressSnapshot(data, vocabularyId, word.id);
                    const correctCount = Number(progress.correctCount || 0);
                    const errorCount = Number(progress.errorCount || 0);
                    const totalAttempts = correctCount + errorCount;

                    if (progress.mastered) masteredWords += 1;
                    if (totalAttempts > 0) practicedWords += 1;
                    correctAttempts += correctCount;
                    errorAttempts += errorCount;

                    const practiceDate = progress.lastPractice || null;
                    if (practiceDate && (!lastPractice || practiceDate > lastPractice)) {
                        lastPractice = practiceDate;
                    }

                    if (includeWords) {
                        wordStats.push({
                            wordId: word.id,
                            word: word.word || '',
                            translation: word.translation || '',
                            mastered: !!progress.mastered,
                            correctCount,
                            errorCount,
                            totalAttempts,
                            lastPractice: practiceDate
                        });
                    }
                });

                const totalWords = words.length;
                const totalAttempts = correctAttempts + errorAttempts;
                unitStats.push({
                    vocabularyId,
                    category,
                    unitIndex: idx + 1,
                    unitName: unit.subCategory || `Unit ${idx + 1}`,
                    totalWords,
                    masteredWords,
                    practicedWords,
                    masteryPercent: totalWords > 0 ? Math.round((masteredWords / totalWords) * 100) : 0,
                    practicedPercent: totalWords > 0 ? Math.round((practicedWords / totalWords) * 100) : 0,
                    correctAttempts,
                    errorAttempts,
                    totalAttempts,
                    lastPractice,
                    wordStats: includeWords ? wordStats : undefined
                });
            });

            if (unitStats.length === 0) return;

            const categoryTotals = unitStats.reduce((acc, unit) => {
                acc.totalWords += unit.totalWords;
                acc.masteredWords += unit.masteredWords;
                acc.practicedWords += unit.practicedWords;
                acc.correctAttempts += unit.correctAttempts;
                acc.errorAttempts += unit.errorAttempts;
                if (unit.lastPractice && (!acc.lastPractice || unit.lastPractice > acc.lastPractice)) {
                    acc.lastPractice = unit.lastPractice;
                }
                return acc;
            }, {
                totalWords: 0,
                masteredWords: 0,
                practicedWords: 0,
                correctAttempts: 0,
                errorAttempts: 0,
                lastPractice: null
            });

            categoryStats.push({
                category,
                unitCount: unitStats.length,
                totalWords: categoryTotals.totalWords,
                masteredWords: categoryTotals.masteredWords,
                practicedWords: categoryTotals.practicedWords,
                masteryPercent: categoryTotals.totalWords > 0
                    ? Math.round((categoryTotals.masteredWords / categoryTotals.totalWords) * 100)
                    : 0,
                practicedPercent: categoryTotals.totalWords > 0
                    ? Math.round((categoryTotals.practicedWords / categoryTotals.totalWords) * 100)
                    : 0,
                correctAttempts: categoryTotals.correctAttempts,
                errorAttempts: categoryTotals.errorAttempts,
                totalAttempts: categoryTotals.correctAttempts + categoryTotals.errorAttempts,
                lastPractice: categoryTotals.lastPractice,
                units: unitStats
            });
        });

        const totals = categoryStats.reduce((acc, category) => {
            acc.unitCount += category.unitCount;
            acc.totalWords += category.totalWords;
            acc.masteredWords += category.masteredWords;
            acc.practicedWords += category.practicedWords;
            acc.correctAttempts += category.correctAttempts;
            acc.errorAttempts += category.errorAttempts;
            if (category.lastPractice && (!acc.lastPractice || category.lastPractice > acc.lastPractice)) {
                acc.lastPractice = category.lastPractice;
            }
            return acc;
        }, {
            unitCount: 0,
            totalWords: 0,
            masteredWords: 0,
            practicedWords: 0,
            correctAttempts: 0,
            errorAttempts: 0,
            lastPractice: null
        });

        return {
            categories: categoryStats,
            totals: {
                ...totals,
                masteryPercent: totals.totalWords > 0 ? Math.round((totals.masteredWords / totals.totalWords) * 100) : 0,
                practicedPercent: totals.totalWords > 0 ? Math.round((totals.practicedWords / totals.totalWords) * 100) : 0,
                totalAttempts: totals.correctAttempts + totals.errorAttempts
            },
            generatedAt: new Date().toISOString()
        };
    },

    // 记录一次完整对话练习
    recordDialogueCompletion(payload = {}) {
        if (this.isStatisticsMuted()) {
            const data = this.getData();
            this.ensureDialogueData(data);
            return {
                muted: true,
                record: {
                    id: `dialogue_preview_${Date.now()}`,
                    dialogueId: payload.dialogueId || 'unknown_dialogue',
                    dialogueTitle: payload.dialogueTitle || '未命名对话',
                    correct: Math.max(0, Number(payload.correct || 0)),
                    retry: Math.max(0, Number(payload.retry || 0)),
                    durationSec: Math.max(0, Number(payload.durationSec || 0)),
                    completedAt: new Date().toISOString()
                },
                reward: null,
                unlockedBadges: [],
                stats: { ...data.dialogueProgress }
            };
        }
        const data = this.getData();
        this.ensureDialogueData(data);

        const now = new Date();
        const dialogueId = payload.dialogueId || 'unknown_dialogue';
        const dialogueTitle = payload.dialogueTitle || '未命名对话';
        const grade = payload.grade || '';
        const semester = payload.semester || '';
        const unit = payload.unit || '';
        const lesson = payload.lesson || '';
        const scene = payload.scene || '';
        const correct = Math.max(0, Number(payload.correct || 0));
        const retry = Math.max(0, Number(payload.retry || 0));
        const durationSec = Math.max(0, Number(payload.durationSec || 0));
        const roleCompletedCounts = payload.roleCompletedCounts || {};

        data.dialogueProgress.totalCompleted += 1;
        data.dialogueProgress.totalCorrect += correct;
        data.dialogueProgress.totalRetry += retry;

        if (!data.dialogueProgress.byDialogue[dialogueId]) {
            data.dialogueProgress.byDialogue[dialogueId] = {
                id: dialogueId,
                title: dialogueTitle,
                count: 0,
                lastCompletedAt: null
            };
        }
        data.dialogueProgress.byDialogue[dialogueId].count += 1;
        data.dialogueProgress.byDialogue[dialogueId].lastCompletedAt = now.toISOString();

        Object.keys(roleCompletedCounts).forEach(roleId => {
            const add = Math.max(0, Number(roleCompletedCounts[roleId] || 0));
            if (!data.dialogueProgress.byRole[roleId]) {
                data.dialogueProgress.byRole[roleId] = 0;
            }
            data.dialogueProgress.byRole[roleId] += add;
        });

        const historyRecord = {
            id: `dialogue_${Date.now()}`,
            dialogueId,
            dialogueTitle,
            grade,
            semester,
            unit,
            lesson,
            scene,
            correct,
            retry,
            durationSec,
            dayKey: this.getTodayDateKey(),
            completedAt: now.toISOString()
        };
        data.dialogueHistory.unshift(historyRecord);
        if (data.dialogueHistory.length > 50) {
            data.dialogueHistory = data.dialogueHistory.slice(0, 50);
        }

        this.saveData(data);

        const unlockedBadges = [];
        const tryBadge = (badgeId) => {
            const awarded = this.checkBadge(badgeId);
            if (awarded && !unlockedBadges.includes(awarded)) {
                unlockedBadges.push(awarded);
            }
        };

        const totalCompleted = data.dialogueProgress.totalCompleted || 0;
        if (totalCompleted >= 1) tryBadge('dialogue_1');
        if (totalCompleted >= 10) tryBadge('dialogue_10');
        if (totalCompleted >= 30) tryBadge('dialogue_30');
        if (totalCompleted >= 50) tryBadge('dialogue_50');

        const roleA = data.dialogueProgress.byRole.A || 0;
        const roleB = data.dialogueProgress.byRole.B || 0;
        if (roleA >= 10 && roleB >= 10) tryBadge('actor');
        if (roleA >= 30 && roleB >= 30) tryBadge('actor_master');

        const reward = this.unlockReward();

        if (reward) {
            const rewardCount = this.getUnlockedRewards().length;
            if (rewardCount >= 10) tryBadge('gallery_10');
            if (rewardCount >= 30) tryBadge('gallery_30');
        }

        return {
            record: historyRecord,
            reward,
            unlockedBadges,
            stats: this.getDialogueStats()
        };
    },

    // 获取对话统计
    getDialogueStats() {
        const data = this.getData();
        this.ensureDialogueData(data);
        this.saveData(data);

        return {
            totalCompleted: data.dialogueProgress.totalCompleted || 0,
            totalCorrect: data.dialogueProgress.totalCorrect || 0,
            totalRetry: data.dialogueProgress.totalRetry || 0,
            byRole: { ...(data.dialogueProgress.byRole || {}) },
            byDialogue: { ...(data.dialogueProgress.byDialogue || {}) }
        };
    },

    // 获取对话历史（默认最近20条）
    getDialogueHistory(limit = 20) {
        const data = this.getData();
        this.ensureDialogueData(data);
        this.saveData(data);
        return (data.dialogueHistory || []).slice(0, Math.max(1, limit));
    },

    // 检查今日是否已完成打卡
    isDailyGoalComplete() {
        return this.getDailyMissionStatus().complete;
    },

    getDailyMissionStatus() {
        const data = this.getData();
        const settings = this.getSettings();
        const today = this.getTodayDateKey();
        const dialogueLibrary = (typeof window !== 'undefined' && Array.isArray(window.DIALOGUE_LIBRARY))
            ? window.DIALOGUE_LIBRARY
            : [];
        const dialogueAvailable = dialogueLibrary.some((item) => item && Array.isArray(item.lines) && item.lines.length > 0);
        const dialogueRequired = dialogueAvailable ? this.normalizeDailyDialogueCount(settings.dailyDialogueCount) : 0;
        const dialogueCompleted = dialogueAvailable ? this.getDialogueCountForDay(data, today) : 0;
        const wordDone = data.lastCheckInDate === today;
        const dialogueDone = !dialogueAvailable || dialogueCompleted >= dialogueRequired;

        return {
            date: today,
            wordDone,
            dialogueAvailable,
            dialogueDone,
            dialogueCompleted,
            dialogueRequired,
            complete: wordDone && dialogueDone
        };
    },

    normalizeWordKey(wordText) {
        if (typeof wordText !== 'string') return '';
        return wordText.trim().toLowerCase().replace(/\s+/g, ' ');
    },

    getWordProgressSnapshot(data, vocabularyId, wordId) {
        const vocab = data && data.vocabularies && data.vocabularies[vocabularyId];
        const progress = vocab && vocab.wordProgress ? vocab.wordProgress[wordId] : null;
        if (progress) return progress;
        return {
            correctCount: 0,
            mastered: false,
            errorCount: 0,
            lastPractice: null,
            reviewStage: 0,
            nextReviewDate: null
        };
    },

    buildGlobalWordIndex(data) {
        const index = {};
        const byCategory = window.vocabularyByCategory || {};

        Object.keys(byCategory).forEach((category) => {
            const units = byCategory[category];
            if (!Array.isArray(units)) return;

            units.forEach((unit, idx) => {
                if (!unit || !Array.isArray(unit.words)) return;
                const vocabularyId = `${category}_${idx}`;

                unit.words.forEach((word) => {
                    if (!word || !word.id) return;
                    const key = this.normalizeWordKey(word.word);
                    if (!key) return;

                    if (!index[key]) {
                        index[key] = {
                            total: 0,
                            mastered: 0,
                            entries: []
                        };
                    }

                    const progress = this.getWordProgressSnapshot(data, vocabularyId, word.id);
                    index[key].total += 1;
                    if (progress.mastered) {
                        index[key].mastered += 1;
                    }
                    index[key].entries.push({ vocabularyId, wordId: word.id });
                });
            });
        });

        return index;
    },

    getGlobalWordHint(word, vocabularyId, globalIndex, localProgress) {
        const key = this.normalizeWordKey(word && word.word);
        if (!key || !globalIndex[key]) {
            return {
                duplicateCount: 1,
                masteredElsewhere: false
            };
        }

        const stats = globalIndex[key];
        const localMasteredOffset = localProgress && localProgress.mastered ? 1 : 0;
        return {
            duplicateCount: Math.max(1, stats.total),
            masteredElsewhere: (stats.mastered - localMasteredOffset) > 0
        };
    },

    weightedSample(items, takeCount, getWeight) {
        const targetCount = Math.max(0, Math.min(takeCount, items.length));
        if (targetCount <= 0) return [];

        const pool = [...items];
        const result = [];

        while (result.length < targetCount && pool.length > 0) {
            const weights = pool.map((item) => {
                const raw = Number(getWeight(item));
                if (!Number.isFinite(raw)) return 0.01;
                return Math.max(0.01, raw);
            });

            const total = weights.reduce((sum, value) => sum + value, 0);
            let random = Math.random() * total;
            let pickedIndex = pool.length - 1;

            for (let i = 0; i < pool.length; i++) {
                random -= weights[i];
                if (random <= 0) {
                    pickedIndex = i;
                    break;
                }
            }

            result.push(pool[pickedIndex]);
            pool.splice(pickedIndex, 1);
        }

        return result;
    },

    // 混池抽词：已在其他词库掌握的同词，抽中权重显著降低（但不为0）
    selectMixedWords(wordList, desiredCount) {
        const data = this.getData();
        const count = Math.max(1, Math.min(desiredCount, wordList.length));
        const today = new Date().toISOString().split('T')[0];
        const globalIndex = this.buildGlobalWordIndex(data);
        const activeErrors = (data.errorBook || []).filter((e) => !e.resolved);

        const pool = this.weightedSample(wordList, count, (word) => {
            const sourceVocabId = word.sourceVocabId || '';
            const local = sourceVocabId ? this.getWordProgressSnapshot(data, sourceVocabId, word.id) : {
                mastered: false,
                correctCount: 0,
                lastPractice: null,
                nextReviewDate: null
            };
            const hint = this.getGlobalWordHint(word, sourceVocabId, globalIndex, local);
            const hasActiveError = activeErrors.some((e) => e.wordId === word.id && (!sourceVocabId || e.vocabularyId === sourceVocabId));
            const reviewDue = !!(local.mastered && local.nextReviewDate && local.nextReviewDate <= today);
            const practicedToday = local.lastPractice === today;

            let weight = 1;

            if (hasActiveError) {
                weight = 3.2;
            } else if (!local.mastered) {
                weight = hint.masteredElsewhere ? 0.35 : 1.6;
            } else if (reviewDue) {
                weight = 0.9;
            } else {
                weight = 0.12;
            }

            if (practicedToday) {
                weight *= 0.65;
            }

            if (hint.duplicateCount > 1) {
                weight *= (1 / Math.min(hint.duplicateCount, 3));
            }

            return weight;
        });

        return pool;
    },

    // 选择今日练习单词
    selectDailyWords(vocabularyId, wordList) {
        const data = this.getData();
        const settings = this.getSettings(); // 使用 getSettings 确保默认值正确合并
        const today = new Date().toISOString().split('T')[0];
        // 测试/调试模式下统一选2个词，便于快速走完整流程
        const count = settings.debugMode ? Math.min(2, wordList.length) : settings.dailyWordCount;
        console.log('[selectDailyWords] debugMode:', settings.debugMode, '| count:', count);
        const errors = (data.errorBook || []).filter((e) => !e.resolved && e.vocabularyId === vocabularyId);
        const globalIndex = this.buildGlobalWordIndex(data);

        // 优先从错题本选择，分散在2-3次
        const errorWordsToAdd = Math.min(Math.ceil(errors.length / 3), Math.floor(count / 3));
        const errorWordIds = errors.slice(0, errorWordsToAdd).map(e => e.wordId);

        // 辅助函数：根据是否今日已练过滤
        const getCandidates = (sourceList) => {
            return sourceList.filter(w => !errorWordIds.includes(w.id));
        };

        const allUnmastered = getCandidates(wordList.filter((w) => {
            const p = this.getWordProgressSnapshot(data, vocabularyId, w.id);
            return !p.mastered;
        }));

        // 优先选择今日未练习的
        const unmasteredNotToday = allUnmastered.filter((w) => {
            const p = this.getWordProgressSnapshot(data, vocabularyId, w.id);
            return p.lastPractice !== today;
        });

        const unmasteredToday = allUnmastered.filter((w) => {
            const p = this.getWordProgressSnapshot(data, vocabularyId, w.id);
            return p.lastPractice === today;
        });

        const allMastered = getCandidates(wordList.filter((w) => {
            const p = this.getWordProgressSnapshot(data, vocabularyId, w.id);
            return p.mastered;
        }));

        const freshUnmasteredNotToday = [];
        const transferUnmasteredNotToday = [];

        unmasteredNotToday.forEach((w) => {
            const p = this.getWordProgressSnapshot(data, vocabularyId, w.id);
            const hint = this.getGlobalWordHint(w, vocabularyId, globalIndex, p);
            if (hint.masteredElsewhere) {
                transferUnmasteredNotToday.push(w);
            } else {
                freshUnmasteredNotToday.push(w);
            }
        });

        const dueReviewWords = this.getWordsForReview()
            .filter((r) => r.vocabId === vocabularyId)
            .map((r) => wordList.find((w) => w.id === r.wordId))
            .filter(Boolean);

        const transferQuota = freshUnmasteredNotToday.length > 0
            ? Math.max(1, Math.floor(count * 0.25))
            : count;
        const transferSelected = this.weightedSample(
            transferUnmasteredNotToday,
            Math.min(transferQuota, transferUnmasteredNotToday.length),
            () => 1
        );

        // SMART SELECTION LOGIC v2
        // 1. Core Selection: Errors + Fresh Unmastered + 少量跨库已熟词 + Review Due
        const coreCandidates = [
            ...errors.map(e => wordList.find(w => w.id === e.wordId)),
            ...this.shuffleArray(freshUnmasteredNotToday),
            ...this.shuffleArray(transferSelected),
            ...this.shuffleArray(dueReviewWords)
        ].filter(Boolean); // Filter out potential undefineds

        // Remove duplicates (e.g. error words might appear in unmastered)
        const uniqueCore = Array.from(new Set(coreCandidates.map(w => w.id)))
            .map(id => coreCandidates.find(w => w.id === id))
            .slice(0, count);

        const fillUpToTarget = (seedList) => {
            const base = seedList.slice(0, count);
            const missing = Math.max(0, count - base.length);
            if (missing <= 0) return base;

            const pickedIds = new Set(base.map((w) => w.id));
            const extraPool = wordList.filter((w) => !pickedIds.has(w.id));
            if (extraPool.length === 0) return base;

            const extras = this.weightedSample(extraPool, missing, (w) => {
                const p = this.getWordProgressSnapshot(data, vocabularyId, w.id);
                const hint = this.getGlobalWordHint(w, vocabularyId, globalIndex, p);
                let weight = p.mastered ? 0.38 : 1.25;

                if (p.lastPractice === today) {
                    weight *= 0.68;
                }
                if (hint.masteredElsewhere && !p.mastered) {
                    weight *= 0.4;
                }
                if (hint.duplicateCount > 1) {
                    weight *= (1 / Math.min(hint.duplicateCount, 3));
                }
                return weight;
            });

            return [...base, ...extras];
        };

        // 2. Decision Point
        // If we found core work (Errors/New/Review), use it first, then补齐到设定数量。
        if (uniqueCore.length > 0) {
            return fillUpToTarget(uniqueCore);
        }

        // 3. "All Done" / Review Mode
        // If uniqueCore is empty, it means the user has finished all "Due" work for today.
        // If they clicked start again, they represent "Excessive/Extra Practice".
        // In this case, we return a RANDOM SUBSET (e.g. 5 words) to keep it light, rather than the full set.

        const reviewSize = Math.max(1, count);
        const allAvailable = [...unmasteredToday, ...allMastered];

        // 额外练习时同样降权：跨库已熟词和重复词，出现概率降低
        const sampled = this.weightedSample(allAvailable, reviewSize, (w) => {
            const p = this.getWordProgressSnapshot(data, vocabularyId, w.id);
            const hint = this.getGlobalWordHint(w, vocabularyId, globalIndex, p);
            let weight = p.mastered ? 0.4 : 1;
            if (hint.masteredElsewhere && !p.mastered) {
                weight *= 0.35;
            }
            if (hint.duplicateCount > 1) {
                weight *= (1 / Math.min(hint.duplicateCount, 3));
            }
            return weight;
        });
        if (sampled.length > 0) return sampled;
        return this.shuffleArray(wordList).slice(0, Math.max(1, Math.min(count, wordList.length)));
    },

    // 洗牌
    shuffleArray(arr) {
        const array = [...arr];
        for (let i = array.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [array[i], array[j]] = [array[j], array[i]];
        }
        return array;
    },

    // 重置指定词库进度
    resetVocabularyProgress(vocabularyId) {
        const data = this.getData();
        if (!vocabularyId) return false;

        const existing = data.vocabularies[vocabularyId] || { wordProgress: {} };
        const oldLearned = Object.values(existing.wordProgress || {}).filter((p) => p.mastered).length;
        data.totalWordsLearned = Math.max(0, (data.totalWordsLearned || 0) - oldLearned);

        // 清理该词库学习进度
        data.vocabularies[vocabularyId] = { wordProgress: {}, completed: false };

        // 清理该词库的错题记录，避免“重置后仍被错题带回”
        if (Array.isArray(data.errorBook)) {
            data.errorBook = data.errorBook.filter((item) => item.vocabularyId !== vocabularyId);
        }

        this.saveData(data);
        return true;
    },

    // --- Custom Plan System ---

    // 创建专项训练计划
    createCustomPlan(name, unitIds, totalWords) {
        const data = this.getData();
        if (!data.customPlans) data.customPlans = []; // Init if missing
        this.ensureCustomPlanData(data);

        const newPlan = {
            id: 'plan_' + Date.now(),
            name: name,
            unitIds: unitIds, // Array of vocabulary IDs
            totalWords: totalWords,
            createdAt: new Date().toISOString(),
            completed: false,
            progress: 0
        };

        data.customPlans.push(newPlan);
        if (!this.isStatisticsMuted()) {
            data.customPlanProgress.created += 1;
        }
        this.saveData(data);

        this.checkBadge('plan_creator');
        if (data.customPlanProgress.created >= 5) this.checkBadge('plan_5');

        return newPlan;
    },

    // 获取所有专项训练计划
    getCustomPlans() {
        const data = this.getData();
        return (data.customPlans || []).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    },

    // 删除专项训练计划
    deleteCustomPlan(planId) {
        const data = this.getData();
        if (!data.customPlans) return;
        data.customPlans = data.customPlans.filter(p => p.id !== planId);
        this.saveData(data);
    },

    // 完成专项训练计划 (更新状态)
    completeCustomPlan(planId) {
        const data = this.getData();
        this.ensureCustomPlanData(data);
        const plan = data.customPlans.find(p => p.id === planId);
        if (plan) {
            const wasCompleted = !!plan.completed;
            plan.completed = true;
            plan.completedAt = new Date().toISOString();

            if (!wasCompleted && !this.isStatisticsMuted()) {
                data.customPlanProgress.completed += 1;
            }

            this.saveData(data);
            this.checkBadge('plan_finisher');
        }
    }
};

console.log('ProgressService 已加载');
