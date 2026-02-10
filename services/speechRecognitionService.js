// services/speechRecognitionService.js - 语音识别服务（重写版）

window.SpeechRecognitionService = {
    isSupported: false,
    isListening: false,
    currentRecognition: null,
    isResetting: false,
    activeSessionId: 0,
    lastStartAt: 0,
    MIN_START_INTERVAL: 650,
    MAX_HARD_TIMEOUT: 14000,
    STARTUP_NO_SPEECH_WINDOW: 900,
    IDLE_STOP_WORD_MS: 700,
    IDLE_STOP_SENTENCE_MS: 1000,
    startupNoSpeechStreak: 0,
    lastStartupNoSpeechAt: 0,
    STARTUP_NO_SPEECH_STREAK_WINDOW: 10000,
    currentMediaRecorder: null,
    currentStream: null,
    currentAudioContext: null,
    currentAnalyserInterval: null,
    remoteCaptureSession: null,

    // 冷却机制：频繁失败检测
    failureTimestamps: [],
    isCoolingDown: false,
    cooldownEndTime: null,
    consecutiveNoSpeechFailures: 0,
    FAILURE_THRESHOLD: 4,        // 4次“未说话”失败
    FAILURE_WINDOW: 12000,       // 12秒内
    COOLDOWN_DURATION: 5000,     // 冷却5秒
    HARD_RESET_THRESHOLD: 3,      // 连续无语音失败3次后强制重置麦克风

    init() {
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        this.isSupported = !!SpeechRecognition;
        console.log(this.isSupported ? '✅ Web Speech API 可用' : '⚠️ Web Speech API 不可用');
        return this.isSupported;
    },
    getConfig() {
        return window.APP_CONFIG || {};
    },
    getAsrBaseUrl() {
        const cfg = this.getConfig();
        return (cfg.ASR_API_URL || '/api').trim();
    },
    shouldUseRemoteAsr() {
        const cfg = this.getConfig();
        return (cfg.ASR_MODE || '') === 'remote' && !!this.getAsrBaseUrl();
    },

    // 检查是否在冷却中
    checkCooldown() {
        if (!this.isCoolingDown) return false;

        const now = Date.now();
        if (now >= this.cooldownEndTime) {
            this.isCoolingDown = false;
            this.cooldownEndTime = null;
            this.failureTimestamps = [];
            this.consecutiveNoSpeechFailures = 0;
            console.log('✅ 冷却结束，可以继续识别');
            return false;
        }

        const remaining = Math.ceil((this.cooldownEndTime - now) / 1000);
        return remaining;
    },

    // 记录失败并检查是否需要冷却
    recordFailure() {
        // 冷却中不重复累加，也不重置冷却时长
        if (this.isCoolingDown) {
            const remaining = this.checkCooldown();
            if (remaining) {
                return true;
            }
        }

        const now = Date.now();
        this.failureTimestamps.push(now);

        // 清理过期的失败记录
        this.failureTimestamps = this.failureTimestamps.filter(
            t => now - t < this.FAILURE_WINDOW
        );

        console.log(`📊 近期失败次数: ${this.failureTimestamps.length}/${this.FAILURE_THRESHOLD}`);

        // 检查是否触发冷却
        if (this.failureTimestamps.length >= this.FAILURE_THRESHOLD) {
            this.isCoolingDown = true;
            this.cooldownEndTime = now + this.COOLDOWN_DURATION;
            this.consecutiveNoSpeechFailures = 0;
            console.log('⏸️ 触发冷却，休息5秒');
            return true;
        }
        return false;
    },

    // 强制重置麦克风与识别状态（用于识别链路卡死场景）
    async forceResetMic(reason = 'manual') {
        if (this.isResetting) return false;
        this.isResetting = true;

        try {
            console.warn(`[SpeechRecognitionService] 强制重置麦克风: ${reason}`);
            this.cleanup();
            this.failureTimestamps = [];
            this.isCoolingDown = false;
            this.cooldownEndTime = null;
            this.consecutiveNoSpeechFailures = 0;
            this.startupNoSpeechStreak = 0;
            this.lastStartupNoSpeechAt = 0;

            if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
                try {
                    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
                    stream.getTracks().forEach(track => track.stop());
                } catch (e) {
                    console.warn('[SpeechRecognitionService] getUserMedia 重置失败:', e);
                }
            }

            return true;
        } finally {
            this.isResetting = false;
        }
    },

    startRecognition(targetWord, onResult, onError, timeout = 6000, internalOptions = {}) {
        if (this.isResetting) {
            onError('🎙️ 麦克风正在重置，请稍等后再试', false, 0, { type: 'resetting' });
            return;
        }

        if (this.shouldUseRemoteAsr() && this.remoteCaptureSession) {
            this.stopRemoteRecognition('manual_stop');
            return;
        }

        const now = Date.now();
        if (this.isListening || this.currentRecognition) {
            onError('🎙️ 正在听，请等一秒再试', false, 0, { type: 'busy' });
            return;
        }
        if (now - this.lastStartAt < this.MIN_START_INTERVAL) {
            onError('🎙️ 麦克风准备中，请稍等再点', false, 0, { type: 'debounce' });
            return;
        }

        if (
            !internalOptions.skipPreStartReset
            && this.startupNoSpeechStreak >= 2
            && (now - this.lastStartupNoSpeechAt) <= this.STARTUP_NO_SPEECH_STREAK_WINDOW
        ) {
            (async () => {
                await this.forceResetMic('pre-startup-no-speech-streak');
                this.startRecognition(targetWord, onResult, onError, timeout, { skipPreStartReset: true });
            })();
            return;
        }

        this.lastStartAt = now;

        const cooldownRemaining = this.checkCooldown();
        if (cooldownRemaining) {
            onError(`😴 小耳朵需要休息一下～请等待 ${cooldownRemaining} 秒后继续`, true, cooldownRemaining, { type: 'cooldown' });
            return;
        }

        if (this.shouldUseRemoteAsr()) {
            this.startRemoteRecognition(targetWord, onResult, onError, timeout);
            return;
        }

        if (!this.isSupported) {
            return this.fallbackMode(onResult);
        }

        const target = this.normalizeSpeechText(targetWord);
        const isLongSentence = target.indexOf(' ') > -1;
        const targetWordCount = Math.max(1, target.split(' ').filter(Boolean).length);
        const isVeryShortWord = !isLongSentence && targetWordCount === 1 && target.length <= 2;
        const successThreshold = isLongSentence ? 0.62 : (isVeryShortWord ? 0.58 : 0.72);
        const earlySuccessThreshold = isLongSentence ? 0.88 : (isVeryShortWord ? 0.82 : 0.9);
        const minUsefulListenMs = isLongSentence ? 1700 : (isVeryShortWord ? 1100 : 1300);
        const maxAttemptRetries = isLongSentence ? 1 : 2;
        const maxNoSpeechRetries = 2;
        const estimatedSpeechMs = Math.min(8000, Math.max(1800, targetWordCount * 480 + 1600));
        const perAttemptTimeout = isLongSentence
            ? Math.min(Math.max(timeout, Math.round(estimatedSpeechMs * 0.95)), 8200)
            : Math.min(Math.max(timeout, Math.round(estimatedSpeechMs * 0.85)), 5600);
        const sessionMaxTimeout = isLongSentence ? 11000 : 8500;
        const sessionId = ++this.activeSessionId;
        const sessionStartedAt = Date.now();
        let sessionHardStopId = null;

        let attempt = 0;
        let noSpeechRetryCount = 0;
        let startupNoSpeechHits = 0;
        let autoRecoveredByReset = false;
        let hasHandled = false;
        const isStale = () => sessionId !== this.activeSessionId;

        const finishWithError = async (msg, { countAsSilenceFailure = false, type = 'not_clear' } = {}) => {
            if (hasHandled) return;
            if (isStale()) return;
            hasHandled = true;
            if (sessionHardStopId) {
                clearTimeout(sessionHardStopId);
                sessionHardStopId = null;
            }
            this.cleanup();

            let forceResetApplied = false;
            if (countAsSilenceFailure) {
                this.consecutiveNoSpeechFailures += 1;
                if (this.consecutiveNoSpeechFailures >= this.HARD_RESET_THRESHOLD) {
                    forceResetApplied = await this.forceResetMic('auto-no-speech-streak');
                }
            } else {
                this.consecutiveNoSpeechFailures = 0;
            }

            const triggerCooldown = countAsSilenceFailure ? this.recordFailure() : false;
            if (triggerCooldown) {
                const seconds = this.checkCooldown() || Math.ceil(this.COOLDOWN_DURATION / 1000);
                onError(`😴 小耳朵需要休息一下～请等待 ${seconds} 秒后继续`, true, seconds, { type: 'cooldown', source: type, attempt, forceResetApplied });
            } else {
                onError(msg, false, 0, { type, attempt, forceResetApplied });
            }
        };

        const finishWithResult = (success, text, similarity) => {
            if (hasHandled) return;
            if (isStale()) return;
            hasHandled = true;
            if (sessionHardStopId) {
                clearTimeout(sessionHardStopId);
                sessionHardStopId = null;
            }
            this.cleanup();
            if (success) {
                this.startupNoSpeechStreak = 0;
                this.consecutiveNoSpeechFailures = 0;
            }
            const stars = this.similarityToStars(similarity, -1, target);
            onResult(success, text, similarity, {
                stars,
                pass: success,
                source: 'local'
            });
        };

        sessionHardStopId = setTimeout(() => {
            if (hasHandled || isStale()) return;
            finishWithError('🤔 没有听清哦～再试一次吧', {
                countAsSilenceFailure: true,
                type: 'session_timeout'
            });
        }, sessionMaxTimeout);

        const startAttempt = () => {
            if (hasHandled) return;

            attempt += 1;
            this.cleanup();

            const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
            const recognition = new SpeechRecognition();
            recognition.lang = 'en-US';
            recognition.continuous = false;
            recognition.interimResults = true;
            recognition.maxAlternatives = 5;

            this.currentRecognition = recognition;
            this.isListening = true;

            const startedAt = Date.now();
            let bestText = '';
            let bestSimilarity = 0;
            let gotTranscript = false;
            let timeoutId = null;
            let hardTimeoutId = null;
            let idleStopIntervalId = null;
            let lastTranscriptAt = 0;
            let requestedIdleStop = false;
            let attemptFinished = false;

            const clearAttemptTimers = () => {
                clearTimeout(timeoutId);
                clearTimeout(hardTimeoutId);
                if (idleStopIntervalId) {
                    clearInterval(idleStopIntervalId);
                    idleStopIntervalId = null;
                }
            };

            const retryOrFail = (reason, countAsSilenceFailureOnExhaust = false) => {
                if (hasHandled) return;
                attemptFinished = true;
                clearAttemptTimers();
                this.cleanup();

                if (Date.now() - sessionStartedAt >= sessionMaxTimeout - 200) {
                    finishWithError('🤔 没有听清哦～再试一次吧', {
                        countAsSilenceFailure: countAsSilenceFailureOnExhaust,
                        type: `${reason}_session_exhausted`
                    });
                    return;
                }

                if (attempt <= maxAttemptRetries) {
                    console.log(`🔁 自动重试识别 (${reason})，attempt=${attempt}`);
                    setTimeout(() => startAttempt(), 260);
                    return;
                }

                finishWithError('🤔 没有听清哦～深呼吸，再说一遍！', {
                    countAsSilenceFailure: countAsSilenceFailureOnExhaust,
                    type: reason
                });
            };

            const finalizeCurrentAttempt = () => {
                if (hasHandled) return;

                const elapsed = Date.now() - startedAt;
                const similarity = bestText ? this.calculateSimilarity(target, [bestText]) : 0;

                // 足够相似，直接通过
                if (similarity >= successThreshold) {
                    finishWithResult(true, bestText, similarity);
                    return;
                }

                // 没识别到内容：优先自动重试，减少秒判
                if (!gotTranscript) {
                    if (elapsed < minUsefulListenMs) {
                        retryOrFail('early_end_no_input', false);
                    } else {
                        retryOrFail('no_speech', true);
                    }
                    return;
                }

                // 有内容但不够相似：作为“没听清”返回重试，不触发冷却
                if (elapsed < minUsefulListenMs && attempt <= maxAttemptRetries) {
                    retryOrFail('early_low_similarity', false);
                    return;
                }

                finishWithResult(false, bestText, similarity);
            };

            timeoutId = setTimeout(() => {
                if (hasHandled) return;
                try { recognition.stop(); } catch (e) { }
            }, perAttemptTimeout);

            hardTimeoutId = setTimeout(() => {
                if (hasHandled || attemptFinished) return;
                console.warn('⏱️ 识别硬超时，强制收尾');
                attemptFinished = true;
                clearAttemptTimers();
                try { recognition.abort(); } catch (e) { }
                finishWithError('🤔 没有听清哦～深呼吸，再说一遍！', {
                    countAsSilenceFailure: true,
                    type: 'hard_timeout'
                });
            }, Math.min(this.MAX_HARD_TIMEOUT, perAttemptTimeout + 1800));

            idleStopIntervalId = setInterval(() => {
                if (hasHandled || attemptFinished || requestedIdleStop) return;
                if (!gotTranscript || !lastTranscriptAt) return;

                const idleLimit = isLongSentence ? this.IDLE_STOP_SENTENCE_MS : this.IDLE_STOP_WORD_MS;
                if (Date.now() - lastTranscriptAt >= idleLimit) {
                    requestedIdleStop = true;
                    try { recognition.stop(); } catch (e) { }
                }
            }, 180);

            recognition.onresult = (event) => {
                if (hasHandled || isStale()) return;
                let fullText = '';
                let hasFinalChunk = false;
                for (let i = 0; i < event.results.length; i++) {
                    fullText += `${event.results[i][0].transcript} `;
                    if (event.results[i].isFinal) hasFinalChunk = true;
                }
                fullText = this.normalizeSpeechText(fullText);

                if (!fullText) return;

                gotTranscript = true;
                lastTranscriptAt = Date.now();
                const similarity = this.calculateSimilarity(target, [fullText]);

                if (similarity > bestSimilarity) {
                    bestSimilarity = similarity;
                    bestText = fullText;
                }

                console.log('🎤 识别中:', fullText, 'sim=', similarity.toFixed(3));

                // 仅高置信度才提前通过，避免短词秒判
                if (similarity >= earlySuccessThreshold) {
                    clearAttemptTimers();
                    attemptFinished = true;
                    finishWithResult(true, fullText, similarity);
                    try { recognition.stop(); } catch (e) { }
                    return;
                }

                if (hasFinalChunk) {
                    if (bestSimilarity >= successThreshold) {
                        clearAttemptTimers();
                        attemptFinished = true;
                        finishWithResult(true, bestText || fullText, bestSimilarity);
                        try { recognition.stop(); } catch (e) { }
                        return;
                    }

                    const elapsed = Date.now() - startedAt;
                    if (elapsed >= Math.max(900, Math.floor(minUsefulListenMs * 0.7))) {
                        clearAttemptTimers();
                        retryOrFail('final_low_similarity', false);
                        try { recognition.stop(); } catch (e) { }
                    }
                }
            };

            recognition.onspeechend = () => {
                if (hasHandled || attemptFinished) return;
                const elapsed = Date.now() - startedAt;
                if (elapsed < 350) return;
                try { recognition.stop(); } catch (e) { }
            };

            recognition.onerror = (event) => {
                clearAttemptTimers();
                if (hasHandled) return;
                if (event.error === 'aborted') return;

                const elapsed = Date.now() - startedAt;
                console.warn('❌ 错误:', event.error, 'elapsed=', elapsed);

                if (event.error === 'no-speech') {
                    if (elapsed < this.STARTUP_NO_SPEECH_WINDOW) {
                        startupNoSpeechHits += 1;
                        const nowAtError = Date.now();
                        if (nowAtError - this.lastStartupNoSpeechAt > this.STARTUP_NO_SPEECH_STREAK_WINDOW) {
                            this.startupNoSpeechStreak = 0;
                        }
                        this.startupNoSpeechStreak += 1;
                        this.lastStartupNoSpeechAt = nowAtError;
                    }

                    if (!autoRecoveredByReset && startupNoSpeechHits >= 2) {
                        autoRecoveredByReset = true;
                        attemptFinished = true;
                        this.cleanup();
                        (async () => {
                            await this.forceResetMic('startup-no-speech');
                            if (hasHandled || isStale()) return;
                            setTimeout(() => startAttempt(), 420);
                        })();
                        return;
                    }

                    if (elapsed < minUsefulListenMs + 450 && noSpeechRetryCount < maxNoSpeechRetries) {
                        noSpeechRetryCount += 1;
                        retryOrFail('quick_no_speech', false);
                        return;
                    }
                    retryOrFail('no_speech', true);
                    return;
                }

                const errorMessages = {
                    'audio-capture': '🎙️ 找不到麦克风哦～检查一下设备吧',
                    'not-allowed': '🎙️ 请允许使用麦克风才能跟读哦',
                    'network': '📡 网络不稳定，检查一下网络吧'
                };
                finishWithError(
                    errorMessages[event.error] || '🤔 没有听清哦～深呼吸，再说一遍！',
                    { countAsSilenceFailure: false, type: event.error || 'unknown' }
                );
            };

            recognition.onend = () => {
                clearAttemptTimers();
                if (hasHandled || attemptFinished) return;
                finalizeCurrentAttempt();
            };

            setTimeout(() => {
                if (hasHandled) return;
                try {
                    recognition.start();
                    console.log(`🎙️ 开始识别 (${isLongSentence ? '连续模式' : '单词模式'}) attempt=${attempt}:`, target);
                } catch (e) {
                    console.error('启动失败:', e);
                    clearAttemptTimers();

                    if (attempt <= maxAttemptRetries) {
                        setTimeout(() => startAttempt(), 260);
                    } else {
                        finishWithError('启动失败，请稍后重试', { countAsSilenceFailure: false, type: 'start_failed' });
                    }
                }
            }, attempt === 1 ? 100 : 180);
        };

        startAttempt();
    },

    async ensureMicrophoneAccess() {
        const isLocalhost = ['localhost', '127.0.0.1', '::1'].includes(window.location.hostname);
        if (!window.isSecureContext && !isLocalhost) {
            return {
                ok: false,
                type: 'insecure_context',
                message: '🎙️ 当前地址不安全，请用 https 或 localhost 访问'
            };
        }

        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            return {
                ok: false,
                type: 'unsupported',
                message: '🎙️ 当前浏览器不支持录音'
            };
        }

        if (typeof MediaRecorder === 'undefined') {
            return {
                ok: false,
                type: 'media_recorder_unsupported',
                message: '🎙️ 浏览器不支持 MediaRecorder，请换新版 Chrome/Safari'
            };
        }

        try {
            if (navigator.permissions && navigator.permissions.query) {
                try {
                    const permission = await navigator.permissions.query({ name: 'microphone' });
                    if (permission && permission.state === 'denied') {
                        return {
                            ok: false,
                            type: 'permission_denied',
                            message: '🎙️ 麦克风权限被拒绝，请在浏览器站点设置中改为“允许”'
                        };
                    }
                } catch (e) {
                    // ignore permissions API errors (Safari may not fully support)
                }
            }

            const stream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    echoCancellation: true,
                    noiseSuppression: true,
                    autoGainControl: true
                }
            });

            const tracks = stream.getAudioTracks ? stream.getAudioTracks() : [];
            if (!tracks.length) {
                try { stream.getTracks().forEach((t) => t.stop()); } catch (e) { }
                return {
                    ok: false,
                    type: 'mic_not_found',
                    message: '🎙️ 未检测到可用麦克风设备'
                };
            }

            return { ok: true, stream };
        } catch (e) {
            const name = e && e.name ? e.name : '';
            if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
                return {
                    ok: false,
                    type: 'permission_denied',
                    message: '🎙️ 麦克风权限被拒绝，请在浏览器设置里改为“允许”'
                };
            }
            if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
                return {
                    ok: false,
                    type: 'mic_not_found',
                    message: '🎙️ 未检测到可用麦克风设备'
                };
            }
            if (name === 'NotReadableError' || name === 'TrackStartError') {
                return {
                    ok: false,
                    type: 'mic_busy',
                    message: '🎙️ 麦克风可能被其他程序占用，请关闭后重试'
                };
            }
            return {
                ok: false,
                type: 'recording_failed',
                message: '🎙️ 录音初始化失败，请检查系统麦克风权限'
            };
        }
    },

    async diagnoseMicrophone() {
        const report = {
            secureContext: !!window.isSecureContext,
            host: window.location.hostname,
            protocol: window.location.protocol,
            hasMediaDevices: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia),
            hasMediaRecorder: typeof MediaRecorder !== 'undefined',
            permissionState: 'unknown',
            access: null
        };

        if (navigator.permissions && navigator.permissions.query) {
            try {
                const permission = await navigator.permissions.query({ name: 'microphone' });
                report.permissionState = permission && permission.state ? permission.state : 'unknown';
            } catch (e) {
                report.permissionState = 'unsupported';
            }
        }

        const access = await this.ensureMicrophoneAccess();
        report.access = { ok: access.ok, type: access.type || null, message: access.message || null };
        if (access.stream) {
            try { access.stream.getTracks().forEach((t) => t.stop()); } catch (e) { }
        }
        return report;
    },

    async stopRemoteRecognition(reason = 'manual_stop') {
        const capture = this.remoteCaptureSession;
        if (!capture) return false;

        const now = Date.now();
        const startedAt = capture.startedAt || now;
        const elapsed = now - startedAt;
        const minRecordMs = Math.max(0, Number(capture.minRecordMs) || 0);
        if (reason === 'manual_stop' && minRecordMs > 0 && elapsed < minRecordMs) {
            const waitMs = minRecordMs - elapsed;
            if (!capture.pendingManualStop) {
                capture.pendingManualStop = true;
                capture.onError(
                    `⏳ 录音至少 ${Math.ceil(minRecordMs / 1000)} 秒，继续录音 ${(waitMs / 1000).toFixed(1)} 秒后将自动停止`,
                    false,
                    0,
                    { type: 'min_record_wait', remainingMs: waitMs, minRecordMs }
                );
                capture.delayedStopTimer = setTimeout(() => {
                    if (!this.remoteCaptureSession || this.remoteCaptureSession.sessionId !== capture.sessionId) return;
                    capture.pendingManualStop = false;
                    capture.delayedStopTimer = null;
                    this.stopRemoteRecognition('min_duration_reached');
                }, waitMs);
            } else {
                capture.onError(
                    `⏳ 还需录音 ${(waitMs / 1000).toFixed(1)} 秒后自动停止`,
                    false,
                    0,
                    { type: 'min_record_wait', remainingMs: waitMs, minRecordMs }
                );
            }
            return true;
        }

        this.remoteCaptureSession = null;
        if (capture.forceStopTimer) {
            clearTimeout(capture.forceStopTimer);
        }
        if (capture.delayedStopTimer) {
            clearTimeout(capture.delayedStopTimer);
        }

        let blob = null;
        try {
            if (this.currentMediaRecorder) {
                blob = await this.currentMediaRecorder.stop();
            }
        } catch (e) {
            // ignore, handled below
        }

        if (this.currentAnalyserInterval) {
            clearInterval(this.currentAnalyserInterval);
            this.currentAnalyserInterval = null;
        }
        if (this.currentAudioContext) {
            try {
                this.currentAudioContext.close();
            } catch (e) { }
            this.currentAudioContext = null;
        }
        if (this.currentStream) {
            try {
                this.currentStream.getTracks().forEach((t) => t.stop());
            } catch (e) { }
            this.currentStream = null;
        }
        this.currentMediaRecorder = null;
        this.isListening = false;

        if (!blob || !blob.size) {
            capture.onError('🎙️ 没有录到有效语音，请重试', false, 0, { type: 'empty_audio' });
            return true;
        }

        capture.onError(
            reason === 'manual_stop'
                ? '⏳ 正在识别，请稍等…'
                : (reason === 'min_duration_reached' ? '⏳ 已达到最短录音时长，正在识别…' : '⏳ 已自动停止录音，正在识别…'),
            false,
            0,
            { type: 'processing' }
        );

        await this.handleRemoteResult(
            blob,
            capture.targetWord,
            capture.onResult,
            capture.onError,
            capture.successThreshold,
            capture.requestTimeout,
            capture.sessionId
        );

        return true;
    },

    async startRemoteRecognition(targetWord, onResult, onError, timeout = 6000) {
        const cfg = this.getConfig();
        const asrUrl = this.getAsrBaseUrl();
        const sessionId = ++this.activeSessionId;
        const isStale = () => sessionId !== this.activeSessionId;

        const target = this.normalizeSpeechText(targetWord);
        const isLongSentence = target.indexOf(' ') > -1;
        const isVeryShortWord = !isLongSentence && target.length > 0 && target.length <= 2;
        const successThreshold = isLongSentence ? 0.62 : 0.72;

        const maxRecordMs = isLongSentence ? (cfg.ASR_MAX_RECORD_MS_SENTENCE || 12000) : (cfg.ASR_MAX_RECORD_MS_WORD || 8000);
        const minRecordMs = isLongSentence ? (cfg.ASR_MIN_RECORD_MS_SENTENCE || 1800) : (cfg.ASR_MIN_RECORD_MS_WORD || 1200);
        const manualMaxRecordMs = Math.max(maxRecordMs, isLongSentence ? 22000 : 16000);
        const configuredTimeout = cfg.ASR_TIMEOUT_MS || 20000;
        const requestTimeout = isLongSentence
            ? configuredTimeout
            : Math.min(configuredTimeout, isVeryShortWord ? 9000 : 12000);

        try {
            const access = await this.ensureMicrophoneAccess();
            if (!access.ok) {
                onError(access.message || '🎙️ 录音不可用，请检查麦克风权限', false, 0, { type: access.type || 'recording_failed' });
                return;
            }

            if (!asrUrl) {
                onError('🎙️ ASR 未配置，请稍后再试', false, 0, { type: 'no_asr_url' });
                if (access.stream) {
                    try { access.stream.getTracks().forEach((t) => t.stop()); } catch (e) { }
                }
                return;
            }

            this.cleanup();
            this.isListening = true;

            const stream = access.stream;
            this.currentStream = stream;

            const recorder = this.createRecorder(stream);
            this.currentMediaRecorder = recorder;
            const startedAt = Date.now();
            const forceStopTimer = setTimeout(() => {
                if (this.remoteCaptureSession && this.remoteCaptureSession.sessionId === sessionId) {
                    this.stopRemoteRecognition('max_duration');
                }
            }, manualMaxRecordMs);

            this.remoteCaptureSession = {
                sessionId,
                targetWord,
                onResult,
                onError,
                successThreshold,
                requestTimeout,
                forceStopTimer,
                startedAt,
                minRecordMs: Math.max(0, Number(minRecordMs) || 0),
                pendingManualStop: false,
                delayedStopTimer: null
            };

            const minSeconds = (Math.max(0, Number(minRecordMs) || 0) / 1000).toFixed(1);
            onError(`🎙️ 录音中（至少 ${minSeconds} 秒），读完后请点击“停止录音”`, false, 0, { type: 'recording_started' });
        } catch (e) {
            console.error('[SpeechRecognitionService] Remote ASR error:', e);
            this.cleanup();
            const name = e && e.name ? e.name : '';
            if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
                onError('🎙️ 麦克风权限被拒绝，请在浏览器设置里改为“允许”', false, 0, { type: 'permission_denied' });
                return;
            }
            if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
                onError('🎙️ 未检测到可用麦克风设备', false, 0, { type: 'mic_not_found' });
                return;
            }
            if (name === 'NotReadableError' || name === 'TrackStartError') {
                onError('🎙️ 麦克风正被其他程序占用，请关闭后重试', false, 0, { type: 'mic_busy' });
                return;
            }
            onError('🎙️ 录音失败，请检查麦克风权限和设备状态', false, 0, { type: 'recording_failed' });
        }
    },

    async handleRemoteResult(blob, targetWord, onResult, onError, successThreshold, requestTimeout, sessionId) {
        if (!blob) {
            this.cleanup();
            onError('🤔 没有听清哦～再试一次吧', false, 0, { type: 'no_blob' });
            return;
        }

        try {
            const cfg = this.getConfig();
            const asrUrl = (cfg.ASR_API_URL || '').trim();
            const form = new FormData();
            form.append('audio', blob, 'recording.webm');
            form.append('target_text', targetWord || '');

            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), requestTimeout);

            const response = await fetch(`${asrUrl.replace(/\/$/, '')}/asr/score`, {
                method: 'POST',
                body: form,
                signal: controller.signal
            });
            clearTimeout(timer);

            if (sessionId !== this.activeSessionId) return;

            if (!response.ok) {
                throw new Error('ASR 服务不可用');
            }

            const data = await response.json();
            if (data && data.error) {
                const msg = data.message || '🤔 没有听清哦～再试一次吧';
                this.cleanup();
                const triggerCooldown = this.recordFailure();
                if (triggerCooldown) {
                    const seconds = this.checkCooldown() || Math.ceil(this.COOLDOWN_DURATION / 1000);
                    onError(`😴 小耳朵需要休息一下～请等待 ${seconds} 秒后继续`, true, seconds, { type: data.reason || 'cooldown' });
                    return;
                }
                onError(msg, false, 0, { type: data.reason || 'no_speech' });
                return;
            }

            const normalizedTarget = this.normalizeSpeechText(targetWord);
            const isVeryShortWord = !!normalizedTarget
                && normalizedTarget.indexOf(' ') === -1
                && normalizedTarget.length <= 2;
            const similarity = typeof data.similarity === 'number'
                ? data.similarity
                : this.calculateSimilarity(this.normalizeSpeechText(targetWord), [data.recognized || '']);
            const configuredPassStars = Math.max(1, Math.min(5, Number(cfg.ASR_PASS_STARS || 3)));
            const serverPassStars = Number.isFinite(data.pass_stars)
                ? Math.max(1, Math.min(5, Math.round(data.pass_stars)))
                : null;
            const passStars = serverPassStars
                || (isVeryShortWord ? Math.min(configuredPassStars, 2) : configuredPassStars);
            const confidence = typeof data.confidence === 'number' ? data.confidence : -1;
            const serviceStars = Number.isFinite(data.stars)
                ? Math.max(1, Math.min(5, Math.round(data.stars)))
                : null;
            const stars = serviceStars || this.similarityToStars(similarity, confidence, normalizedTarget);
            const pass = typeof data.pass === 'boolean'
                ? (data.pass || stars >= passStars)
                : stars >= passStars;
            const success = pass;

            // Debug logging for ASR results
            console.log(`🎯 ASR Result: recognized="${data.recognized}" target="${targetWord}" similarity=${similarity.toFixed(3)} confidence=${confidence.toFixed(3)} stars=${stars} pass=${pass}`);
            if (data.duration) {
                console.log(`   📊 Audio: duration=${data.duration.toFixed(2)}s mode=${JSON.stringify(data.mode || {})}`);
            }

            this.cleanup();
            onResult(success, data.recognized || '', similarity, {
                stars,
                pass,
                confidence,
                passStars,
                source: 'remote',
                message: data.message || null,
                reason: data.reason || null
            });
        } catch (e) {
            console.error('[SpeechRecognitionService] ASR request failed:', e);
            this.cleanup();
            onError('📡 网络不稳定，稍后再试', false, 0, { type: 'network' });
        }
    },

    createRecorder(stream) {
        const options = {};
        const candidates = [
            'audio/webm;codecs=opus',
            'audio/webm',
            'audio/mp4'
        ];
        let chosen = '';
        for (const c of candidates) {
            if (MediaRecorder.isTypeSupported(c)) {
                chosen = c;
                break;
            }
        }
        if (chosen) options.mimeType = chosen;

        const chunks = [];
        const recorder = new MediaRecorder(stream, options);
        recorder.ondataavailable = (event) => {
            if (event.data && event.data.size > 0) chunks.push(event.data);
        };
        recorder.start();

        return {
            mimeType: chosen,
            stop() {
                return new Promise((resolve, reject) => {
                    recorder.onstop = () => {
                        resolve(new Blob(chunks, { type: chosen || 'audio/webm' }));
                    };
                    recorder.onerror = (e) => reject(e.error || e);
                    recorder.stop();
                });
            }
        };
    },

    cleanup() {
        if (this.remoteCaptureSession && this.remoteCaptureSession.forceStopTimer) {
            clearTimeout(this.remoteCaptureSession.forceStopTimer);
        }
        if (this.remoteCaptureSession && this.remoteCaptureSession.delayedStopTimer) {
            clearTimeout(this.remoteCaptureSession.delayedStopTimer);
        }
        this.remoteCaptureSession = null;
        if (this.currentRecognition) {
            try {
                this.currentRecognition.abort();
            } catch (e) { }
            this.currentRecognition = null;
        }
        if (this.currentMediaRecorder) {
            try {
                this.currentMediaRecorder.stop();
            } catch (e) { }
            this.currentMediaRecorder = null;
        }
        if (this.currentAnalyserInterval) {
            clearInterval(this.currentAnalyserInterval);
            this.currentAnalyserInterval = null;
        }
        if (this.currentAudioContext) {
            try {
                this.currentAudioContext.close();
            } catch (e) { }
            this.currentAudioContext = null;
        }
        if (this.currentStream) {
            try {
                this.currentStream.getTracks().forEach((t) => t.stop());
            } catch (e) { }
            this.currentStream = null;
        }
        this.isListening = false;
    },

    fallbackMode(onResult) {
        console.log('🔄 降级模式');
        this.isListening = true;
        setTimeout(() => {
            this.isListening = false;
            onResult(true, '(无语音识别)', 1.0, {
                stars: 5,
                pass: true,
                source: 'fallback'
            });
        }, 3000);
    },

    similarityToStars(similarity, confidence = -1, targetWord = '') {
        const target = this.normalizeSpeechText(targetWord);
        const isVeryShortWord = !!target && target.indexOf(' ') === -1 && target.length <= 2;
        if (isVeryShortWord) {
            if (similarity >= 0.90) return 5;
            if (similarity >= 0.78) return 4;
            if (similarity >= 0.55) return 3;
            if (similarity >= 0.38) return 2;
            return 1;
        }
        // Match backend thresholds (confidence no longer used)
        if (similarity >= 0.88) return 5;
        if (similarity >= 0.75) return 4;
        if (similarity >= 0.62) return 3;
        if (similarity >= 0.45) return 2;
        return 1;
    },

    normalizeSpeechText(text) {
        return (text || '')
            .toLowerCase()
            .replace(/[^a-z0-9' ]+/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    },

    calculateSimilarity(target, candidates) {
        if (!candidates || !candidates.length) return 0;

        const normalizedTarget = this.normalizeSpeechText(target);
        if (!normalizedTarget) return 0;

        let maxSim = 0;
        for (const c of candidates) {
            const normalizedCandidate = this.normalizeSpeechText(c);
            if (!normalizedCandidate) continue;

            if (normalizedCandidate === normalizedTarget) return 1.0;
            if (normalizedCandidate.includes(normalizedTarget) || normalizedTarget.includes(normalizedCandidate)) {
                maxSim = Math.max(maxSim, 0.8);
            }

            // 检查单词级别匹配
            const words = normalizedCandidate.split(/\s+/);
            if (words.some(w => w === normalizedTarget)) maxSim = Math.max(maxSim, 0.9);

            // Levenshtein
            const dist = this.levenshtein(normalizedTarget, normalizedCandidate);
            const len = Math.max(normalizedTarget.length, normalizedCandidate.length);
            maxSim = Math.max(maxSim, len > 0 ? 1 - dist / len : 0);
        }
        return maxSim;
    },

    levenshtein(a, b) {
        const m = a.length, n = b.length;
        const dp = Array(m + 1).fill(0).map((_, i) => i);

        for (let j = 1; j <= n; j++) {
            let prev = dp[0];
            dp[0] = j;
            for (let i = 1; i <= m; i++) {
                const tmp = dp[i];
                dp[i] = a[i - 1] === b[j - 1] ? prev : 1 + Math.min(prev, dp[i], dp[i - 1]);
                prev = tmp;
            }
        }
        return dp[m];
    }
};

window.SpeechRecognitionService.init();
