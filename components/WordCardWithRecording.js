// components/WordCardWithRecording.js - Sophisticated Playground 风格单词卡

// 撒花效果组件 - 适配趣玩空间配色
function Confetti() {
    const colors = ['#FF9F43', '#1DD1A1', '#A29BFE', '#48CAE4', '#FF9FF3'];
    const confettiPieces = Array.from({ length: 40 }, (_, i) => ({
        id: i,
        color: colors[Math.floor(Math.random() * colors.length)],
        left: Math.random() * 100,
        delay: Math.random() * 0.5,
        size: 8 + Math.random() * 12
    }));

    return (
        <div className="fixed inset-0 pointer-events-none z-50 overflow-hidden">
            {confettiPieces.map(piece => (
                <div
                    key={piece.id}
                    className="confetti rounded-full"
                    style={{
                        '--tx': `${(Math.random() - 0.5) * 600}px`, // 随机扩散 X
                        '--ty': `${(Math.random() - 0.5) * 600}px`, // 随机扩散 Y
                        left: '50%', // 从中心爆发
                        top: '50%',
                        width: piece.size,
                        height: piece.size,
                        backgroundColor: piece.color,
                        animationDelay: `${piece.delay}s`
                    }}
                />
            ))}
        </div>
    );
}

function WordCardWithRecording({ wordData, vocabularyId, onComplete, onReadProgress }) {
    const [isFlipped, setIsFlipped] = React.useState(false);
    const [readCount, setReadCount] = React.useState(0);
    const [phase, setPhase] = React.useState('idle'); // idle, playing, recording, success, error, cooldown, sentence, skip
    const [errorMessage, setErrorMessage] = React.useState('');
    const [isPlaying, setIsPlaying] = React.useState(false);
    const [showConfetti, setShowConfetti] = React.useState(false);
    const [wordScoreMeta, setWordScoreMeta] = React.useState(null);
    const [wordLowStarStreak, setWordLowStarStreak] = React.useState(0);

    // 冷却倒计时状态
    const [cooldownSeconds, setCooldownSeconds] = React.useState(0);
    const [cooldownTotalSeconds, setCooldownTotalSeconds] = React.useState(0);
    const [minRecordRemainingMs, setMinRecordRemainingMs] = React.useState(0);
    const [minRecordTotalMs, setMinRecordTotalMs] = React.useState(0);
    const cooldownTimerRef = React.useRef(null);
    const minRecordTimerRef = React.useRef(null);
    const lastWordRecordTapRef = React.useRef(0);
    const lastSentenceRecordTapRef = React.useRef(0);
    const wordRecordWatchdogRef = React.useRef(null);
    const sentenceRecordWatchdogRef = React.useRef(null);

    // 句子跟读状态（要读3次，和单词一样）
    const [sentenceReadCount, setSentenceReadCount] = React.useState(0);
    const [sentencePhase, setSentencePhase] = React.useState('idle'); // idle, recording, success, error
    const [sentenceError, setSentenceError] = React.useState('');
    const [sentenceScoreMeta, setSentenceScoreMeta] = React.useState(null);
    const wordLowStarStreakRef = React.useRef(0);
    const LOW_STAR_SKIP_THRESHOLD = 5;
    const passStarsDefault = Math.max(1, Math.min(5, Number(window.APP_CONFIG?.ASR_PASS_STARS || 3)));

    // 从设置中获取跟读次数
    const settings = window.ProgressService.getSettings();
    const requiredReads = settings.requiredReads || 3;
    const requiredSentenceReads = settings.requiredReads || 3;

    const { word, translation, phonetic, word_audio, image, sentence, sentence_translation, sentence_audio } = wordData;

    const reportReadProgress = React.useCallback(() => {
        if (typeof onReadProgress === 'function') {
            onReadProgress();
        }
    }, [onReadProgress]);

    const clearMinRecordGate = React.useCallback(() => {
        if (minRecordTimerRef.current) {
            clearInterval(minRecordTimerRef.current);
            minRecordTimerRef.current = null;
        }
        setMinRecordRemainingMs(0);
        setMinRecordTotalMs(0);
    }, []);

    const getMinRecordMs = React.useCallback((isSentenceMode) => {
        const cfg = window.APP_CONFIG || {};
        const fallback = isSentenceMode ? 1800 : 1200;
        const raw = isSentenceMode ? cfg.ASR_MIN_RECORD_MS_SENTENCE : cfg.ASR_MIN_RECORD_MS_WORD;
        const parsed = Number(raw);
        return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
    }, []);

    const startMinRecordGate = React.useCallback((isSentenceMode) => {
        const canCheckRemote = !!window.SpeechRecognitionService
            && typeof window.SpeechRecognitionService.shouldUseRemoteAsr === 'function';
        const shouldUseRemote = canCheckRemote ? window.SpeechRecognitionService.shouldUseRemoteAsr() : false;
        if (!shouldUseRemote) {
            clearMinRecordGate();
            return;
        }

        const totalMs = getMinRecordMs(isSentenceMode);
        const deadline = Date.now() + totalMs;
        setMinRecordTotalMs(totalMs);
        setMinRecordRemainingMs(totalMs);
        if (minRecordTimerRef.current) {
            clearInterval(minRecordTimerRef.current);
        }
        minRecordTimerRef.current = setInterval(() => {
            const remaining = Math.max(0, deadline - Date.now());
            setMinRecordRemainingMs(remaining);
            if (remaining <= 0) {
                clearInterval(minRecordTimerRef.current);
                minRecordTimerRef.current = null;
            }
        }, 100);
    }, [clearMinRecordGate, getMinRecordMs]);

    // 每个新词重置状态
    React.useEffect(() => {
        if (cooldownTimerRef.current) {
            clearInterval(cooldownTimerRef.current);
            cooldownTimerRef.current = null;
        }
        if (minRecordTimerRef.current) {
            clearInterval(minRecordTimerRef.current);
            minRecordTimerRef.current = null;
        }
        setIsFlipped(false);
        setReadCount(0);
        setPhase('idle');
        setErrorMessage('');
        setIsPlaying(false);
        setShowConfetti(false);
        setCooldownSeconds(0);
        setCooldownTotalSeconds(0);
        setMinRecordRemainingMs(0);
        setMinRecordTotalMs(0);
        setWordScoreMeta(null);
        setWordLowStarStreak(0);
        wordLowStarStreakRef.current = 0;
        // 重置句子跟读状态
        setSentenceReadCount(0);
        setSentencePhase('idle');
        setSentenceError('');
        setSentenceScoreMeta(null);
        // 清理遗留定时器
        return () => {
            if (cooldownTimerRef.current) {
                clearInterval(cooldownTimerRef.current);
                cooldownTimerRef.current = null;
            }
            if (minRecordTimerRef.current) {
                clearInterval(minRecordTimerRef.current);
                minRecordTimerRef.current = null;
            }
            if (wordRecordWatchdogRef.current) {
                clearTimeout(wordRecordWatchdogRef.current);
                wordRecordWatchdogRef.current = null;
            }
            if (sentenceRecordWatchdogRef.current) {
                clearTimeout(sentenceRecordWatchdogRef.current);
                sentenceRecordWatchdogRef.current = null;
            }
        };
    }, [wordData]);

    const startCooldownDisplay = (seconds) => {
        const initial = Math.max(1, seconds || 5);
        if (cooldownTimerRef.current) {
            setCooldownSeconds((prev) => Math.max(prev, initial));
            setCooldownTotalSeconds((prev) => Math.max(prev, initial));
            return;
        }

        setPhase('cooldown');
        setCooldownSeconds(initial);
        setCooldownTotalSeconds(initial);
        setErrorMessage('😴 小耳朵休息中...');

        if (cooldownTimerRef.current) {
            clearInterval(cooldownTimerRef.current);
            cooldownTimerRef.current = null;
        }

        cooldownTimerRef.current = setInterval(() => {
            const remaining = window.SpeechRecognitionService.checkCooldown();
            if (!remaining) {
                clearInterval(cooldownTimerRef.current);
                cooldownTimerRef.current = null;
                setCooldownSeconds(0);
                setCooldownTotalSeconds(0);
                setPhase('idle');
                setErrorMessage('');
                return;
            }

            setCooldownSeconds(remaining);
        }, 250);
    };

    // 播放发音
    const handlePlayAudio = async () => {
        if (isPlaying || phase === 'recording') return;

        setIsPlaying(true);
        try {
            await window.AudioService.play(word_audio);
        } catch (error) {
            console.error('播放音频失败:', error);
        } finally {
            setIsPlaying(false);
        }
    };

    // 翻转卡片
    const handleFlip = () => {
        if (phase !== 'recording') {
            setIsFlipped(!isFlipped);
        }
    };

    // 触发撒花并过渡到句子阶段
    const triggerSuccess = () => {
        setPhase('success');
        setShowConfetti(true);

        // 1.5秒后进入句子阶段或完成
        setTimeout(() => {
            if (sentence && sentence_audio) {
                reportReadProgress();
                setPhase('sentence');
                setSentencePhase('idle');
                // 自动播放句子音频一次 -> removed as per user request
                // setTimeout(() => handlePlaySentence(), 500);
            } else {
                reportReadProgress();
                onComplete(true);
            }
        }, 1500);
    };

    // 播放句子音频
    const handlePlaySentence = async () => {
        if (isPlaying) return;
        setIsPlaying(true);
        try {
            await window.AudioService.play(sentence_audio);
        } catch (e) {
            console.error('播放句子音频失败:', e);
        }
        setIsPlaying(false);
    };

    // 句子跟读成功（读满3次）
    const triggerSentenceSuccess = () => {
        setSentencePhase('success');
        setShowConfetti(true);
        setTimeout(() => {
            onComplete(true);
        }, 1500);
    };

    const resolveActiveVocabId = () => wordData?.sourceVocabId || vocabularyId;

    const updateWordLowStarStreak = (isLowStar) => {
        if (isLowStar) {
            wordLowStarStreakRef.current += 1;
        } else {
            wordLowStarStreakRef.current = 0;
        }
        setWordLowStarStreak(wordLowStarStreakRef.current);
        return wordLowStarStreakRef.current;
    };

    const pushWordToErrorBookAndSkip = (stars, passStars) => {
        const activeVocabId = resolveActiveVocabId();
        if (
            !settings.debugMode
            &&
            activeVocabId
            && wordData?.id
            && window.ProgressService
            && typeof window.ProgressService.recordError === 'function'
        ) {
            window.ProgressService.recordError(activeVocabId, wordData.id, word, 'read_along_auto_skip');
        }

        setWordScoreMeta({ stars, passStars, pass: false });
        setErrorMessage('');
        setShowConfetti(false);
        setPhase('skip');

        setTimeout(() => {
            onComplete(false);
        }, 900);
    };

    const renderScoreOverlay = (meta) => {
        if (!meta || !Number.isFinite(meta.stars)) return null;
        const stars = Math.max(1, Math.min(5, Math.round(meta.stars)));
        const passStars = Math.max(1, Math.min(5, Math.round(meta.passStars || passStarsDefault)));
        const pass = stars >= passStars;

        return (
            <div className="fixed inset-0 z-50 flex items-center justify-center pointer-events-none">
                {/* 评分卡片 - 去掉了背景变色层 */}

                {/* 评分卡片 */}
                <div className={`relative px-8 py-6 rounded-3xl shadow-2xl animate-score-pop ${pass
                    ? 'bg-gradient-to-br from-emerald-50 to-green-100 border-4 border-emerald-400'
                    : 'bg-gradient-to-br from-red-50 to-orange-100 border-4 border-red-300'
                    }`}>
                    {/* 图标 - 使用 Font Awesome 避免表情渲染问题 */}
                    <div className="text-center mb-3">
                        <i className={`fa-solid ${pass ? 'fa-face-smile-beam text-emerald-500' : 'fa-face-meh text-orange-400'} text-5xl`}></i>
                    </div>

                    {/* 星星 - 大号显眼 */}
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

                    {/* 提示文字 */}
                    <p className={`text-center text-lg font-black ${pass ? 'text-emerald-600' : 'text-red-500'}`}>
                        {pass ? '太棒了！' : `还差 ${passStars - stars} 颗星`}
                    </p>
                </div>
            </div>
        );
    };

    // 开始句子跟读
    const handleStartSentenceRecording = () => {
        if (sentencePhase === 'success') return;
        const isStopping = sentencePhase === 'recording';
        const sentenceStopLocked = isStopping && minRecordRemainingMs > 0;
        if (sentenceStopLocked) {
            return;
        }
        const now = Date.now();
        if (!isStopping && now - lastSentenceRecordTapRef.current < 420) return;
        lastSentenceRecordTapRef.current = now;

        if (!isStopping) {
            setSentencePhase('recording');
            setSentenceError('');
            setSentenceScoreMeta(null);
            startMinRecordGate(true);
            if (sentenceRecordWatchdogRef.current) {
                clearTimeout(sentenceRecordWatchdogRef.current);
                sentenceRecordWatchdogRef.current = null;
            }
            sentenceRecordWatchdogRef.current = setTimeout(() => {
                clearMinRecordGate();
                setSentencePhase('error');
                setSentenceError('🤔 录音超时，请重试');
                try {
                    window.SpeechRecognitionService.cleanup();
                } catch (e) {
                    // ignore
                }
                setTimeout(() => setSentencePhase('idle'), 1200);
            }, 30000);
        }

        // 使用整句进行语音识别
        window.SpeechRecognitionService.startRecognition(
            sentence, // 使用完整句子
            (success, spokenText, similarity, meta = {}) => {
                clearMinRecordGate();
                if (sentenceRecordWatchdogRef.current) {
                    clearTimeout(sentenceRecordWatchdogRef.current);
                    sentenceRecordWatchdogRef.current = null;
                }
                // 记录评分
                const stars = Number.isFinite(meta?.stars) ? Math.max(1, Math.min(5, Math.round(meta.stars))) : 0;
                const passStars = Number.isFinite(meta?.passStars)
                    ? Math.max(1, Math.min(5, Math.round(meta.passStars)))
                    : passStarsDefault;
                const effectiveFailStars = stars > 0 ? stars : 1;
                setSentenceScoreMeta({
                    stars: success ? Math.max(stars, passStars) : effectiveFailStars,
                    passStars,
                    pass: success ? (stars > 0 ? stars >= passStars : true) : false
                });
                // 2秒后自动消失
                setTimeout(() => setSentenceScoreMeta(null), 2000);
                if (!success) {
                    setSentencePhase('error');
                    setSentenceError('');
                    setTimeout(() => setSentencePhase('idle'), 1200);
                    return;
                }

                const newCount = sentenceReadCount + 1;
                setSentenceReadCount(newCount);

                // Brief pause to show the score before moving on
                setSentencePhase('success');
                setSentenceError('');

                setTimeout(() => {
                    if (newCount >= requiredSentenceReads) {
                        triggerSentenceSuccess();
                    } else {
                        setSentencePhase('idle');
                    }
                }, 800);
            },
            (error, isCooldown = false, seconds = 0, meta = {}) => {
                if (meta?.type === 'recording_started') {
                    setSentencePhase('recording');
                    setSentenceError('');
                    return;
                }
                if (meta?.type === 'min_record_wait') {
                    setSentencePhase('recording');
                    if (Number.isFinite(meta?.remainingMs)) {
                        setMinRecordRemainingMs(Math.max(0, meta.remainingMs));
                    }
                    if (Number.isFinite(meta?.minRecordMs)) {
                        setMinRecordTotalMs(Math.max(0, meta.minRecordMs));
                    }
                    setSentenceError('');
                    return;
                }
                if (meta?.type === 'processing') {
                    setSentencePhase('recording');
                    setSentenceError('');
                    return;
                }
                clearMinRecordGate();
                if (sentenceRecordWatchdogRef.current) {
                    clearTimeout(sentenceRecordWatchdogRef.current);
                    sentenceRecordWatchdogRef.current = null;
                }
                if (meta?.type === 'busy' || meta?.type === 'debounce') {
                    setSentencePhase('idle');
                    setSentenceError('');
                    return;
                }
                setSentencePhase('error');
                setSentenceError(error);
                setTimeout(() => setSentencePhase('idle'), 1800);
            },
            8000 // 句子需要更长的超时时间
        );
    };

    // 开始跟读
    const handleStartRecording = () => {
        if (phase === 'cooldown' || phase === 'success' || phase === 'skip') return;
        const isStopping = phase === 'recording';
        const wordStopLocked = isStopping && minRecordRemainingMs > 0;
        if (wordStopLocked) {
            return;
        }
        const now = Date.now();
        if (!isStopping && now - lastWordRecordTapRef.current < 420) return;
        lastWordRecordTapRef.current = now;

        if (!isStopping) {
            setPhase('recording');
            setErrorMessage('');
            setWordScoreMeta(null);
            startMinRecordGate(false);
            if (wordRecordWatchdogRef.current) {
                clearTimeout(wordRecordWatchdogRef.current);
                wordRecordWatchdogRef.current = null;
            }
            wordRecordWatchdogRef.current = setTimeout(() => {
                clearMinRecordGate();
                setPhase('error');
                setErrorMessage('🤔 录音超时，请重试');
                try {
                    window.SpeechRecognitionService.cleanup();
                } catch (e) {
                    // ignore
                }
                setTimeout(() => setPhase('idle'), 1200);
            }, 26000);
        }

        window.SpeechRecognitionService.startRecognition(
            word,
            (success, spokenText, similarity, meta = {}) => {
                clearMinRecordGate();
                if (wordRecordWatchdogRef.current) {
                    clearTimeout(wordRecordWatchdogRef.current);
                    wordRecordWatchdogRef.current = null;
                }
                // 记录评分
                const stars = Number.isFinite(meta?.stars) ? Math.max(1, Math.min(5, Math.round(meta.stars))) : 0;
                const passStars = Number.isFinite(meta?.passStars)
                    ? Math.max(1, Math.min(5, Math.round(meta.passStars)))
                    : passStarsDefault;
                const effectiveFailStars = stars > 0 ? stars : 1;
                const pass = success ? (stars > 0 ? stars >= passStars : true) : false;
                setWordScoreMeta({
                    stars: success ? Math.max(stars, passStars) : effectiveFailStars,
                    passStars,
                    pass
                });
                // 2秒后自动消失
                setTimeout(() => setWordScoreMeta(null), 2000);
                if (!success) {
                    const lowStreak = updateWordLowStarStreak(true);
                    if (lowStreak >= LOW_STAR_SKIP_THRESHOLD) {
                        pushWordToErrorBookAndSkip(effectiveFailStars, passStars);
                        return;
                    }
                    setPhase('error');
                    setErrorMessage('');
                    setTimeout(() => setPhase('idle'), 1200);
                    return;
                }

                const newCount = readCount + 1;
                setReadCount(newCount);
                updateWordLowStarStreak(false);

                // Brief pause to show the score before moving on
                setPhase('success');
                setErrorMessage('');

                setTimeout(() => {
                    if (newCount >= requiredReads) {
                        triggerSuccess();
                    } else {
                        setPhase('idle');
                    }
                }, 800);
            },
            (error, isCooldown = false, seconds = 0, meta = {}) => {
                if (meta?.type === 'recording_started') {
                    setPhase('recording');
                    setErrorMessage('');
                    return;
                }
                if (meta?.type === 'min_record_wait') {
                    setPhase('recording');
                    if (Number.isFinite(meta?.remainingMs)) {
                        setMinRecordRemainingMs(Math.max(0, meta.remainingMs));
                    }
                    if (Number.isFinite(meta?.minRecordMs)) {
                        setMinRecordTotalMs(Math.max(0, meta.minRecordMs));
                    }
                    setErrorMessage('');
                    return;
                }
                if (meta?.type === 'processing') {
                    setPhase('recording');
                    setErrorMessage('');
                    return;
                }
                clearMinRecordGate();
                if (wordRecordWatchdogRef.current) {
                    clearTimeout(wordRecordWatchdogRef.current);
                    wordRecordWatchdogRef.current = null;
                }
                if (meta?.type === 'busy' || meta?.type === 'debounce') {
                    setPhase('idle');
                    setErrorMessage('');
                    return;
                }
                if (isCooldown && seconds > 0) {
                    startCooldownDisplay(seconds);
                } else {
                    setPhase('error');
                    setErrorMessage(error);
                    setTimeout(() => setPhase('idle'), 1800);
                }
            },
            6000
        );
    };

    const isSentencePhase = phase === 'sentence';
    const isAnyRecording = phase === 'recording' || sentencePhase === 'recording';
    const stopLockedByCountdown = isAnyRecording && minRecordRemainingMs > 120;
    const stopHintSeconds = Math.max(0, minRecordRemainingMs / 1000);
    const canStopNow = isAnyRecording && !stopLockedByCountdown;
    const minRecordProgress = minRecordTotalMs > 0
        ? Math.max(0, Math.min(1, 1 - (minRecordRemainingMs / minRecordTotalMs)))
        : 1;
    const cooldownProgress = cooldownTotalSeconds > 0
        ? Math.max(0, Math.min(1, cooldownSeconds / cooldownTotalSeconds))
        : 0;

    // 渲染进度圆点 - 有机圆角矩形
    const renderReadProgress = () => (
        <div className="flex justify-center space-x-2">
            {Array.from({ length: requiredReads }, (_, i) => (
                <div
                    key={i}
                    className={`w-8 h-3 rounded-full transition-all duration-500 ${i < readCount
                        ? 'bg-[var(--accent-secondary)] shadow-sm'
                        : 'bg-white border-2 border-[var(--border-soft)]'
                        }`}
                />
            ))}
        </div>
    );

    const activeScoreMeta = isSentencePhase ? sentenceScoreMeta : wordScoreMeta;
    // 使用明确的 height 属性，确保内部 absolute 子元素能正确获取 100% 高度
    const cardPanelStyle = isSentencePhase
        ? { height: 'clamp(200px, 28vh, 320px)' }
        : { height: 'clamp(240px, 32vh, 400px)' };
    const wordLength = (word || '').trim().length;
    const wordTitleClass = wordLength >= 14
        ? 'text-2xl md:text-3xl'
        : wordLength >= 10
            ? 'text-3xl md:text-4xl'
            : 'text-4xl md:text-5xl';

    return (
        <div className="relative flex flex-col items-center w-full max-w-3xl mx-auto px-1 pb-1 gap-1 overflow-visible">
            {/* 撒花效果 */}
            {showConfetti && <Confetti />}

            {/* 跟读进度 */}
            <div className="w-full h-6 flex items-center justify-center">
                {!isSentencePhase ? (
                    renderReadProgress()
                ) : (
                    <div className="flex justify-center space-x-2">
                        {Array.from({ length: requiredSentenceReads }, (_, i) => (
                            <div
                                key={i}
                                className={`w-8 h-3 rounded-full transition-all duration-500 ${i < sentenceReadCount
                                    ? 'bg-[#FF9F43] shadow-sm'
                                    : 'bg-white border-2 border-[var(--border-soft)]'
                                    }`}
                            />
                        ))}
                    </div>
                )}
            </div>

            {/* 主卡片区 - 去掉 flex-1 让内容自适应高度 */}
            <div
                className={`w-full relative shrink-0 ${isSentencePhase ? 'animate-fade-in' : ''}`}
                style={cardPanelStyle}
            >
                {!isSentencePhase ? (
                    <div
                        className="w-full h-full cursor-pointer card-flip group"
                        onClick={handleFlip}
                    >
                        <div className="relative w-full h-full card-flip-inner"
                            style={{ transform: isFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)' }}>

                            {/* 正面：英文 - Bento 风格 */}
                            <div className="absolute inset-0 w-full h-full card-front bento-card flex flex-col items-center justify-center pt-6 pb-5 bg-white">
                                <div className="absolute top-3 left-3 w-9 h-9 bg-[#FFFAF0] rounded-2xl flex items-center justify-center opacity-40">
                                    <i className="fa-solid fa-circle-info text-[var(--accent-primary)]"></i>
                                </div>

                                {image && (
                                    <div className="w-16 h-16 mb-3 rounded-2xl overflow-hidden border-4 border-[var(--bg-canvas)] shadow-md animate-float">
                                        <img src={image} alt={word} className="w-full h-full object-cover" />
                                    </div>
                                )}

                                <h1 className={`${wordTitleClass} font-black text-[var(--text-main)] mb-1 tracking-tight leading-tight break-words text-center px-4`}>
                                    {word}
                                </h1>

                                {phonetic && (
                                    <div className="px-3 py-1 rounded-full bg-[var(--bg-canvas)] text-[var(--text-muted)] font-bold text-xs">
                                        {phonetic}
                                    </div>
                                )}

                            </div>

                            {/* 背面：中文翻译 */}
                            <div className="absolute inset-0 w-full h-full card-back rounded-[var(--radius-organic)] flex flex-col items-center justify-center p-8 overflow-hidden"
                                style={{
                                    background: 'linear-gradient(135deg, var(--accent-tertiary) 0%, #6C5CE7 100%)',
                                }}>
                                <div className="absolute -top-10 -left-10 w-40 h-40 bg-white/10 rounded-full blur-2xl"></div>
                                <div className="absolute -bottom-10 -right-10 w-40 h-40 bg-white/10 rounded-full blur-2xl"></div>

                                <h2 className="text-5xl font-black text-white mb-4 drop-shadow-md">
                                    {translation}
                                </h2>
                                <div className="px-4 py-1 rounded-full bg-white/20 text-white font-bold text-base backdrop-blur-sm">
                                    {word}
                                </div>

                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="bento-card border-[#FF9F43]/30 bg-gradient-to-br from-white to-[#FFFAF0] h-full flex flex-col justify-center pt-3">
                        <p className="text-xs font-black text-[#FF9F43] uppercase tracking-widest mb-2 text-center">
                            跟读句子 📖 ({sentenceReadCount}/{requiredSentenceReads})
                        </p>

                        {/* 英文句子 */}
                        <div className="text-center mb-2 max-h-24 overflow-y-auto px-1">
                            <p className="text-xl font-black text-[var(--text-main)] leading-relaxed">
                                {sentence}
                            </p>
                        </div>

                        {/* 中文翻译 */}
                        <div className="text-center max-h-12 overflow-y-auto px-1">
                            <p className="text-base text-[var(--text-muted)]">
                                {sentence_translation}
                            </p>
                        </div>
                    </div>
                )}
            </div>

            {/* 评分反馈层 - Duolingo 风格居中显示 */}
            {activeScoreMeta && renderScoreOverlay(activeScoreMeta)}

            {/* 状态反馈（固定高度） */}
            <div className="h-14 w-full flex flex-col items-center justify-center gap-1">

                {!isSentencePhase && phase === 'cooldown' && (
                    <div className="flex items-center gap-3 px-4 py-2 rounded-2xl bg-[#FFF5E6] border-2 border-[#FFB86A] text-[#D7851E] animate-bounce-in">
                        <div className="relative w-8 h-8 flex items-center justify-center">
                            <svg className="absolute inset-0 w-full h-full transform -rotate-90" viewBox="0 0 64 64">
                                <circle cx="32" cy="32" r="28" fill="none" stroke="currentColor" strokeWidth="4" opacity="0.2" />
                                <circle
                                    cx="32"
                                    cy="32"
                                    r="28"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="4"
                                    strokeDasharray={`${cooldownProgress * 176} 176`}
                                    strokeLinecap="round"
                                    className="transition-all duration-1000"
                                />
                            </svg>
                        </div>
                        <span className="font-bold text-xs">稍等 {cooldownSeconds}s 再试</span>
                    </div>
                )}

                {!isSentencePhase && wordScoreMeta && phase !== 'cooldown' && wordLowStarStreak > 0 && (
                    <p className="text-[10px] font-black text-[#C94A4A]">{`未达标连续 ${wordLowStarStreak}/5`}</p>
                )}

                {!isSentencePhase && phase === 'skip' && (
                    <p className="text-xs font-black text-[#C94A4A] text-center">
                        连续 5 次未达标，已跳过并加入错题本
                    </p>
                )}

                {!isSentencePhase && phase === 'error' && !wordScoreMeta && (
                    <p className="text-xs font-black text-[#C94A4A] text-center">
                        {errorMessage || '再试一次'}
                    </p>
                )}

                {isSentencePhase && sentencePhase === 'error' && !sentenceScoreMeta && (
                    <p className="text-xs font-black text-[#C94A4A] text-center">
                        {sentenceError || '再试一次'}
                    </p>
                )}

                {!isSentencePhase && phase === 'idle' && !wordScoreMeta && !errorMessage && (
                    <p className="text-[11px] font-black text-[var(--text-soft)] text-center">{`还需跟读 ${requiredReads - readCount} 次`}</p>
                )}

                {isSentencePhase && sentencePhase === 'idle' && !sentenceScoreMeta && !sentenceError && (
                    <p className="text-[11px] font-black text-[var(--text-soft)] text-center">{`还需跟读 ${requiredSentenceReads - sentenceReadCount} 次`}</p>
                )}
            </div>

            {/* 操作面板（固定高度） */}
            <div className="h-[54px] flex gap-2 items-center justify-center w-full">
                <button
                    onClick={(e) => {
                        if (!isSentencePhase) e.stopPropagation();
                        isSentencePhase ? handlePlaySentence() : handlePlayAudio();
                    }}
                    disabled={isSentencePhase ? (isPlaying || sentencePhase === 'recording') : (phase === 'recording')}
                    className="btn-tertiary w-11 h-11 rounded-xl group"
                >
                    <i className={`fa-solid ${isPlaying ? 'fa-spinner fa-spin' : 'fa-volume-high'} text-xl group-active:scale-90 transition-transform`}></i>
                </button>

                <button
                    onClick={(e) => {
                        if (!isSentencePhase) e.stopPropagation();
                        isSentencePhase ? handleStartSentenceRecording() : handleStartRecording();
                    }}
                    disabled={isSentencePhase
                        ? (sentencePhase === 'success')
                        : (phase === 'success' || phase === 'cooldown' || phase === 'skip')}
                    className={`btn-record flex-1 h-11 text-sm ${canStopNow ? 'animate-pulse' : ''} ${isAnyRecording && stopLockedByCountdown ? 'opacity-55 cursor-not-allowed' : ''}`}
                >
                    {(phase === 'recording' || sentencePhase === 'recording') ? (
                        <span className="relative w-5 h-5 shrink-0 inline-flex items-center justify-center">
                            <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 24 24" aria-hidden="true">
                                <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2.5" opacity="0.28" />
                                <circle
                                    cx="12"
                                    cy="12"
                                    r="9"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="2.5"
                                    strokeLinecap="round"
                                    strokeDasharray={`${minRecordProgress * 56.55} 56.55`}
                                />
                            </svg>
                            <span className="w-1.5 h-1.5 rounded-sm bg-white/95"></span>
                        </span>
                    ) : (
                        <i className="fa-solid fa-microphone text-lg"></i>
                    )}
                    <span>{isAnyRecording
                        ? (stopLockedByCountdown ? `继续录音 ${stopHintSeconds.toFixed(1)}s` : '停止录音并识别')
                        : (isSentencePhase ? '开始录句子' : '开始录单词')}
                    </span>
                </button>
            </div>
        </div>
    );
}

window.WordCardWithRecording = WordCardWithRecording;
