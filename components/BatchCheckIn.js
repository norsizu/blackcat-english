const SESSION_KEY = 'grace_checkin_session_v2';

function BatchCheckIn({ vocabulary, vocabularyId, words, onComplete, onExit }) {
    const settings = (window.ProgressService && typeof window.ProgressService.getSettings === 'function')
        ? window.ProgressService.getSettings()
        : { debugMode: false };
    const shouldPersistLearningProgress = !settings.debugMode;

    // 尝试恢复会话
    const savedSession = React.useMemo(() => {
        try {
            const saved = sessionStorage.getItem(SESSION_KEY);
            if (saved) {
                const data = JSON.parse(saved);
                // 只恢复相同词汇库且词数一致的会话（防止 debugMode 切换后恢复旧会话）
                if (data.vocabularyId === vocabularyId && data.words && data.words.length === words.length) {
                    console.log("[RESTORE] Found saved session:", data);
                    return data;
                } else if (data.vocabularyId === vocabularyId) {
                    console.log("[RESTORE] Session word count mismatch, clearing old session");
                    sessionStorage.removeItem(SESSION_KEY);
                }
            }
        } catch (e) {
            console.error("Failed to load session:", e);
        }
        return null;
    }, [vocabularyId, words.length]);

    const [phase, setPhase] = React.useState(() => savedSession ? savedSession.phase : 'readAlong');
    const [currentIndex, setCurrentIndex] = React.useState(() => savedSession ? savedSession.currentIndex : 0);
    const [shuffledWords, setShuffledWords] = React.useState(() => savedSession ? savedSession.shuffledWords : []);
    const [results, setResults] = React.useState(() => savedSession ? savedSession.results : { correct: 0, wrong: 0 });
    const [startTime] = React.useState(() => savedSession ? savedSession.startTime : Date.now());
    const [matchingProgress, setMatchingProgress] = React.useState(() => savedSession ? (savedSession.matchingProgress || { current: 0, total: 0 }) : { current: 0, total: 0 });

    // 使用传入的所有单词，或者恢复会话中的单词
    const [phase1Words, setPhase1Words] = React.useState(() => savedSession ? savedSession.words : [...words]);
    const [newReward, setNewReward] = React.useState(null); // 新解锁的奖励
    const [newBadges, setNewBadges] = React.useState([]); // 本次新解锁徽章
    const [celebrationGif, setCelebrationGif] = React.useState(null); // 庆祝动图
    const [showExitConfirm, setShowExitConfirm] = React.useState(false);
    const lastExitTapRef = React.useRef(0);

    // 跟踪 currentIndex 变化
    React.useEffect(() => {
        console.log("[DEBUG] currentIndex CHANGED to:", currentIndex, "| phase:", phase);
    }, [currentIndex, phase]);

    // 保存进度
    const saveSession = React.useCallback(() => {
        const session = {
            vocabularyId, phase, currentIndex, shuffledWords, results, startTime, words: phase1Words, matchingProgress
        };
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    }, [vocabularyId, phase, currentIndex, shuffledWords, results, startTime, phase1Words, matchingProgress]);

    React.useEffect(() => {
        if (phase !== 'complete') saveSession();
    }, [phase, currentIndex, results, matchingProgress, saveSession]);

    React.useEffect(() => {
        if (!savedSession) setPhase1Words([...words]);
    }, [words, savedSession]);

    // 🎵 后台预加载当前词汇的音频文件，提升播放响应速度
    React.useEffect(() => {
        if (window.AudioService && typeof window.AudioService.preloadWordAudios === 'function') {
            window.AudioService.preloadWordAudios(phase1Words);
            console.log(`[BatchCheckIn] 已启动后台预加载 ${phase1Words.length} 个词的音频`);
        }
    }, [phase1Words]);

    const currentWord = phase === 'readAlong' ? phase1Words[currentIndex] : shuffledWords[currentIndex];

    const handleReadComplete = (passed = true) => {
        if (!passed) {
            setResults(r => ({ ...r, wrong: r.wrong + 1 }));
        }
        setCurrentIndex(prev => {
            if (prev < phase1Words.length - 1) {
                return prev + 1;
            }

            const shuffled = [...phase1Words].sort(() => Math.random() - 0.5);
            setShuffledWords(shuffled);
            setMatchingProgress({ current: 0, total: 0 });
            setPhase('listening');
            return 0;
        });
    };

    const handleReadProgress = () => {
        setResults(r => ({ ...r, correct: r.correct + 1 }));
    };

    const handleListeningResult = (correct, wordId) => {
        const word = phase1Words.find(w => w.id === wordId) || shuffledWords.find(w => w.id === wordId);
        // Use sourceVocabId if available (for mixed sessions), otherwise fallback to session vocabularyId
        const activeVocabId = word && word.sourceVocabId ? word.sourceVocabId : vocabularyId;

        console.log("Listening Result:", { correct, wordId, activeVocabId, currentIndex });

        if (correct) {
            setResults(r => ({ ...r, correct: r.correct + 1 }));
        } else {
            setResults(r => ({ ...r, wrong: r.wrong + 1 }));
            if (shouldPersistLearningProgress) {
                window.ProgressService.recordError(activeVocabId, wordId, currentWord.word, 'listening');
            }
        }

        setCurrentIndex(prev => {
            if (prev < shuffledWords.length - 1) {
                return prev + 1;
            } else {
                console.log("Listening Phase Complete -> Transitioning to Spelling");
                const reshuffled = [...phase1Words].sort(() => Math.random() - 0.5);
                setShuffledWords(reshuffled);
                setPhase('spelling');
                return 0;
            }
        });
    };

    const handleSpellingResult = (correct, wordId) => {
        const total = shuffledWords.length;
        const nextIndex = currentIndex + 1;

        const word = phase1Words.find(w => w.id === wordId) || shuffledWords.find(w => w.id === wordId);
        const activeVocabId = word && word.sourceVocabId ? word.sourceVocabId : vocabularyId;

        console.log("Spelling Result:", { correct, wordId, activeVocabId, currentIndex });

        if (correct) {
            setResults(r => ({ ...r, correct: r.correct + 1 }));
            if (shouldPersistLearningProgress) {
                window.ProgressService.recordCorrect(activeVocabId, wordId);
            }
        } else {
            setResults(r => ({ ...r, wrong: r.wrong + 1 }));
            if (shouldPersistLearningProgress) {
                window.ProgressService.recordError(activeVocabId, wordId, currentWord.word, 'spelling');
            }
        }

        // 直接设置下一个索引或进入句子阶段
        if (nextIndex < total) {
            console.log("Advancing to word:", nextIndex);
            setCurrentIndex(nextIndex);
        } else {
            console.log("Spelling Phase Complete -> Transitioning to Sentence");
            const reshuffled = [...phase1Words].sort(() => Math.random() - 0.5);
            setShuffledWords(reshuffled);
            setPhase('sentence');
            setCurrentIndex(0);
        }
    };

    const handleSentenceResult = (correct, wordId) => {
        const total = shuffledWords.length;
        const nextIndex = currentIndex + 1;

        console.log("Sentence Result:", { correct, wordId, currentIndex, nextIndex, total });

        if (correct) {
            setResults(r => ({ ...r, correct: r.correct + 1 }));
        } else {
            setResults(r => ({ ...r, wrong: r.wrong + 1 }));
        }

        if (nextIndex < total) {
            setCurrentIndex(nextIndex);
        } else {
            console.log("Sentence Phase Complete -> Transitioning to Matching");
            setMatchingProgress({ current: 0, total: phase1Words.length });
            setPhase('matching');
        }
    };

    const handleMatchingAnswer = (correct, current, total) => {
        setResults(r => ({
            ...r,
            correct: r.correct + (correct ? 1 : 0),
            wrong: r.wrong + (correct ? 0 : 1)
        }));
        setMatchingProgress({ current, total });
    };

    // Matching game complete handler
    const handleMatchingComplete = () => {
        console.log("Matching Phase Complete -> Finishing");
        finishCheckIn();
    };

    const finishCheckIn = () => {
        sessionStorage.removeItem(SESSION_KEY);
        const rawDurationMinutes = (Date.now() - startTime) / 1000 / 60;
        const duration = Math.max(0, Math.round(rawDurationMinutes * 100) / 100);
        const summary = window.ProgressService.recordCheckInSession({
            durationMinutes: duration,
            wordCount: phase1Words.length,
            isPerfect: results.wrong === 0
        });

        if (summary && summary.reward) {
            setNewReward(summary.reward);
        }
        if (summary && Array.isArray(summary.unlockedBadges) && summary.unlockedBadges.length > 0) {
            const labels = summary.unlockedBadges.map((id) => {
                const def = window.BADGE_DEFINITIONS && window.BADGE_DEFINITIONS[id];
                return def ? def.name : id;
            });
            setNewBadges(labels);
        } else {
            setNewBadges([]);
        }

        // 播放打卡完成音频（带徽章优先级）
        if (window.AudioService && window.AudioService.playCompletion) {
            const hasBadges = summary && Array.isArray(summary.unlockedBadges) && summary.unlockedBadges.length > 0;
            window.AudioService.playCompletion('checkin', { badgeUnlocked: hasBadges });
        }

        // 随机选择庆祝动图 (01.webp - 23.webp)
        const gifId = Math.floor(Math.random() * 23) + 1;
        const gifName = gifId < 10 ? `0${gifId}.jpg` : `${gifId}.jpg`;
        setCelebrationGif(`pic/new_assets/${gifName}`);

        setPhase('complete');
    };

    const handleExit = () => {
        setShowExitConfirm(false);
        saveSession();
        onExit();
    };

    const triggerExit = (event) => {
        if (event) {
            if (typeof event.preventDefault === 'function') event.preventDefault();
            if (typeof event.stopPropagation === 'function') event.stopPropagation();
        }
        const now = Date.now();
        if (now - lastExitTapRef.current < 450) return;
        lastExitTapRef.current = now;
        setShowExitConfirm(true);
    };

    const renderExitConfirmOverlay = () => {
        if (!showExitConfirm) return null;
        return (
            <div className="fixed inset-0 z-[1800] bg-black/35 backdrop-blur-sm flex items-center justify-center p-4">
                <div className="w-full max-w-sm rounded-3xl border-2 border-[var(--border-soft)] bg-white p-5 shadow-2xl">
                    <h3 className="text-lg font-black text-[var(--text-main)]">退出打卡？</h3>
                    <p className="mt-2 text-sm font-bold text-[var(--text-muted)]">
                        退出后会保留进度，下次可继续。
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
                            onClick={handleExit}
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

    // 渲染阶段进度 - 有机泡泡风格
    const renderPhaseProgress = () => {
        const phases = [
            { key: 'readAlong', label: '跟读', icon: 'fa-microphone', color: 'bg-[#FF9F43]' },
            { key: 'listening', label: '听力', icon: 'fa-headphones', color: 'bg-[#A29BFE]' },
            { key: 'spelling', label: '拼写', icon: 'fa-pen', color: 'bg-[#48CAE4]' },
            { key: 'sentence', label: '句子', icon: 'fa-align-left', color: 'bg-[#1DD1A1]' },
            { key: 'matching', label: '连线', icon: 'fa-link', color: 'bg-[#E17055]' }
        ];
        const currentIdx = phases.findIndex(p => p.key === phase);

        return (
            <div className="phase-strip">
                {phases.map((p, i) => (
                    <React.Fragment key={p.key}>
                        <div className={`phase-chip ${i === currentIdx
                            ? `phase-chip-active ${p.color}`
                            : i < currentIdx
                                ? 'phase-chip-done'
                                : 'phase-chip-idle'
                            }`}>
                            <i className={`fa-solid ${i < currentIdx ? 'fa-check' : p.icon}`}></i>
                            <span className="text-xs">{p.label}</span>
                        </div>
                        {i < phases.length - 1 && (
                            <div className={`phase-connector ${i < currentIdx ? 'phase-connector-done' : ''}`}></div>
                        )}
                    </React.Fragment>
                ))}
            </div>
        );
    };

    // 渲染词进度条
    const renderWordProgress = () => {
        const total = phase === 'readAlong'
            ? phase1Words.length
            : phase === 'matching'
                ? Math.max(1, matchingProgress.total || phase1Words.length)
                : shuffledWords.length;

        const current = phase === 'matching'
            ? Math.max(0, matchingProgress.current || 0)
            : (currentIndex + 1);

        const percent = total > 0 ? (current / total) * 100 : 0;
        return (
            <div className="progress-panel">
                <div className="progress-head">
                    <span className="progress-label">
                        PROGRESS: {current} / {total}
                    </span>
                    <div className="status-pills">
                        <span className="status-pill status-pill-ok">{results.correct} 对</span>
                        <span className="status-pill status-pill-bad">{results.wrong} 错</span>
                    </div>
                </div>
                <div className="progress-track">
                    <div
                        className="progress-fill"
                        style={{ width: `${percent}%` }}
                    />
                </div>
            </div>
        );
    };

    if (phase === 'complete') {
        const stats = window.ProgressService.getStats();
        return (
            <div className="practice-shell">
                <div className="w-full practice-content flex flex-col">
                    <div className="flex-1 min-h-0 flex items-center">
                        <div className="w-full bento-card shadow-float px-4 py-5 md:px-6 md:py-6">
                            <div className="grid grid-cols-1 lg:grid-cols-[1.1fr_0.9fr] gap-4 md:gap-5 items-stretch">
                                <div className="flex flex-col">
                                    <div className="flex items-center gap-3 mb-2">
                                        <div className="w-20 h-20 rounded-[26px] bg-[#1DD1A1] flex items-center justify-center shadow-md overflow-hidden">
                                            {celebrationGif ? (
                                                <img src={celebrationGif} alt="Party" className="w-full h-full object-cover" />
                                            ) : (
                                                <i className="fa-solid fa-party-horn text-4xl text-white"></i>
                                            )}
                                        </div>
                                        <div>
                                            <h1 className="text-3xl md:text-4xl font-black text-[var(--text-main)] tracking-tight">打卡大成功!</h1>
                                            <p className="text-base md:text-lg font-bold text-[var(--text-muted)]">
                                                今天掌握了 <span className="text-[var(--accent-secondary)]">{words.length}</span> 个单词
                                            </p>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-3 gap-2.5 my-4">
                                        <div className="bg-[#D1F2EB]/50 rounded-2xl p-3 border border-[#1DD1A1]/10 text-center">
                                            <p className="text-2xl font-black text-[#10AC84] leading-none">{results.correct}</p>
                                            <p className="text-[10px] font-black text-[#10AC84]/60 uppercase mt-1">正确</p>
                                        </div>
                                        <div className="bg-[#FFF5F5] rounded-2xl p-3 border border-[#FF7675]/10 text-center">
                                            <p className="text-2xl font-black text-[#FF7675] leading-none">{results.wrong}</p>
                                            <p className="text-[10px] font-black text-[#FF7675]/60 uppercase mt-1">跳过</p>
                                        </div>
                                        <div className="bg-[#FFF9DB] rounded-2xl p-3 border border-[#FAB005]/10 text-center">
                                            <p className="text-2xl font-black text-[#F59E0B] leading-none">{stats.streakDays}</p>
                                            <p className="text-[10px] font-black text-[#F59E0B]/60 uppercase mt-1">连续</p>
                                        </div>
                                    </div>

                                    {newBadges.length > 0 && (
                                        <div className="mb-4">
                                            <div className="px-4 py-3 rounded-2xl bg-[#F3E8FF] border border-[#D8B4FE]/40">
                                                <p className="text-[10px] font-black text-[#7C3AED] uppercase tracking-widest mb-1">NEW BADGES</p>
                                                <p className="text-sm font-black text-[#7C3AED]">🏅 {newBadges.join(' · ')}</p>
                                            </div>
                                        </div>
                                    )}

                                    <button onClick={onComplete} className="btn-playful w-full h-[72px] text-[28px] mt-auto">
                                        太棒了，完成！
                                    </button>
                                </div>

                                <div className="rounded-[28px] border-2 border-[#E8EDFF] bg-gradient-to-br from-[#FBFCFF] to-[#F4F7FF] p-4 flex flex-col items-center justify-center min-h-[240px]">
                                    {newReward ? (
                                        <div className="relative inline-block animate-bounce-in">
                                            <div className="absolute -inset-1 bg-gradient-to-r from-pink-500 to-violet-500 rounded-2xl blur opacity-35"></div>
                                            <div className="relative bg-white p-2 rounded-2xl border-4 border-[#A29BFE]/25">
                                                <p className="text-[#A855F7] font-black text-xs uppercase tracking-widest mb-2 text-center">✨ New Reward</p>
                                                <img
                                                    src={window.getRewardUrl ? window.getRewardUrl(newReward.series, newReward.id) : `gallery/${newReward.series}/${newReward.id}.jpg`}
                                                    alt="Reward"
                                                    className="w-36 h-36 object-cover rounded-xl shadow-sm mx-auto"
                                                />
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="text-center">
                                            <div className="w-20 h-20 rounded-2xl bg-[#EEF3FF] border border-[#D7E0FF] flex items-center justify-center mx-auto mb-3">
                                                <i className="fa-solid fa-star text-4xl text-[#6C7AFF]"></i>
                                            </div>
                                            <p className="text-sm font-black text-[var(--text-main)]">继续挑战下一轮</p>
                                            <p className="text-xs font-bold text-[var(--text-muted)] mt-1">奖励会在达成目标时自动解锁</p>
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

    return (
        <div className="practice-shell">
            <div className="w-full practice-content flex flex-col">
                <div className="flex items-center justify-start mb-1">
                    <button
                        onClick={triggerExit}
                        className="btn-ghost w-12 h-12"
                        aria-label="退出打卡"
                        type="button"
                    >
                        <i className="fa-solid fa-arrow-left text-2xl text-[var(--text-muted)]"></i>
                    </button>
                </div>
                {renderPhaseProgress()}
                {renderWordProgress()}

                <div className="shrink-0">
                    {phase === 'readAlong' && currentWord && (
                        <WordCardWithRecording
                            wordData={currentWord}
                            vocabularyId={vocabularyId}
                            onComplete={handleReadComplete}
                            onReadProgress={handleReadProgress}
                        />
                    )}

                    {phase === 'listening' && currentWord && (
                        <ListeningQuizBatch
                            key={`listening-${currentIndex}-${currentWord.id}`}
                            word={currentWord}
                            allWords={shuffledWords}
                            onResult={(correct) => handleListeningResult(correct, currentWord.id)}
                        />
                    )}

                    {phase === 'spelling' && currentWord && (
                        <SpellingGameBatch
                            key={`spelling-${currentIndex}-${currentWord.id}`}
                            word={currentWord}
                            onResult={(correct) => handleSpellingResult(correct, currentWord.id)}
                        />
                    )}

                    {phase === 'sentence' && currentWord && currentWord.sentence && (
                        <SentenceBuilderBatch
                            key={`sentence-${currentIndex}-${currentWord.id}`}
                            word={currentWord}
                            onResult={(correct) => handleSentenceResult(correct, currentWord.id)}
                        />
                    )}

                    {phase === 'matching' && (
                        <div className="w-full h-full min-h-0">
                            <MatchingGame
                                words={phase1Words}
                                onComplete={handleMatchingComplete}
                                onExit={triggerExit}
                                onAnswer={handleMatchingAnswer}
                                embedded={true}
                            />
                        </div>
                    )}
                </div>
            </div>
            {renderExitConfirmOverlay()}
        </div>
    );
}

// 听力测试 (Sophisticated Playground 风格)
function ListeningQuizBatch({ word, allWords, onResult }) {
    const [options, setOptions] = React.useState([]);
    const [selected, setSelected] = React.useState(null);
    const [attempts, setAttempts] = React.useState(0);
    const [showAnswer, setShowAnswer] = React.useState(false);
    const [lastWrong, setLastWrong] = React.useState(false);
    const [isPlaying, setIsPlaying] = React.useState(false);
    const [canContinue, setCanContinue] = React.useState(false);

    const maxAttempts = 3;

    React.useEffect(() => {
        const wrongOptions = allWords.filter(w => w.id !== word.id).map(w => w.translation).sort(() => Math.random() - 0.5).slice(0, 3);
        const allOptions = [...wrongOptions, word.translation].sort(() => Math.random() - 0.5);
        setOptions(allOptions);
        setSelected(null);
        setAttempts(0);
        setShowAnswer(false);
        setLastWrong(false);
        setCanContinue(false);
        playAudio();
    }, [word]);

    const playAudio = async () => {
        if (isPlaying) return;
        setIsPlaying(true);
        try { await window.AudioService.play(word.word_audio); } catch (e) { }
        setIsPlaying(false);
    };

    const handleSelect = (opt) => {
        if (!canContinue) {
            setSelected(opt);
            if (window.AudioService) window.AudioService.play('click');
        }
    };

    const handleConfirm = () => {
        if (!selected) return;
        if (selected === word.translation) {
            setCanContinue(true);
            // 撒花
            // 统一撒花效果 (爆炸式)
            const colors = ['#FF9F43', '#1DD1A1', '#A29BFE', '#48CAE4', '#FF9FF3'];
            for (let i = 0; i < 40; i++) {
                const confetti = document.createElement('div');
                confetti.className = 'confetti';
                confetti.style.setProperty('--tx', (Math.random() - 0.5) * 600 + 'px');
                confetti.style.setProperty('--ty', (Math.random() - 0.5) * 600 + 'px');
                confetti.style.left = '50%';
                confetti.style.top = '50%';
                confetti.style.backgroundColor = colors[Math.floor(Math.random() * colors.length)];
                confetti.style.width = Math.random() * 10 + 5 + 'px';
                confetti.style.height = confetti.style.width;
                confetti.style.borderRadius = '50%';
                confetti.style.animationDuration = (Math.random() * 2 + 2) + 's';
                document.body.appendChild(confetti);
                setTimeout(() => confetti.remove(), 4000);
            }
            if (window.AudioService) window.AudioService.play('success');
        } else {
            const nextAttempts = attempts + 1;
            setAttempts(nextAttempts);
            setLastWrong(true);
            if (window.AudioService) window.AudioService.play('error');
            if (nextAttempts >= maxAttempts) { setShowAnswer(true); setCanContinue(true); } else {
                setTimeout(() => { setSelected(null); setLastWrong(false); }, 800);
            }
        }
    };

    return (
        <div className="max-w-3xl mx-auto h-full min-h-0 p-1 animate-fade-in flex flex-col overflow-hidden">
            <div className="bento-card bg-white border-[#E0E7FF]/60 text-center mb-2 py-2.5">
                <p className="text-xs font-black text-[var(--accent-tertiary)] uppercase tracking-widest mb-2">听声音选中文</p>
                <button
                    onClick={playAudio}
                    disabled={isPlaying}
                    className="btn-tertiary w-16 h-16 rounded-[22px] shadow-soft mb-2 mx-auto group active:scale-90 transition-transform"
                >
                    <i className={`fa-solid ${isPlaying ? 'fa-spinner fa-spin' : 'fa-volume-high'} text-2xl`}></i>
                </button>
            </div>

            <AttemptMeter attempts={attempts} maxAttempts={maxAttempts} label="失误进度" />

            <div className="grid grid-cols-2 gap-2.5 mb-2">
                {options.map((opt, i) => {
                    const isCorrectOpt = opt === word.translation;
                    const isSelectedOpt = opt === selected;
                    let btnStyle = 'bg-white border-2 border-[var(--border-soft)] text-[var(--text-main)]';
                    if (canContinue || showAnswer) {
                        if (isCorrectOpt) {
                            btnStyle = 'bg-[#10B981] border-[#0F9C73] text-white shadow-md';
                        } else if (isSelectedOpt) {
                            btnStyle = 'bg-[#EF4444] border-[#D92D2D] text-white shadow-md';
                        } else {
                            btnStyle = 'bg-[#F8FAFF] border-[#E3E8FA] text-[#9AA3C1] opacity-80';
                        }
                    } else if (isSelectedOpt) {
                        btnStyle = lastWrong
                            ? 'bg-[#FFF1F1] border-[#EF4444] text-[#C81E1E] ring-2 ring-[#FCA5A5] animate-shake'
                            : 'bg-[#EEF3FF] border-[#5F7BFF] text-[#4059D8] ring-2 ring-[#AFC0FF] shadow-sm';
                    }
                    return (
                        <button
                            key={i}
                            onClick={() => handleSelect(opt)}
                            disabled={canContinue}
                            className={`relative min-h-[74px] px-3 py-2 rounded-2xl font-extrabold text-base leading-tight transition-all tap-scale ${btnStyle}`}
                        >
                            <span className="pr-6 inline-block">{opt}</span>
                            {(canContinue || showAnswer) && isCorrectOpt && (
                                <i className="fa-solid fa-circle-check absolute right-2.5 top-2.5 text-white text-lg"></i>
                            )}
                            {(canContinue || showAnswer) && isSelectedOpt && !isCorrectOpt && (
                                <i className="fa-solid fa-circle-xmark absolute right-2.5 top-2.5 text-white text-lg"></i>
                            )}
                            {!canContinue && !showAnswer && isSelectedOpt && !lastWrong && (
                                <i className="fa-solid fa-circle-dot absolute right-2.5 top-2.5 text-[#5F7BFF] text-sm"></i>
                            )}
                        </button>
                    );
                })}
            </div>

            {/* 留空 - 按钮颜色和撒花效果已足够说明对错 */}

            <div className="mt-auto pt-1">
                {canContinue ? (
                    <button
                        onClick={() => onResult(selected === word.translation)}
                        className={`w-full py-3.5 text-lg animate-bounce-in rounded-2xl font-black ${selected === word.translation ? 'btn-playful' : 'bg-[#FFF5F5] border-2 border-[#FFB3B3] text-[#FF7675]'}`}
                    >
                        {selected === word.translation ? '真棒！下一题' : '记住了，下一题'} <i className="fa-solid fa-arrow-right ml-2"></i>
                    </button>
                ) : (
                    <button onClick={handleConfirm} disabled={!selected || lastWrong} className="btn-playful w-full py-3.5 text-lg">
                        确定
                    </button>
                )}
            </div>
        </div>
    );
}

// 拼写测试 (Sophisticated Playground 风格) - 错3次才给答案
function SpellingGameBatch({ word, onResult }) {
    const [input, setInput] = React.useState('');
    const [attemptCount, setAttemptCount] = React.useState(0);
    const [showAnswer, setShowAnswer] = React.useState(false);
    const [lastWrong, setLastWrong] = React.useState(false);
    const [isCorrect, setIsCorrect] = React.useState(false);
    const inputRef = React.useRef(null);

    const MAX_ATTEMPTS = 3;
    const KEYBOARD_ROWS = ['qwertyuiop', 'asdfghjkl', "zxcvbnm'"];
    const useVirtualKeyboard = React.useMemo(() => {
        const ua = navigator.userAgent || '';
        const isIOS = /iPad|iPhone|iPod/.test(ua);
        const isTouchMac = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
        return isIOS || isTouchMac;
    }, []);

    React.useEffect(() => {
        setInput('');
        setAttemptCount(0);
        setShowAnswer(false);
        setLastWrong(false);
        setIsCorrect(false);
        if (inputRef.current) {
            inputRef.current.focus();
            inputRef.current.value = '';
        }
    }, [word]);

    const appendChar = (char) => {
        if (showAnswer) return;
        setInput(prev => (prev + char).slice(0, Math.max(word.word.length + 8, 16)));
    };

    const handleBackspace = () => {
        if (showAnswer) return;
        setInput(prev => prev.slice(0, -1));
    };

    const handleClear = () => {
        if (showAnswer) return;
        setInput('');
    };

    const handleConfirm = (e) => {
        if (e) e.preventDefault();
        if (showAnswer) return;

        const correct = input.trim().toLowerCase() === word.word.toLowerCase();

        if (correct) {
            setIsCorrect(true);
            setShowAnswer(true);
            // 撒花庆祝 (爆炸式)
            const colors = ['#FF9F43', '#1DD1A1', '#A29BFE', '#48CAE4', '#FF9FF3'];
            for (let i = 0; i < 40; i++) {
                const confetti = document.createElement('div');
                confetti.className = 'confetti';
                confetti.style.setProperty('--tx', (Math.random() - 0.5) * 600 + 'px');
                confetti.style.setProperty('--ty', (Math.random() - 0.5) * 600 + 'px');
                confetti.style.left = '50%';
                confetti.style.top = '50%';
                confetti.style.backgroundColor = colors[Math.floor(Math.random() * colors.length)];
                confetti.style.width = Math.random() * 10 + 5 + 'px';
                confetti.style.height = confetti.style.width;
                confetti.style.borderRadius = '50%';
                confetti.style.animationDuration = (Math.random() * 2 + 2) + 's';
                document.body.appendChild(confetti);
                setTimeout(() => confetti.remove(), 4000);
            }
            if (window.AudioService) window.AudioService.play('success');
        } else {
            const newCount = attemptCount + 1;
            setAttemptCount(newCount);
            setLastWrong(true);
            setInput('');

            if (newCount >= MAX_ATTEMPTS) {
                // 达到最大尝试次数，显示答案
                setShowAnswer(true);
                setIsCorrect(false);
            } else {
                // 还有机会，抖一抖提示
                setTimeout(() => setLastWrong(false), 600);
            }

            if (window.AudioService) window.AudioService.play('error');
        }
    };

    const inputLength = Math.max(input.length, (word.word || '').length);
    const inputTextSizeClass = inputLength >= 18
        ? 'text-lg md:text-xl'
        : inputLength >= 14
            ? 'text-xl md:text-2xl'
            : inputLength >= 10
                ? 'text-2xl md:text-3xl'
                : 'text-3xl md:text-4xl';

    return (
        <div className="max-w-xl mx-auto h-full min-h-0 p-1 animate-fade-in flex flex-col overflow-hidden">
            <div className="bento-card border-[#48CAE4]/20 text-center mb-3">
                <p className="text-xs font-black text-[#48CAE4] uppercase tracking-widest mb-2">拼出英文单词</p>
                <h2 className="text-4xl font-black text-[var(--text-main)] drop-shadow-sm">{word.translation}</h2>
            </div>

            <AttemptMeter attempts={attemptCount} maxAttempts={MAX_ATTEMPTS} label="失误进度" />

            <form onSubmit={handleConfirm} className="flex-1 min-h-0 flex flex-col gap-3">
                <div className="relative">
                    <input
                        ref={inputRef}
                        type="text"
                        value={input}
                        readOnly={useVirtualKeyboard}
                        onChange={(e) => {
                            if (!useVirtualKeyboard) setInput(e.target.value);
                        }}
                        disabled={showAnswer}
                        placeholder="输入英文单词..."
                        className={`w-full text-center font-black py-4 px-4 rounded-[28px] border-4 transition-all focus:outline-none tracking-wide ${inputTextSizeClass} ${showAnswer
                            ? isCorrect ? 'border-[#1DD1A1] bg-[#D1F2EB] text-[#10AC84]' : 'border-[#FF7675] bg-[#FFF5F5] text-[#FF7675]'
                            : lastWrong ? 'border-[#FF7675] bg-[#FFF5F5] tap-shake' : 'border-[var(--border-soft)] bg-white text-[var(--accent-primary)] focus:border-[var(--accent-primary)] focus:shadow-float'
                            }`}
                        autoComplete="off"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck="false"
                        inputMode={useVirtualKeyboard ? 'none' : 'text'}
                        onPaste={(e) => {
                            if (useVirtualKeyboard) e.preventDefault();
                        }}
                    />

                    {lastWrong && !showAnswer && (
                        <div className="mt-2 text-center text-[#FF7675] font-bold text-sm animate-bounce-in">
                            再试一次！还剩 {MAX_ATTEMPTS - attemptCount} 次机会
                        </div>
                    )}

                    {showAnswer && !isCorrect && (
                        <div className="mt-3 bento-card border-[#1DD1A1] bg-[#D1F2EB]/30 py-3 animate-bounce-in text-center">
                            <p className="text-[10px] font-black text-[#10AC84] uppercase mb-1 tracking-widest opacity-60">正确拼写</p>
                            <p className="text-2xl font-black text-[#10AC84] tracking-wider">{word.word}</p>
                        </div>
                    )}
                </div>

                {!showAnswer && useVirtualKeyboard && (
                    <div className="space-y-1.5 p-2.5 rounded-3xl bg-[#F4F7FF] border-2 border-[#E3E9FF] max-h-[236px] overflow-y-auto custom-scrollbar">
                        {KEYBOARD_ROWS.map((row) => (
                            <div key={row} className="flex justify-center gap-1.5">
                                {row.split('').map((char) => (
                                    <button
                                        key={char}
                                        type="button"
                                        onClick={() => appendChar(char)}
                                        className="w-9 h-10 rounded-xl bg-white border-2 border-[#DCE3FF] font-black text-[15px] text-[var(--text-main)] shadow-sm active:scale-95 transition-transform"
                                    >
                                        {char === "'" ? '’' : char.toUpperCase()}
                                    </button>
                                ))}
                            </div>
                        ))}

                        <div className="grid grid-cols-3 gap-1.5">
                            <button
                                type="button"
                                onClick={() => appendChar(' ')}
                                className="py-2 rounded-xl bg-white border-2 border-[#DCE3FF] font-black text-[var(--text-main)] active:scale-95 transition-transform"
                            >
                                空格
                            </button>
                            <button
                                type="button"
                                onClick={handleBackspace}
                                className="py-2 rounded-xl bg-[#FFF5F5] border-2 border-[#FFD6D6] font-black text-[#FF7675] active:scale-95 transition-transform"
                            >
                                <i className="fa-solid fa-delete-left mr-1"></i>删除
                            </button>
                            <button
                                type="button"
                                onClick={handleClear}
                                className="py-2 rounded-xl bg-[var(--bg-canvas)] border-2 border-[var(--border-soft)] font-black text-[var(--text-muted)] active:scale-95 transition-transform"
                            >
                                清空
                            </button>
                        </div>
                    </div>
                )}

                <div className="mt-auto">
                    {!showAnswer && (
                        <button type="submit" disabled={!input.trim()} className="btn-playful w-full py-4 text-lg">
                            确认答案
                        </button>
                    )}

                    {showAnswer && (
                        <button
                            type="button"
                            onClick={() => {
                                console.log("Spelling Next Clicked - Correct:", isCorrect);
                                onResult(isCorrect);
                            }}
                            className={`w-full py-4 text-lg animate-bounce-in rounded-2xl font-black ${isCorrect ? 'btn-playful' : 'bg-[#FFF5F5] border-2 border-[#FFB3B3] text-[#FF7675]'}`}
                            autoFocus
                        >
                            {isCorrect ? '真棒！下一题' : '记住了，下一题'} <i className="fa-solid fa-arrow-right ml-2"></i>
                        </button>
                    )}
                </div>
            </form>
        </div>
    );
}

// 句子排序测试 (Sophisticated Playground 风格) - 点击排序
function SentenceBuilderBatch({ word, onResult }) {
    const [shuffledParts, setShuffledParts] = React.useState([]);
    const [selectedParts, setSelectedParts] = React.useState([]);
    const [attemptCount, setAttemptCount] = React.useState(0);
    const [showAnswer, setShowAnswer] = React.useState(false);
    const [isCorrect, setIsCorrect] = React.useState(false);
    const [isPlaying, setIsPlaying] = React.useState(false);

    const MAX_ATTEMPTS = 3;
    const AUDIO_HINT_THRESHOLD = 2; // 错2次后显示听句子按钮

    // 将句子分割成单词和标点，保留标点作为单独token
    const tokenizeSentence = (sentence) => {
        const normalized = String(sentence || '')
            .replace(/([.,!?;:])/g, ' $1 ')
            .replace(/\s+/g, ' ')
            .trim();
        if (!normalized) return [];
        return normalized.split(' ').filter(Boolean);
    };

    // 获取原始token（用于比较）
    const getOriginalTokens = () => tokenizeSentence(word.sentence);

    React.useEffect(() => {
        // 分割句子，保留标点
        const tokens = tokenizeSentence(word.sentence);
        // 所有词转小写存储（避免暴露首词）
        const lowercaseTokens = tokens.map(t => /^[a-zA-Z]/.test(t) ? t.toLowerCase() : t);
        const shuffled = [...lowercaseTokens].sort(() => Math.random() - 0.5);
        setShuffledParts(shuffled);
        setSelectedParts([]);
        setAttemptCount(0);
        setShowAnswer(false);
        setIsCorrect(false);
    }, [word]);

    const playAudio = async () => {
        if (isPlaying || !word.sentence_audio) return;
        setIsPlaying(true);
        try { await window.AudioService.play(word.sentence_audio); } catch (e) { }
        setIsPlaying(false);
    };

    // 首字母大写（仅对第一个选中的词）
    const capitalizeFirst = (text, index) => {
        if (index === 0 && /^[a-zA-Z]/.test(text)) {
            return text.charAt(0).toUpperCase() + text.slice(1);
        }
        return text;
    };

    const handleSelectPart = (part, index) => {
        if (showAnswer) return;
        // 将选中的单词移动到已选列表
        const newShuffled = shuffledParts.filter((_, i) => i !== index);
        setShuffledParts(newShuffled);
        setSelectedParts([...selectedParts, part]);
        if (window.AudioService) window.AudioService.play('click');
    };

    const handleRemovePart = (part, index) => {
        if (showAnswer) return;
        // 将已选的单词放回待选列表
        const newSelected = selectedParts.filter((_, i) => i !== index);
        setSelectedParts(newSelected);
        setShuffledParts([...shuffledParts, part]);
    };

    const handleConfirm = () => {
        const originalTokens = getOriginalTokens();
        if (selectedParts.length !== originalTokens.length) return;

        // 比较：使用大小写不敏感比较，因为孩子的重点是词序而非大小写
        const userTokens = selectedParts.map((t, i) => capitalizeFirst(t, i));
        const userSentence = userTokens.join(' ').replace(/ ([.,!?;:])/g, '$1'); // 标点前不加空格
        const originalSentence = word.sentence;
        // 忽略大小写比较（处理 "There's" vs "there's" 等情况）
        const correct = userSentence.toLowerCase() === originalSentence.toLowerCase();

        if (correct) {
            setIsCorrect(true);
            setShowAnswer(true);
            // 撒花庆祝
            // 统一撒花效果 (爆炸式)
            const colors = ['#FF9F43', '#1DD1A1', '#A29BFE', '#48CAE4', '#FF9FF3'];
            for (let i = 0; i < 40; i++) {
                const confetti = document.createElement('div');
                confetti.className = 'confetti';
                confetti.style.setProperty('--tx', (Math.random() - 0.5) * 600 + 'px');
                confetti.style.setProperty('--ty', (Math.random() - 0.5) * 600 + 'px');
                confetti.style.left = '50%';
                confetti.style.top = '50%';
                confetti.style.backgroundColor = colors[Math.floor(Math.random() * colors.length)];
                confetti.style.width = Math.random() * 10 + 5 + 'px';
                confetti.style.height = confetti.style.width;
                confetti.style.borderRadius = '50%';
                confetti.style.animationDuration = (Math.random() * 2 + 2) + 's';
                document.body.appendChild(confetti);
                setTimeout(() => confetti.remove(), 4000);
            }
            if (window.AudioService) window.AudioService.play('success');
        } else {
            const newCount = attemptCount + 1;
            setAttemptCount(newCount);

            if (newCount >= MAX_ATTEMPTS) {
                setShowAnswer(true);
                setIsCorrect(false);
            } else {
                // 重置答案，让用户重试
                const tokens = tokenizeSentence(word.sentence);
                const lowercaseTokens = tokens.map(t => /^[a-zA-Z]/.test(t) ? t.toLowerCase() : t);
                const shuffled = [...lowercaseTokens].sort(() => Math.random() - 0.5);
                setShuffledParts(shuffled);
                setSelectedParts([]);
            }

            if (window.AudioService) window.AudioService.play('error');
        }
    };

    const originalTokens = getOriginalTokens();
    const isComplete = selectedParts.length === originalTokens.length;

    return (
        <div className="max-w-3xl mx-auto h-full min-h-0 p-1 animate-fade-in flex flex-col overflow-hidden">
            <div className="bento-card border-[#FF9F43]/20 text-center mb-2 py-3">
                <p className="text-xs font-black text-[#FF9F43] uppercase tracking-widest mb-2">排列句子顺序</p>
                <div className="max-h-[60px] overflow-y-auto px-1">
                    <h2 className="text-xl font-black text-[var(--text-main)]">{word.sentence_translation}</h2>
                </div>

                {attemptCount >= AUDIO_HINT_THRESHOLD && (
                    <button
                        onClick={playAudio}
                        disabled={isPlaying}
                        className="mt-2 px-3 py-1.5 rounded-full bg-[#FF9F43]/10 text-[#FF9F43] font-bold text-xs animate-bounce-in self-center"
                    >
                        <i className={`fa-solid ${isPlaying ? 'fa-spinner fa-spin' : 'fa-volume-high'} mr-1`}></i>
                        提示：听句子发音
                    </button>
                )}
            </div>

            <AttemptMeter attempts={attemptCount} maxAttempts={MAX_ATTEMPTS} label="失误进度" />

            <div className="min-h-[84px] max-h-[126px] p-3 rounded-3xl border-2 border-dashed border-[var(--border-soft)] bg-white mb-2 flex flex-wrap gap-2 content-start overflow-y-auto custom-scrollbar">
                {selectedParts.length === 0 ? (
                    <p className="text-[var(--text-muted)] text-sm w-full text-center mt-4">点击下方单词排列句子</p>
                ) : (
                    selectedParts.map((part, i) => (
                        <button
                            key={i}
                            onClick={() => handleRemovePart(part, i)}
                            disabled={showAnswer}
                            className="px-3 py-1.5 rounded-2xl bg-[#1DD1A1] text-white font-bold text-sm md:text-base shadow-md transition-all hover:scale-105 active:scale-95 disabled:opacity-50 max-w-full break-all whitespace-normal leading-tight text-left"
                        >
                            {capitalizeFirst(part, i)}
                        </button>
                    ))
                )}
            </div>

            <div className="flex-1 min-h-[110px] mb-2 rounded-3xl bg-[#FFFDF8] border-2 border-[#FFEAA7]/40 p-3 overflow-y-auto custom-scrollbar">
                {!showAnswer ? (
                    <div className="flex flex-wrap gap-2.5 justify-start content-start">
                        {shuffledParts.map((part, i) => (
                            <button
                                key={i}
                                onClick={() => handleSelectPart(part, i)}
                                className="px-3 py-2 rounded-2xl bg-white border-2 border-[var(--border-soft)] text-[var(--text-main)] font-bold text-sm md:text-base transition-all hover:border-[#1DD1A1] hover:bg-[#D1F2EB] active:scale-95 max-w-full break-all whitespace-normal leading-tight text-left"
                            >
                                {part}
                            </button>
                        ))}
                    </div>
                ) : (
                    <div className="h-full flex items-center justify-center text-[var(--text-muted)] font-bold text-sm">
                        已锁定答案，点击下方继续
                    </div>
                )}
            </div>

            <div className="min-h-[44px] mb-2 flex items-center">
                {showAnswer && !isCorrect ? (
                    <div className="w-full bento-card border-[#1DD1A1] bg-[#D1F2EB]/30 py-3 animate-bounce-in text-center">
                        <p className="text-[10px] font-black text-[#10AC84] uppercase mb-1 tracking-widest opacity-60">正确顺序</p>
                        <p className="text-base font-black text-[#10AC84]">{word.sentence}</p>
                    </div>
                ) : showAnswer && isCorrect ? (
                    <div className="w-full text-center text-[#10AC84] font-black text-lg animate-bounce-in">句子排序正确！</div>
                ) : null}
            </div>

            <div className="mt-auto">
                {!showAnswer ? (
                    <button
                        onClick={handleConfirm}
                        disabled={!isComplete}
                        className="btn-playful w-full py-4 text-lg"
                    >
                        确认顺序
                    </button>
                ) : (
                    <button
                        onClick={() => onResult(isCorrect)}
                        className={`w-full py-4 text-lg animate-bounce-in rounded-2xl font-black ${isCorrect ? 'btn-playful' : 'bg-[#FFF5F5] border-2 border-[#FFB3B3] text-[#FF7675]'}`}
                    >
                        {isCorrect ? '真棒！下一题' : '记住了，下一题'} <i className="fa-solid fa-arrow-right ml-2"></i>
                    </button>
                )}
            </div>
        </div>
    );
}

window.BatchCheckIn = BatchCheckIn;

function AttemptMeter({ attempts = 0, maxAttempts = 3, label = '失误进度' }) {
    const safeAttempts = Math.max(0, Math.min(maxAttempts, attempts));
    return (
        <div className="w-full max-w-xs mx-auto flex items-center justify-center gap-2.5 mb-3">
            <span className="text-[10px] font-black text-[#8B96B7] uppercase tracking-widest">{label}</span>
            <div className="flex gap-1.5">
                {Array.from({ length: maxAttempts }, (_, i) => (
                    <div
                        key={i}
                        className={`w-7 h-2 rounded-full transition-all ${i < safeAttempts ? 'bg-[#FF7675]' : 'bg-[var(--border-soft)]'}`}
                    />
                ))}
            </div>
            <span className="text-[10px] font-black text-[#C94A4A]">{safeAttempts}/{maxAttempts}</span>
        </div>
    );
}

window.ListeningQuizBatch = ListeningQuizBatch;
window.SpellingGameBatch = SpellingGameBatch;
window.SentenceBuilderBatch = SentenceBuilderBatch;
