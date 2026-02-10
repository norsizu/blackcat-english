// utils/audioService.js - 纯音频播放服务（替代 speechService.js）

window.AudioService = {
    currentAudio: null,
    isPlaying: false,

    // 预加载缓存 - 存储已加载的 Audio 对象
    preloadCache: new Map(),
    preloadInProgress: new Set(),

    /**
     * 预加载单个音频文件
     * @param {string} path - 音频文件路径
     * @returns {Promise<Audio>} 预加载完成的 Audio 对象
     */
    async preloadAudio(path) {
        if (!path) return null;

        // 已在缓存中
        if (this.preloadCache.has(path)) {
            return this.preloadCache.get(path);
        }

        // 正在加载中
        if (this.preloadInProgress.has(path)) {
            return null;
        }

        this.preloadInProgress.add(path);

        return new Promise((resolve) => {
            const audio = new Audio();
            audio.preload = 'auto';

            audio.oncanplaythrough = () => {
                this.preloadCache.set(path, audio);
                this.preloadInProgress.delete(path);
                resolve(audio);
            };

            audio.onerror = () => {
                this.preloadInProgress.delete(path);
                resolve(null);
            };

            audio.src = path;
            audio.load();
        });
    },

    /**
     * 批量预加载词汇音频（后台静默）
     * @param {Array} words - 词汇数组，包含 word_audio 和 sentence_audio
     */
    preloadWordAudios(words) {
        if (!Array.isArray(words)) return;

        // 使用 requestIdleCallback 在空闲时预加载，不阻塞主线程
        const preloadBatch = (index) => {
            if (index >= words.length) return;

            const word = words[index];
            if (word) {
                if (word.word_audio) this.preloadAudio(word.word_audio);
                if (word.sentence_audio) this.preloadAudio(word.sentence_audio);
            }

            // 每次预加载 1 个词，然后让出主线程
            if (typeof requestIdleCallback === 'function') {
                requestIdleCallback(() => preloadBatch(index + 1), { timeout: 100 });
            } else {
                setTimeout(() => preloadBatch(index + 1), 50);
            }
        };

        // 延迟 500ms 开始预加载，避免影响首屏加载
        setTimeout(() => preloadBatch(0), 500);
    },

    /**
     * 批量预加载对话音频（后台静默）
     * @param {Array} lines - 对话行数组，包含 audio 字段
     */
    preloadDialogueAudios(lines) {
        if (!Array.isArray(lines)) return;

        const preloadBatch = (index) => {
            if (index >= lines.length) return;

            const line = lines[index];
            if (line && line.audio) {
                this.preloadAudio(line.audio);
            }

            if (typeof requestIdleCallback === 'function') {
                requestIdleCallback(() => preloadBatch(index + 1), { timeout: 100 });
            } else {
                setTimeout(() => preloadBatch(index + 1), 50);
            }
        };

        setTimeout(() => preloadBatch(0), 300);
    },

    /**
     * 播放音频文件
     * @param {string} path - 音频文件路径或特殊音效名称
     * @returns {Promise} 播放完成后 resolve
     */
    async play(path) {
        return new Promise((resolve, reject) => {
            // 特殊音效：直接跳过（无实际音频文件）
            const silentEffects = ['success', 'error', 'click', 'ding'];
            if (silentEffects.includes(path)) {
                console.log(`[AudioService] 跳过音效: ${path} (无文件)`);
                return resolve();
            }

            if (!path) {
                return reject(new Error('音频路径未提供'));
            }

            // 停止当前播放
            this.stop();

            // 优先使用预加载的缓存
            let audio;
            if (this.preloadCache.has(path)) {
                audio = this.preloadCache.get(path);
                audio.currentTime = 0; // 重置到开头
            } else {
                audio = new Audio(path);
            }

            this.currentAudio = audio;
            this.isPlaying = true;

            audio.onended = () => {
                this.isPlaying = false;
                this.currentAudio = null;
                resolve();
            };

            audio.onerror = (e) => {
                this.isPlaying = false;
                this.currentAudio = null;
                console.warn(`[AudioService] 播放失败 (已忽略): ${path}`);
                // 不再抛出错误，静默失败以避免阻断流程
                resolve();
            };

            audio.play().catch(err => {
                this.isPlaying = false;
                this.currentAudio = null;
                console.warn(`[AudioService] 播放启动失败 (已忽略): ${path}`);
                resolve();
            });
        });
    },

    /**
     * 停止当前播放
     */
    stop() {
        if (this.currentAudio) {
            this.currentAudio.pause();
            this.currentAudio.currentTime = 0;
            this.currentAudio = null;
            this.isPlaying = false;
        }
    },

    /**
     * 播放多个音频（顺序播放）
     * @param {string[]} paths - 音频路径数组
     */
    async playSequence(paths) {
        for (const path of paths) {
            await this.play(path);
        }
    },

    /**
     * 播放任务完成音频（优先级系统）
     * 优先级: 1.徽章解锁 > 2.单元完成 > 3.任务完成
     * @param {string} taskType - 任务类型: 'checkin', 'dialogue', 'review', 'exam', 'reading', 'plan'
     * @param {object} options - 可选参数
     * @param {boolean} options.badgeUnlocked - 是否解锁了新徽章
     * @param {boolean} options.unitCompleted - 是否完成了整个单元
     */
    async playCompletion(taskType, options = {}) {
        const { badgeUnlocked = false, unitCompleted = false } = options;

        // 优先级决定播放哪个音频
        let audioFile;

        if (badgeUnlocked) {
            // 最高优先级：徽章解锁
            audioFile = 'audio/unlock_badge.mp3';
            console.log('[AudioService] 播放徽章解锁音频');
        } else if (unitCompleted) {
            // 次优先级：单元完成
            audioFile = 'audio/complete_unit.mp3';
            console.log('[AudioService] 播放单元完成音频');
        } else {
            // 默认：任务完成
            const taskAudioMap = {
                'checkin': 'audio/complete_checkin.mp3',
                'dialogue': 'audio/complete_dialogue.mp3',
                'review': 'audio/complete_review.mp3',
                'exam': 'audio/complete_exam.mp3',
                'reading': 'audio/complete_reading.mp3',
                'plan': 'audio/complete_plan.mp3'
            };
            audioFile = taskAudioMap[taskType] || 'audio/complete_checkin.mp3';
            console.log(`[AudioService] 播放${taskType}完成音频`);
        }

        return this.play(audioFile);
    },

    /**
     * 获取预加载缓存状态
     */
    getCacheStats() {
        return {
            cached: this.preloadCache.size,
            loading: this.preloadInProgress.size
        };
    }
};

console.log('AudioService 已加载（含预加载功能）');
