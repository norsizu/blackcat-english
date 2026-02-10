// components/DialoguePractice.js - 对话角色扮演练习（真实语音识别版）
const DIALOGUE_SESSION_PREFIX = 'grace_dialogue_session_v2_';

function DialoguePractice({ dialogue, onComplete, onOpenBadges, onOpenGallery, onExit }) {
    const { title, roles = [], lines = [] } = dialogue || {};
    const dialogueId = dialogue?.id || 'unknown';
    const sessionKey = `${DIALOGUE_SESSION_PREFIX}${dialogueId}`;
    const settings = (window.ProgressService && typeof window.ProgressService.getSettings === 'function')
        ? window.ProgressService.getSettings()
        : { debugMode: false };
    const isDebugMode = !!settings.debugMode;

    const savedSession = React.useMemo(() => {
        try {
            const raw = sessionStorage.getItem(sessionKey);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (!parsed || !Array.isArray(parsed.roleOrder) || parsed.roleOrder.length === 0) {
                return null;
            }
            return parsed;
        } catch (e) {
            console.warn('[Dialogue] restore failed:', e);
            return null;
        }
    }, [sessionKey]);

    const [phase, setPhase] = React.useState(() => savedSession?.phase || 'select'); // select, practicing, roleComplete, allComplete
    const [roleOrder, setRoleOrder] = React.useState(() => savedSession?.roleOrder || []);
    const [roundIndex, setRoundIndex] = React.useState(() => savedSession?.roundIndex || 0);
    const [currentLineIndex, setCurrentLineIndex] = React.useState(() => savedSession?.currentLineIndex || 0);

    const [isAutoPlaying, setIsAutoPlaying] = React.useState(false);
    const [isListening, setIsListening] = React.useState(false);
    const [isTemplatePlaying, setIsTemplatePlaying] = React.useState(false);

    const [feedback, setFeedback] = React.useState(() => savedSession?.feedback || '');
    const [recognizedText, setRecognizedText] = React.useState(() => savedSession?.recognizedText || '');
    const [cooldownSeconds, setCooldownSeconds] = React.useState(0);
    const [stats, setStats] = React.useState(() => savedSession?.stats || { correct: 0, retry: 0 });
    const [completionResult, setCompletionResult] = React.useState(null);
    const [translationVisibleMap, setTranslationVisibleMap] = React.useState(() => savedSession?.translationVisibleMap || {});

    const cooldownTimerRef = React.useRef(null);
    const autoPlayedKeyRef = React.useRef('');
    const sessionStartedAtRef = React.useRef(0);
    const hasRecordedCompletionRef = React.useRef(false);
    const recordStartLockRef = React.useRef(false);
    const recordWatchdogRef = React.useRef(null);
    const lastRecordTapAtRef = React.useRef(0);
    const transcriptRef = React.useRef(null);
    const floatingScoreTimerRef = React.useRef(null);
    const scoreOverlayTimerRef = React.useRef(null);
    const [floatingScore, setFloatingScore] = React.useState(null);
    const [scoreOverlayData, setScoreOverlayData] = React.useState(null);
    const [showExitConfirm, setShowExitConfirm] = React.useState(false);

    const activeRole = roleOrder[roundIndex] || null;
    const currentLine = lines[currentLineIndex] || null;

    const getRoleInfo = React.useCallback(
        (roleId) => roles.find((r) => r.id === roleId) || { id: roleId, name: roleId || '?' },
        [roles]
    );

    const resetCooldown = React.useCallback(() => {
        if (cooldownTimerRef.current) {
            clearInterval(cooldownTimerRef.current);
            cooldownTimerRef.current = null;
        }
        setCooldownSeconds(0);
    }, []);

    React.useEffect(() => {
        return () => {
            resetCooldown();
            if (floatingScoreTimerRef.current) {
                clearTimeout(floatingScoreTimerRef.current);
                floatingScoreTimerRef.current = null;
            }
            if (recordWatchdogRef.current) {
                clearTimeout(recordWatchdogRef.current);
                recordWatchdogRef.current = null;
            }
            recordStartLockRef.current = false;
            if (window.speechSynthesis) {
                window.speechSynthesis.cancel();
            }
        };
    }, [resetCooldown]);

    const clearDialogueSession = React.useCallback(() => {
        sessionStorage.removeItem(sessionKey);
    }, [sessionKey]);

    // 🎵 后台预加载对话音频
    React.useEffect(() => {
        if (window.AudioService && typeof window.AudioService.preloadDialogueAudios === 'function' && lines.length > 0) {
            window.AudioService.preloadDialogueAudios(lines);
            console.log(`[DialoguePractice] 已启动后台预加载 ${lines.length} 句对话音频`);
        }
    }, [lines]);

    const saveDialogueSession = React.useCallback(() => {
        if (phase === 'allComplete') return;
        if (!roleOrder.length) return;

        const payload = {
            phase,
            roleOrder,
            roundIndex,
            currentLineIndex,
            stats,
            feedback,
            recognizedText,
            translationVisibleMap,
            sessionStartedAt: sessionStartedAtRef.current || Date.now()
        };
        sessionStorage.setItem(sessionKey, JSON.stringify(payload));
    }, [
        phase,
        roleOrder,
        roundIndex,
        currentLineIndex,
        stats,
        feedback,
        recognizedText,
        translationVisibleMap,
        sessionKey
    ]);

    React.useEffect(() => {
        if (savedSession && savedSession.sessionStartedAt) {
            sessionStartedAtRef.current = savedSession.sessionStartedAt;
            setFeedback((prev) => prev || '已恢复上次对话进度');
        }
    }, [savedSession]);

    React.useEffect(() => {
        if (!isDebugMode) return;
        if (!Array.isArray(roleOrder) || roleOrder.length <= 1) return;
        const currentRole = roleOrder[Math.min(roundIndex, roleOrder.length - 1)] || roleOrder[0];
        setRoleOrder([currentRole]);
        setRoundIndex(0);
        if (phase === 'roleComplete') {
            setPhase('practicing');
        }
    }, [isDebugMode, roleOrder, roundIndex, phase]);

    React.useEffect(() => {
        if (phase === 'practicing' || phase === 'roleComplete') {
            saveDialogueSession();
        }
    }, [phase, roundIndex, currentLineIndex, stats, feedback, recognizedText, translationVisibleMap, saveDialogueSession]);

    const startCooldownDisplay = React.useCallback((seconds) => {
        const initial = Math.max(1, seconds || 5);
        if (cooldownTimerRef.current) {
            setCooldownSeconds((prev) => Math.max(prev, initial));
            return;
        }

        setCooldownSeconds(initial);

        if (cooldownTimerRef.current) {
            clearInterval(cooldownTimerRef.current);
            cooldownTimerRef.current = null;
        }

        cooldownTimerRef.current = setInterval(() => {
            const remaining = window.SpeechRecognitionService.checkCooldown();
            if (!remaining) {
                resetCooldown();
                return;
            }
            setCooldownSeconds(remaining);
        }, 250);
    }, [resetCooldown]);

    const speakWithTTS = React.useCallback((text) => {
        return new Promise((resolve) => {
            if (!text || !window.speechSynthesis || !window.SpeechSynthesisUtterance) {
                resolve();
                return;
            }

            try {
                window.speechSynthesis.cancel();
                const utterance = new SpeechSynthesisUtterance(text);
                utterance.lang = 'en-US';
                utterance.rate = 0.9;
                utterance.pitch = 1.0;
                utterance.onend = () => resolve();
                utterance.onerror = () => resolve();
                window.speechSynthesis.speak(utterance);
            } catch (e) {
                resolve();
            }
        });
    }, []);

    const playLineAudio = React.useCallback(async (line) => {
        if (!line) return;

        if (line.audio) {
            await window.AudioService.play(line.audio);
        }

        if (!line.audio && line.text) {
            await speakWithTTS(line.text);
        }
    }, [speakWithTTS]);

    const finishCurrentRoundOrAll = React.useCallback(() => {
        if (roundIndex < roleOrder.length - 1) {
            setPhase('roleComplete');
            return;
        }
        setPhase('allComplete');
        // 播放对话完成音频
        if (window.AudioService && window.AudioService.playCompletion) {
            window.AudioService.playCompletion('dialogue');
        }
    }, [roundIndex, roleOrder.length]);

    const advanceLine = React.useCallback(() => {
        setCurrentLineIndex((prev) => {
            if (prev < lines.length - 1) {
                return prev + 1;
            }
            finishCurrentRoundOrAll();
            return prev;
        });
    }, [lines.length, finishCurrentRoundOrAll]);

    const handleSelectRole = (roleId) => {
        const secondary = roles.find((role) => role.id !== roleId);
        const nextOrder = (isDebugMode || !secondary) ? [roleId] : [roleId, secondary.id];

        setRoleOrder(nextOrder);
        setRoundIndex(0);
        setCurrentLineIndex(0);
        setStats({ correct: 0, retry: 0 });
        setFeedback('对方会自动说台词，你读自己的台词');
        setRecognizedText('');
        setCompletionResult(null);
        setTranslationVisibleMap({});
        sessionStartedAtRef.current = Date.now();
        hasRecordedCompletionRef.current = false;
        autoPlayedKeyRef.current = '';
        resetCooldown();
        setPhase('practicing');
    };

    const handleSwitchRole = () => {
        const nextRound = roundIndex + 1;
        if (nextRound >= roleOrder.length) {
            setPhase('allComplete');
            // 播放对话完成音频
            if (window.AudioService && window.AudioService.playCompletion) {
                window.AudioService.playCompletion('dialogue');
            }
            return;
        }

        autoPlayedKeyRef.current = '';
        setRoundIndex(nextRound);
        setCurrentLineIndex(0);
        setRecognizedText('');
        setFeedback('角色已切换，继续对话');
        setTranslationVisibleMap({});
        resetCooldown();
        setPhase('practicing');
    };

    const confirmExitDialogue = React.useCallback(() => {
        setShowExitConfirm(false);
        if (phase === 'practicing' || phase === 'roleComplete') {
            saveDialogueSession();
        }
        if (typeof onExit === 'function') {
            onExit();
        }
    }, [phase, saveDialogueSession, onExit]);

    const handleExitDialogue = React.useCallback((event) => {
        if (event) {
            if (typeof event.preventDefault === 'function') event.preventDefault();
            if (typeof event.stopPropagation === 'function') event.stopPropagation();
        }
        setShowExitConfirm(true);
    }, []);

    const handlePlayTemplate = async () => {
        if (!currentLine || isAutoPlaying || isListening || isTemplatePlaying) return;
        setIsTemplatePlaying(true);
        try {
            await playLineAudio(currentLine);
        } finally {
            setIsTemplatePlaying(false);
        }
    };

    const handleReplayLine = async (line) => {
        if (!line || isAutoPlaying || isListening || isTemplatePlaying) return;
        if (line.role === activeRole) return;
        setIsTemplatePlaying(true);
        try {
            await playLineAudio(line);
        } finally {
            setIsTemplatePlaying(false);
        }
    };

    const toggleTranslation = (key) => {
        setTranslationVisibleMap((prev) => ({
            ...prev,
            [key]: !prev[key]
        }));
    };

    const showFloatingScore = React.useCallback((starsRaw) => {
        const passStars = Math.max(1, Math.min(5, Number(window.APP_CONFIG?.ASR_PASS_STARS || 3)));
        const stars = Math.max(1, Math.min(5, Math.round(starsRaw)));
        const pass = stars >= passStars;
        setFloatingScore({ stars, pass });

        if (floatingScoreTimerRef.current) {
            clearTimeout(floatingScoreTimerRef.current);
        }
        floatingScoreTimerRef.current = setTimeout(() => {
            setFloatingScore(null);
            floatingScoreTimerRef.current = null;
        }, 1400);
    }, []);

    const handleStartRecording = () => {
        if (!currentLine || phase !== 'practicing') return;
        if (currentLine.role !== activeRole) return;
        if (isAutoPlaying || isTemplatePlaying) return;
        if (recordStartLockRef.current) return;
        const isStopping = isListening;

        const now = Date.now();
        if (!isStopping && now - lastRecordTapAtRef.current < 450) {
            return;
        }
        lastRecordTapAtRef.current = now;

        recordStartLockRef.current = true;
        if (!isStopping) {
            setIsListening(true);
            setRecognizedText('');
            setFeedback('');

            if (recordWatchdogRef.current) {
                clearTimeout(recordWatchdogRef.current);
                recordWatchdogRef.current = null;
            }
            recordWatchdogRef.current = setTimeout(() => {
                if (!recordStartLockRef.current) return;
                recordStartLockRef.current = false;
                setIsListening(false);
                setFeedback('🤔 录音超时，请重试');
                try {
                    window.SpeechRecognitionService.cleanup();
                } catch (e) {
                    // ignore
                }
            }, 30000);
        } else {
            setFeedback('');
        }

        window.SpeechRecognitionService.startRecognition(
            currentLine.text,
            (success, spokenText, similarity, meta = {}) => {
                recordStartLockRef.current = false;
                if (recordWatchdogRef.current) {
                    clearTimeout(recordWatchdogRef.current);
                    recordWatchdogRef.current = null;
                }
                setIsListening(false);
                if (success) {
                    setStats((prev) => ({ ...prev, correct: prev.correct + 1 }));
                    setRecognizedText(spokenText || '');
                    setRecognizedText(spokenText || '');
                    if (meta && typeof meta.stars === 'number') {
                        // Show Score Overlay
                        setScoreOverlayData(meta);
                        if (scoreOverlayTimerRef.current) clearTimeout(scoreOverlayTimerRef.current);
                        scoreOverlayTimerRef.current = setTimeout(() => setScoreOverlayData(null), 2000);

                        setFeedback('');
                    } else {
                        setFeedback(`通过 ${(similarity * 100).toFixed(0)}%`);
                    }
                    setTimeout(() => {
                        setFeedback('');
                        advanceLine();
                    }, 480);
                } else {
                    setStats((prev) => ({ ...prev, retry: prev.retry + 1 }));
                    setRecognizedText(spokenText || '');
                    if (meta && typeof meta.stars === 'number') {
                        // Show Score Overlay (Fail)
                        setScoreOverlayData(meta);
                        if (scoreOverlayTimerRef.current) clearTimeout(scoreOverlayTimerRef.current);
                        scoreOverlayTimerRef.current = setTimeout(() => setScoreOverlayData(null), 2000);

                        setFeedback('');
                    } else {
                        setFeedback('没听清，再试一次');
                    }
                }
            },
            (error, isCooldown = false, seconds = 0, meta = {}) => {
                if (meta?.type === 'recording_started' || meta?.type === 'processing' || meta?.type === 'min_record_wait') {
                    recordStartLockRef.current = false;
                    setIsListening(true);
                    setFeedback('');
                    return;
                }
                recordStartLockRef.current = false;
                if (recordWatchdogRef.current) {
                    clearTimeout(recordWatchdogRef.current);
                    recordWatchdogRef.current = null;
                }
                setIsListening(false);

                const noPenaltyTypes = ['busy', 'debounce', 'cooldown', 'resetting'];
                const shouldCountRetry = !noPenaltyTypes.includes(meta?.type);
                if (shouldCountRetry) {
                    setStats((prev) => ({ ...prev, retry: prev.retry + 1 }));
                }

                setFeedback(error || '没听清，再试一次');
                if (isCooldown && seconds > 0) {
                    startCooldownDisplay(seconds);
                }
            },
            9000
        );
    };

    React.useEffect(() => {
        if (phase !== 'practicing') return;
        const container = transcriptRef.current;
        if (!container) return;
        const activeNode = container.querySelector(`[data-line-idx="${currentLineIndex}"]`);
        if (!activeNode) return;
        activeNode.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, [phase, currentLineIndex, roundIndex]);

    React.useEffect(() => {
        if (phase !== 'practicing' || !currentLine || !activeRole) return;
        if (currentLine.role === activeRole) return;

        const playKey = `${roundIndex}-${currentLineIndex}-${activeRole}`;
        if (autoPlayedKeyRef.current === playKey) return;
        autoPlayedKeyRef.current = playKey;

        let cancelled = false;
        (async () => {
            setIsAutoPlaying(true);
            setFeedback('');

            try {
                await playLineAudio(currentLine);
            } catch (e) {
                // ignore
            }

            if (cancelled) return;

            setIsAutoPlaying(false);
            setFeedback('');
            setTimeout(() => {
                if (!cancelled) advanceLine();
            }, 260);
        })();

        return () => {
            cancelled = true;
        };
    }, [
        phase,
        activeRole,
        roundIndex,
        currentLineIndex,
        currentLine,
        getRoleInfo,
        playLineAudio,
        advanceLine
    ]);

    React.useEffect(() => {
        if (phase !== 'allComplete') return;
        clearDialogueSession();
        if (hasRecordedCompletionRef.current) return;
        hasRecordedCompletionRef.current = true;

        if (!window.ProgressService || typeof window.ProgressService.recordDialogueCompletion !== 'function') {
            return;
        }

        const roleCompletedCounts = roleOrder.reduce((acc, roleId) => {
            acc[roleId] = (acc[roleId] || 0) + 1;
            return acc;
        }, {});

        const durationSec = sessionStartedAtRef.current > 0
            ? Math.max(0, Math.round((Date.now() - sessionStartedAtRef.current) / 1000))
            : 0;

        const result = window.ProgressService.recordDialogueCompletion({
            dialogueId: dialogue?.id,
            dialogueTitle: dialogue?.title,
            grade: dialogue?.grade || dialogue?.category,
            semester: dialogue?.semester,
            unit: dialogue?.unit,
            lesson: dialogue?.lesson,
            scene: dialogue?.scene,
            correct: stats.correct,
            retry: stats.retry,
            durationSec,
            roleCompletedCounts
        });

        setCompletionResult(result || null);
    }, [phase, roleOrder, dialogue, stats.correct, stats.retry, clearDialogueSession]);

    const currentRound = roundIndex + 1;
    const totalRounds = roleOrder.length || 1;
    const totalAttempts = Math.max(1, stats.correct + stats.retry);
    const accuracy = stats.correct / totalAttempts;
    const completionStars = Math.max(1, Math.min(5, Math.round(accuracy * 5)));
    const completionMood = completionStars >= 4 ? '🤩' : completionStars >= 3 ? '🙂' : '🙁';
    const phaseMeta = [
        { key: 'select', label: '角色', icon: 'fa-user-check', color: 'bg-[#A29BFE]' },
        { key: 'practicing', label: '对话', icon: 'fa-comments', color: 'bg-[#FF9F43]' },
        { key: 'allComplete', label: '完成', icon: 'fa-award', color: 'bg-[#1DD1A1]' }
    ];
    const currentPhaseIndex = phase === 'roleComplete'
        ? 1
        : Math.max(0, phaseMeta.findIndex((item) => item.key === phase));
    const dialogueCurrent = phase === 'select'
        ? 0
        : Math.min(lines.length, currentLineIndex + 1);
    const dialogueTotal = Math.max(1, lines.length);
    const dialogueProgressPercent = phase === 'select'
        ? 0
        : (dialogueCurrent / dialogueTotal) * 100;
    const renderExitConfirmOverlay = () => {
        if (!showExitConfirm) return null;
        return (
            <div className="fixed inset-0 z-[1800] bg-black/35 backdrop-blur-sm flex items-center justify-center p-4">
                <div className="w-full max-w-sm rounded-3xl border-2 border-[var(--border-soft)] bg-white p-5 shadow-2xl">
                    <h3 className="text-lg font-black text-[var(--text-main)]">退出对话？</h3>
                    <p className="mt-2 text-sm font-bold text-[var(--text-muted)]">
                        退出后会保存对话进度，下次可继续。
                    </p>
                    <div className="mt-4 flex gap-2">
                        <button
                            onClick={() => setShowExitConfirm(false)}
                            className="btn-ghost flex-1 h-11 text-sm font-black"
                            type="button"
                        >
                            继续练习
                        </button>
                        <button
                            onClick={confirmExitDialogue}
                            className="btn-playful flex-1 h-11 text-sm !rounded-2xl"
                            type="button"
                        >
                            确认退出
                        </button>
                    </div>
                </div>
            </div>
        );
    };

    if (phase === 'select') {
        return (
            <div className="practice-shell animate-fade-in">
                <div className="flex items-center justify-start mb-1">
                    <button onClick={handleExitDialogue} className="btn-ghost w-12 h-12" aria-label="退出对话" type="button">
                        <i className="fa-solid fa-arrow-left text-2xl text-[var(--text-muted)]"></i>
                    </button>
                </div>

                <div className="phase-strip">
                    {phaseMeta.map((item, index) => (
                        <React.Fragment key={item.key}>
                            <div className={`phase-chip ${index === currentPhaseIndex
                                ? `phase-chip-active ${item.color}`
                                : index < currentPhaseIndex
                                    ? 'phase-chip-done'
                                    : 'phase-chip-idle'
                                }`}>
                                <i className={`fa-solid ${index < currentPhaseIndex ? 'fa-check' : item.icon}`}></i>
                                <span className="text-xs">{item.label}</span>
                            </div>
                            {index < phaseMeta.length - 1 && (
                                <div className={`phase-connector ${index < currentPhaseIndex ? 'phase-connector-done' : ''}`}></div>
                            )}
                        </React.Fragment>
                    ))}
                </div>

                <div className="progress-panel">
                    <div className="progress-head">
                        <span className="progress-label">
                            PROGRESS: {dialogueCurrent} / {dialogueTotal}
                        </span>
                        <div className="status-pills">
                            <span className="status-pill status-pill-ok">{stats.correct} 对</span>
                            <span className="status-pill status-pill-bad">{stats.retry} 重试</span>
                        </div>
                    </div>
                    <div className="progress-track">
                        <div
                            className="progress-fill"
                            style={{ width: `${dialogueProgressPercent}%` }}
                        />
                    </div>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar pb-2">
                    <div className="text-center mb-6">
                        <div className="inline-block px-4 py-1.5 rounded-2xl bg-[#FFEAA7] text-[#D35400] text-[10px] font-black uppercase tracking-widest mb-3 shadow-sm">
                            Role Play 🎭
                        </div>
                        <h2 className="text-3xl font-black text-[var(--text-main)] mb-2">{title}</h2>
                        <p className="text-sm font-bold text-[var(--text-muted)] opacity-70">选择角色后，必须通过语音识别才能推进</p>
                    </div>

                    <div className="grid grid-cols-2 gap-4 w-full">
                        {roles.map((role) => (
                            <button
                                key={role.id}
                                onClick={() => handleSelectRole(role.id)}
                                className="bento-card group flex flex-col items-center py-7 hover:bg-white transition-all border-2"
                            >
                                <div className="w-20 h-20 rounded-[28px] bg-[var(--bg-canvas)] flex items-center justify-center mb-4 shadow-sm border-4 border-white overflow-hidden">
                                    {role.avatar ? (
                                        <img src={role.avatar} alt={role.name} className="w-full h-full object-cover" />
                                    ) : (
                                        <i className="fa-solid fa-user-astronaut text-3xl text-[var(--accent-primary)]"></i>
                                    )}
                                </div>
                                <span className="text-xl font-black text-[var(--text-main)]">{role.name}</span>
                                <span className="text-[10px] font-black text-[var(--text-muted)] uppercase mt-2">选择此角色</span>
                            </button>
                        ))}
                    </div>
                </div>
                {renderExitConfirmOverlay()}
            </div>
        );
    }

    if (phase === 'roleComplete') {
        const nextRole = roleOrder[roundIndex + 1];
        return (
            <div className="practice-shell !absolute !inset-0 flex flex-col bg-white/95 backdrop-blur-sm overflow-hidden z-[60] items-center justify-center p-4 animate-fade-in">
                <div className="w-full max-w-3xl bento-card shadow-xl shadow-purple-500/10 border border-gray-100 bg-white p-6 md:p-10 animate-bounce-in relative overflow-hidden">
                    {/* Decorative Blob */}
                    <div className="absolute top-0 right-0 w-64 h-64 bg-purple-100/30 rounded-full blur-3xl -translate-y-1/2 translate-x-1/3 pointer-events-none"></div>

                    <div className="relative z-10 grid grid-cols-1 md:grid-cols-2 gap-8 md:gap-12 items-center">
                        {/* Left: Role Visual */}
                        <div className="relative flex flex-col items-center justify-center py-4 md:py-6">
                            <div className="absolute inset-0 bg-gradient-to-tr from-emerald-50 to-teal-50 rounded-[32px] -rotate-2 scale-105 z-0 border border-emerald-100/50"></div>
                            <div className="relative z-10">
                                <div className="w-32 h-32 md:w-40 md:h-40 rounded-[36px] border-4 border-white shadow-lg overflow-hidden relative bg-white">
                                    {getRoleInfo(activeRole).avatar ? (
                                        <img src={getRoleInfo(activeRole).avatar} alt={getRoleInfo(activeRole).name} className="w-full h-full object-cover" />
                                    ) : (
                                        <div className="w-full h-full bg-gray-50 flex items-center justify-center">
                                            <span className="text-4xl font-black text-gray-300">{getRoleInfo(activeRole).name?.[0]}</span>
                                        </div>
                                    )}
                                </div>
                                <div className="absolute -bottom-2 -right-2 w-10 h-10 md:w-12 md:h-12 bg-[#10AC84] rounded-full border-4 border-white flex items-center justify-center text-white shadow-md animate-bounce-small">
                                    <i className="fa-solid fa-check text-lg md:text-xl"></i>
                                </div>
                            </div>
                            <p className="relative z-10 mt-5 text-[#10AC84] font-black text-xs uppercase tracking-[0.2em] bg-emerald-50 px-4 py-1.5 rounded-full border border-emerald-100/60 shadow-sm">
                                COMPLETED
                            </p>
                        </div>

                        {/* Right: Actions */}
                        <div className="flex flex-col items-center md:items-start text-center md:text-left">
                            <h2 className="text-3xl md:text-4xl font-black text-[var(--text-main)] mb-2 tracking-tight">
                                {getRoleInfo(activeRole).name} 角色完成
                            </h2>
                            <p className="text-sm font-bold text-gray-400 mb-6 w-full flex items-center justify-center md:justify-start gap-2">
                                下一轮切换到
                                <span className="px-2 py-0.5 rounded-lg bg-purple-50 text-purple-600 border border-purple-100 flex items-center gap-1.5">
                                    {getRoleInfo(nextRole).avatar && (
                                        <img src={getRoleInfo(nextRole).avatar} className="w-4 h-4 rounded-full object-cover" />
                                    )}
                                    {getRoleInfo(nextRole).name}
                                </span>
                            </p>

                            <button
                                onClick={handleSwitchRole}
                                className="btn-playful w-full h-14 md:h-16 text-lg md:text-xl shadow-lg shadow-[#6C5CE7]/20 mb-3 flex items-center justify-center gap-3 group"
                            >
                                <span>切换到 {getRoleInfo(nextRole).name}</span>
                                <i className="fa-solid fa-arrow-right text-base opacity-60 group-hover:translate-x-1 transition-transform"></i>
                            </button>

                            <button
                                onClick={handleExitDialogue}
                                className="w-full h-12 rounded-2xl text-gray-400 font-bold hover:bg-gray-50 hover:text-gray-600 transition-colors flex items-center justify-center gap-2 text-sm md:text-base"
                            >
                                <i className="fa-solid fa-arrow-left-long text-xs"></i>
                                <span>退出并保存</span>
                            </button>
                        </div>
                    </div>
                </div>
                {renderExitConfirmOverlay()}
            </div>
        );
    }

    // 渲染评分弹窗 (与 WordCardWithRecording 保持一致)
    const renderScoreOverlay = (meta) => {
        if (!meta || !Number.isFinite(meta.stars)) return null;
        const stars = Math.max(1, Math.min(5, Math.round(meta.stars)));
        const passStars = Math.max(1, Math.min(5, Math.round(meta.passStars || 3)));
        const pass = stars >= passStars;

        return (
            <div className="fixed inset-0 z-[60] flex items-center justify-center pointer-events-none">
                <div className={`relative px-8 py-6 rounded-3xl shadow-2xl animate-score-pop ${pass
                    ? 'bg-gradient-to-br from-emerald-50 to-green-100 border-4 border-emerald-400'
                    : 'bg-gradient-to-br from-red-50 to-orange-100 border-4 border-red-300'
                    }`}>
                    <div className="text-center mb-3">
                        <i className={`fa-solid ${pass ? 'fa-face-smile-beam text-emerald-500' : 'fa-face-meh text-orange-400'} text-5xl`}></i>
                    </div>

                    <div className="flex justify-center gap-1 mb-3">
                        {Array.from({ length: 5 }, (_, i) => (
                            <span
                                key={i}
                                className={`text-4xl transition-all duration-300 ${i < stars
                                    ? 'text-yellow-400 drop-shadow-lg animate-star-pop'
                                    : 'text-gray-300'
                                    }`}
                                style={{ animationDelay: `${i * 80}ms` }}
                            >
                                ★
                            </span>
                        ))}
                    </div>

                    <p className={`text-center text-lg font-black ${pass ? 'text-emerald-600' : 'text-red-500'}`}>
                        {pass ? '太棒了！' : `还差 ${passStars - stars} 颗星`}
                    </p>
                </div>
            </div>
        );
    };

    if (phase === 'allComplete' || phase === 'completed') {
        const unlockedBadgeNames = (completionResult?.unlockedBadges || []).map((badgeId) => {
            if (window.BADGE_DEFINITIONS && window.BADGE_DEFINITIONS[badgeId]) {
                return window.BADGE_DEFINITIONS[badgeId].name;
            }
            return badgeId;
        });

        const totalCompleted = completionResult?.stats?.totalCompleted || (stats.correct > 0 ? 1 : 0);
        const unlockedReward = completionResult?.reward || null;

        // Scope merged - variables are now in the main block

        const accuracy = stats.correct / (stats.correct + stats.retry || 1);
        let completionStars = 3;
        let completionMood = '🙂';
        if (accuracy >= 0.9) { completionStars = 5; completionMood = '🤩'; }
        else if (accuracy >= 0.7) { completionStars = 4; completionMood = '😎'; }

        return (
            <div className="practice-shell !absolute !inset-0 flex flex-col bg-white overflow-hidden z-50">
                <div className="w-full practice-content flex flex-col h-full overflow-y-auto custom-scrollbar p-4 md:p-6">
                    <div className="flex-1 min-h-0 flex items-center justify-center">
                        <div className="w-full max-w-4xl bento-card shadow-float px-5 py-6 md:px-8 md:py-8 bg-white border border-gray-100">

                            <div className="grid grid-cols-1 md:grid-cols-[1.2fr_0.8fr] gap-6 md:gap-8 items-stretch">
                                {/* 左侧：核心结果与操作 */}
                                <div className="flex flex-col h-full">
                                    <div className="text-center md:text-left mb-6">
                                        <div className="inline-block p-4 rounded-3xl bg-gradient-to-br from-[#1DD1A1] to-[#10AC84] shadow-lg shadow-[#1DD1A1]/30 mb-4 animate-float">
                                            <i className="fa-solid fa-comments text-5xl text-white"></i>
                                        </div>
                                        <h2 className="text-3xl md:text-4xl font-black text-[var(--text-main)] mb-2 tracking-tight">
                                            对话练习完成
                                        </h2>
                                        <p className="text-sm font-bold text-[#10AC84] uppercase tracking-widest">
                                            正确 {stats.correct} 次 · 重试 {stats.retry} 次
                                        </p>
                                    </div>

                                    <div className="bg-[#F0FDF4] rounded-2xl p-4 border border-[#DCFCE7] mb-6 flex flex-col items-center md:items-start">
                                        <p className="text-[10px] font-black text-[#16A34A] uppercase tracking-widest mb-1">本次表现</p>
                                        <div className="flex items-center gap-3">
                                            <span className="text-4xl">{completionMood}</span>
                                            <div>
                                                <div className="text-2xl font-black text-[#1F2A4A] tracking-widest text-[#F59E0B]">
                                                    {'★'.repeat(completionStars)}{'☆'.repeat(5 - completionStars)}
                                                </div>
                                                <p className="text-xs font-bold text-gray-400">准确率 {Math.round(accuracy * 100)}%</p>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="mt-auto space-y-3">
                                        {(onOpenBadges || onOpenGallery) && (
                                            <div className="grid grid-cols-2 gap-3">
                                                <button
                                                    onClick={onOpenBadges}
                                                    disabled={!onOpenBadges}
                                                    className="h-12 rounded-xl bg-purple-50 hover:bg-purple-100 border border-purple-200 text-purple-600 font-black text-sm transition-colors"
                                                >
                                                    荣誉勋章
                                                </button>
                                                <button
                                                    onClick={onOpenGallery}
                                                    disabled={!onOpenGallery}
                                                    className="h-12 rounded-xl bg-orange-50 hover:bg-orange-100 border border-orange-200 text-orange-600 font-black text-sm transition-colors"
                                                >
                                                    画廊奖励
                                                </button>
                                            </div>
                                        )}

                                        <button
                                            onClick={() => {
                                                clearDialogueSession();
                                                onComplete();
                                            }}
                                            className="btn-playful w-full h-14 text-lg shadow-xl shadow-[#6C5CE7]/20"
                                        >
                                            返回列表
                                        </button>
                                    </div>
                                </div>

                                {/* 右侧：奖励展示 */}
                                <div className="flex flex-col gap-4">
                                    <div className="relative overflow-hidden rounded-[28px] border-2 border-[#E8EDFF] bg-gradient-to-br from-[#FBFCFF] to-[#F4F7FF] p-6 flex flex-col items-center justify-center flex-1 min-h-[200px]">
                                        {/* 装饰背景 */}
                                        <div className="absolute top-0 right-0 w-32 h-32 bg-blue-100/50 rounded-full blur-3xl -translate-y-1/2 translate-x-1/3"></div>
                                        <div className="absolute bottom-0 left-0 w-24 h-24 bg-purple-100/50 rounded-full blur-2xl translate-y-1/3 -translate-x-1/4"></div>

                                        <div className="relative z-10 w-full">
                                            {unlockedReward ? (
                                                <div className="text-center animate-bounce-in">
                                                    <p className="text-[10px] font-black text-[#D35400] uppercase tracking-widest mb-3">
                                                        ✨ New Gallery Reward
                                                    </p>
                                                    <div className="relative inline-block group">
                                                        <div className="absolute -inset-1 bg-gradient-to-r from-orange-400 to-amber-400 rounded-2xl blur opacity-20 group-hover:opacity-40 transition-opacity"></div>
                                                        <img
                                                            src={window.getRewardUrl ? window.getRewardUrl(unlockedReward.series, unlockedReward.id) : `gallery/${unlockedReward.series}/${unlockedReward.id}.jpg`}
                                                            alt="reward"
                                                            className="relative w-32 h-32 md:w-36 md:h-36 rounded-xl object-cover border-4 border-white shadow-lg rotate-3 group-hover:rotate-0 transition-transform duration-300"
                                                        />
                                                    </div>
                                                    <p className="text-sm font-black text-[#D35400] mt-3">已解锁 #{unlockedReward.id}</p>
                                                </div>
                                            ) : unlockedBadgeNames.length > 0 ? (
                                                <div className="text-center animate-bounce-in">
                                                    <div className="w-24 h-24 rounded-full bg-purple-100 flex items-center justify-center mx-auto mb-3">
                                                        <i className="fa-solid fa-medal text-5xl text-purple-500"></i>
                                                    </div>
                                                    <p className="text-[10px] font-black text-[#7C3AED] uppercase tracking-widest">Honor Unlocked</p>
                                                    <p className="text-lg font-black text-[#7C3AED] mt-1">
                                                        {unlockedBadgeNames.join('、')}
                                                    </p>
                                                </div>
                                            ) : (
                                                <div className="text-center opacity-80">
                                                    <div className="w-20 h-20 rounded-2xl bg-white border border-gray-100 flex items-center justify-center mx-auto mb-3 shadow-sm">
                                                        <i className="fa-solid fa-trophy text-3xl text-yellow-400"></i>
                                                    </div>
                                                    <p className="text-sm font-black text-gray-500">累计练习</p>
                                                    <p className="text-3xl font-black text-[var(--accent-primary)]">{totalCompleted} <span className="text-sm text-gray-400">次</span></p>
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {/* 补充信息 */}
                                    {!unlockedReward && !unlockedBadgeNames.length && (
                                        <div className="px-5 py-4 rounded-2xl bg-[#FFF9DB] border border-[#FFEAA7]/60 text-center">
                                            <p className="text-xs font-bold text-[#D97706]">
                                                <i className="fa-solid fa-lightbulb mr-1.5"></i>
                                                坚持练习可以解锁更多隐藏图片哦！
                                            </p>
                                        </div>
                                    )}
                                </div>
                            </div>

                        </div>
                    </div>
                </div>
            </div>
        );
    }

    if (!currentLine || !activeRole) {
        return null;
    }

    return (
        <div className="practice-shell !absolute !inset-0 flex flex-col bg-white overflow-hidden z-50">
            {/* 1. 顶部 Header 区域 (固定) */}
            <div className="flex-none z-10 bg-[var(--bg-body)]/95 backdrop-blur-sm sticky top-0 shadow-sm/50">
                <div className="px-1 pt-1">
                    <button onClick={handleExitDialogue} className="btn-ghost w-12 h-12" aria-label="退出对话" type="button">
                        <i className="fa-solid fa-arrow-left text-2xl text-[var(--text-muted)]"></i>
                    </button>
                </div>
                <div className="phase-strip pt-0">
                    {phaseMeta.map((item, index) => (
                        <React.Fragment key={item.key}>
                            <div className={`phase-chip ${index === currentPhaseIndex
                                ? `phase-chip-active ${item.color}`
                                : index < currentPhaseIndex
                                    ? 'phase-chip-done'
                                    : 'phase-chip-idle'
                                }`}>
                                <i className={`fa-solid ${index < currentPhaseIndex ? 'fa-check' : item.icon}`}></i>
                                <span className="text-xs">{item.label}</span>
                            </div>
                            {index < phaseMeta.length - 1 && (
                                <div className={`phase-connector ${index < currentPhaseIndex ? 'phase-connector-done' : ''}`}></div>
                            )}
                        </React.Fragment>
                    ))}
                </div>

                <div className="progress-panel border-b border-gray-100 mb-0 rounded-b-2xl rounded-t-none bg-white">
                    <div className="progress-head">
                        <span className="progress-label">
                            PROGRESS: {dialogueCurrent} / {dialogueTotal}
                        </span>
                        <div className="status-pills">
                            <span className="status-pill status-pill-ok">{stats.correct} 对</span>
                            <span className="status-pill status-pill-bad">{stats.retry} 重试</span>
                        </div>
                    </div>
                    <div className="progress-track">
                        <div
                            className="progress-fill"
                            style={{ width: `${dialogueProgressPercent}%` }}
                        />
                    </div>
                    <p className="mt-1 text-[10px] font-black text-[var(--text-muted)] uppercase tracking-widest opacity-70 text-center">
                        ROUND {currentRound}/{totalRounds} · 角色 {getRoleInfo(activeRole).name}
                    </p>
                    <p className="mt-1 text-center text-sm font-black text-[var(--text-main)] truncate px-4">
                        {title}
                    </p>
                </div>
            </div>

            {/* 2. 中间聊天区域 (可滚动) */}
            <div className="flex-1 min-h-0 relative w-full bg-slate-50">
                <div
                    ref={transcriptRef}
                    className="absolute inset-0 w-full h-full overflow-y-auto custom-scrollbar p-4 space-y-5"
                >
                    {lines.slice(0, currentLineIndex + 1).map((line, idx) => {
                        const isMe = line.role === activeRole;
                        const isCurrent = idx === currentLineIndex;
                        const roleInfo = getRoleInfo(line.role);
                        const canReplay = !isMe && !isListening && !isAutoPlaying && !isTemplatePlaying;
                        const lineKey = `${line.role}-${idx}`;
                        const showTranslation = !!translationVisibleMap[lineKey];
                        const displayText = showTranslation && line.translation ? line.translation : line.text;

                        return (
                            <div key={`${line.role}-${idx}`} data-line-idx={idx} className={`flex gap-3 ${isMe ? 'flex-row-reverse' : 'flex-row'} animate-fade-in-up`}>
                                {/* 头像 */}
                                <div className="flex-none flex flex-col items-center gap-1 opacity-90">
                                    <div className="w-9 h-9 rounded-full bg-white border border-gray-200 shadow-sm flex items-center justify-center overflow-hidden">
                                        {roleInfo.avatar ? (
                                            <img src={roleInfo.avatar} alt={roleInfo.name} className="w-full h-full object-cover" />
                                        ) : (
                                            <span className="text-xs font-black text-gray-400">{roleInfo.name.charAt(0)}</span>
                                        )}
                                    </div>
                                    <span className="text-[9px] font-bold text-gray-400">{roleInfo.name}</span>
                                </div>

                                {/* 气泡 */}
                                <div className={`max-w-[72%] ${isMe ? 'items-end' : 'items-start'} flex flex-col`}>
                                    <div
                                        onClick={() => toggleTranslation(lineKey)}
                                        className={`relative px-4 py-2.5 rounded-2xl shadow-sm border text-[15px] cursor-pointer transition-all duration-200 hover:shadow-md ${isMe
                                            ? isCurrent
                                                ? 'bg-gradient-to-br from-[#6C5CE7] to-[#8E78FF] text-white border-transparent rounded-tr-md'
                                                : 'bg-[#F3E8FF] border-[#D8B4FE]/30 text-[#4B5563] rounded-tr-md'
                                            : isCurrent
                                                ? 'bg-white border-[#1DD1A1] ring-2 ring-[#1DD1A1]/10 rounded-tl-md'
                                                : 'bg-white border-gray-100 text-[#374151] rounded-tl-md'
                                            }`}
                                        role="button"
                                    >
                                        <p className="font-bold leading-relaxed">{displayText}</p>

                                        {/* 翻译提示小点 */}
                                        {!showTranslation && (
                                            <div className={`absolute -bottom-1 ${isMe ? '-left-1' : '-right-1'} w-2 h-2 rounded-full ${line.translation ? 'bg-[var(--accent-secondary)]' : 'hidden'}`}></div>
                                        )}

                                        {!isMe && (
                                            <button
                                                type="button"
                                                onClick={(event) => {
                                                    event.stopPropagation();
                                                    handleReplayLine(line);
                                                }}
                                                disabled={!canReplay}
                                                className="absolute -right-9 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/50 border border-gray-200 text-gray-400 flex items-center justify-center hover:bg-white active:scale-95 transition-all text-xs"
                                                title="重播"
                                            >
                                                <i className={`fa-solid ${isTemplatePlaying ? 'fa-spinner fa-spin' : 'fa-volume-high'}`}></i>
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                    {/* 底部垫一下 */}
                    <div className="h-2"></div>
                </div>
            </div>

            {/* 3. 底部 Dock 区域 (固定) */}
            <div className="flex-none z-20 w-full bg-white border-t border-gray-100 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-3 px-4 shadow-[0_-4px_30px_rgba(0,0,0,0.03)]">
                {/* 悬浮提示区 */}
                {(floatingScore || feedback || cooldownSeconds > 0) && (
                    <div className="absolute left-0 right-0 -top-14 flex justify-center pointer-events-none">
                        <div className="px-4 py-2 rounded-full border border-indigo-100 shadow-lg backdrop-blur-md bg-white/95 flex items-center gap-3 animate-bounce-in">
                            {floatingScore ? (
                                <span className={`font-black text-sm ${floatingScore.pass ? 'text-[#0F9C73]' : 'text-[#C94A4A]'
                                    }`}>
                                    <span className="mr-1.5">{floatingScore.pass ? '🙂' : '🙁'}</span>
                                    {'★'.repeat(floatingScore.stars)}{'☆'.repeat(5 - floatingScore.stars)}
                                </span>
                            ) : null}
                            {feedback ? (
                                <span className="text-xs font-bold text-[#4B63D0] max-w-[200px] truncate">
                                    {feedback}
                                </span>
                            ) : null}
                            {cooldownSeconds > 0 && (
                                <span className="text-xs font-bold text-[#E67E22] bg-[#FFF3E0] px-2 py-0.5 rounded-md">冷却 {cooldownSeconds}s</span>
                            )}
                        </div>
                    </div>
                )}

                <div className="flex items-center gap-3 max-w-2xl mx-auto">
                    <button
                        onClick={handlePlayTemplate}
                        disabled={isTemplatePlaying || isAutoPlaying || isListening}
                        className="flex-none w-11 h-11 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center transition-all active:scale-95 disabled:opacity-50"
                        title="重听当前句"
                    >
                        <i className={`fa-solid ${isTemplatePlaying ? 'fa-spinner fa-spin' : 'fa-volume-high'} text-sm`}></i>
                    </button>

                    <button
                        onClick={handleStartRecording}
                        disabled={currentLine.role !== activeRole || isAutoPlaying || isTemplatePlaying}
                        className={`flex-1 h-11 rounded-full font-black text-[15px] shadow-md transition-all active:scale-95 flex items-center justify-center gap-2 ${isListening
                            ? 'bg-red-500 hover:bg-red-600 text-white shadow-red-500/30'
                            : 'bg-[#6C5CE7] hover:bg-[#5E4FD6] text-white shadow-[#6C5CE7]/30'
                            } disabled:opacity-50 disabled:cursor-not-allowed`}
                    >
                        <i className={`fa-solid ${(isListening ? 'fa-stop' : 'fa-microphone')}`}></i>
                        <span>{isListening ? '停止录音 ✋' : '开始录音 🎙️'}</span>
                    </button>

                    {/* 预留: 键盘/切换输入模式按钮 */}
                    {/* <div className="w-12"></div> */}
                </div>
            </div>
            {/* 评分弹窗 Overlay */}
            {scoreOverlayData && renderScoreOverlay(scoreOverlayData)}
            {renderExitConfirmOverlay()}
        </div>
    );
}

window.DialoguePractice = DialoguePractice;
