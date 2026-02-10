// components/TestLab.js - 测试实验室
// 功能: 选择单元 -> 配置题量 -> 严格测试(听力/拼写/句子/连连看) -> 结果

const EXAM_SESSION_KEY = 'grace_exam_session_v1';

function StrictSentenceQuiz({ word, onResult }) {
    const [shuffledParts, setShuffledParts] = React.useState([]);
    const [selectedParts, setSelectedParts] = React.useState([]);
    const [locked, setLocked] = React.useState(false);
    const [isCorrect, setIsCorrect] = React.useState(null);

    const tokenizeSentence = React.useCallback((sentence) => {
        const normalized = String(sentence || '')
            .replace(/([.,!?;:])/g, ' $1 ')
            .replace(/\s+/g, ' ')
            .trim();
        if (!normalized) return [];
        return normalized.split(' ').filter(Boolean);
    }, []);

    const originalTokens = React.useMemo(
        () => tokenizeSentence((word && word.sentence) || ''),
        [word, tokenizeSentence]
    );

    React.useEffect(() => {
        const lowered = originalTokens.map(t => (/^[a-zA-Z]/.test(t) ? t.toLowerCase() : t));
        setShuffledParts([...lowered].sort(() => Math.random() - 0.5));
        setSelectedParts([]);
        setLocked(false);
        setIsCorrect(null);
    }, [originalTokens]);

    const handlePick = (part, idx) => {
        if (locked) return;
        setShuffledParts(prev => prev.filter((_, i) => i !== idx));
        setSelectedParts(prev => [...prev, part]);
    };

    const handleUnpick = (part, idx) => {
        if (locked) return;
        setSelectedParts(prev => prev.filter((_, i) => i !== idx));
        setShuffledParts(prev => [...prev, part]);
    };

    const canSubmit = !locked && originalTokens.length > 0 && selectedParts.length === originalTokens.length;

    const handleSubmit = () => {
        if (!canSubmit) return;

        const userTokens = selectedParts.map((t, i) => {
            if (i === 0 && /^[a-zA-Z]/.test(t)) return t.charAt(0).toUpperCase() + t.slice(1);
            return t;
        });

        const userSentence = userTokens.join(' ').replace(/\s([.,!?;:])/g, '$1');
        const targetSentence = (word.sentence || '').trim().replace(/\s([.,!?;:])/g, '$1');
        const correct = userSentence.toLowerCase() === targetSentence.toLowerCase();

        setLocked(true);
        setIsCorrect(correct);
        if (window.AudioService) window.AudioService.play(correct ? 'click' : 'error');
        setTimeout(() => onResult(correct), 650);
    };

    if (!word || !word.sentence) {
        return (
            <div className="max-w-3xl mx-auto p-2 animate-fade-in h-full min-h-0">
                <div className="bento-card bg-white text-center py-8">
                    <p className="text-sm font-bold text-[var(--text-muted)] mb-4">该单词暂无句子题，直接下一题</p>
                    <button onClick={() => onResult(true)} className="btn-playful px-6 py-3">下一题</button>
                </div>
            </div>
        );
    }

    return (
        <div className="max-w-3xl mx-auto p-1 animate-fade-in h-full min-h-0 flex flex-col overflow-hidden">
            <div className="bento-card border-[#FF9F43]/20 text-center mb-2.5">
                <p className="text-xs font-black text-[#FF9F43] uppercase tracking-widest mb-2">句子排序（严格）</p>
                <h3 className="text-xl font-black text-[var(--text-main)]">{word.sentence_translation}</h3>
            </div>

            <div className="min-h-[82px] max-h-[124px] p-3 rounded-2xl border-2 border-dashed border-[var(--border-soft)] bg-white mb-2.5 flex flex-wrap gap-2 content-start overflow-y-auto custom-scrollbar">
                {selectedParts.length === 0 ? null : (
                    selectedParts.map((part, idx) => (
                        <button
                            key={`${part}-${idx}`}
                            onClick={() => handleUnpick(part, idx)}
                            disabled={locked}
                            className="px-3 py-1.5 rounded-xl bg-[#1DD1A1] text-white font-bold text-sm md:text-base disabled:opacity-60 max-w-full break-all whitespace-normal leading-tight text-left"
                        >
                            {idx === 0 && /^[a-zA-Z]/.test(part) ? part.charAt(0).toUpperCase() + part.slice(1) : part}
                        </button>
                    ))
                )}
            </div>

            <div className="flex-1 min-h-[108px] p-3 rounded-2xl bg-[#FFFDF8] border-2 border-[#FFEAA7]/40 mb-2.5 flex flex-wrap gap-2 content-start overflow-y-auto custom-scrollbar">
                {shuffledParts.map((part, idx) => (
                    <button
                        key={`${part}-${idx}`}
                        onClick={() => handlePick(part, idx)}
                        disabled={locked}
                        className="px-3 py-2 rounded-xl bg-white border-2 border-[var(--border-soft)] text-[var(--text-main)] font-bold text-sm md:text-base disabled:opacity-50 max-w-full break-all whitespace-normal leading-tight text-left"
                    >
                        {part}
                    </button>
                ))}
            </div>

            <button
                onClick={handleSubmit}
                disabled={!canSubmit}
                className={`w-full py-4 rounded-2xl font-black text-lg ${canSubmit ? 'btn-playful' : 'bg-[var(--bg-canvas)] text-[var(--text-muted)] opacity-70'}`}
            >
                {locked ? (isCorrect ? '答对了' : '答错了') : '提交答案'}
            </button>
        </div>
    );
}

function TestLab({ onBack }) {
    const savedSession = React.useMemo(() => {
        try {
            const raw = sessionStorage.getItem(EXAM_SESSION_KEY);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (!parsed || parsed.step !== 'testing' || !Array.isArray(parsed.testWords) || parsed.testWords.length === 0) {
                return null;
            }
            return parsed;
        } catch (e) {
            console.warn('[Exam] restore failed:', e);
            return null;
        }
    }, []);

    const [step, setStep] = React.useState(() => savedSession?.step || 'config'); // config, testing, result
    const [selectedUnits, setSelectedUnits] = React.useState(() => savedSession?.selectedUnits || []); // 已选单元ID列表
    const [expandedCategories, setExpandedCategories] = React.useState({});
    const [questionCount, setQuestionCount] = React.useState(() => savedSession?.questionCount || 30);
    const [testWords, setTestWords] = React.useState(() => savedSession?.testWords || []);
    const [currentWordIndex, setCurrentWordIndex] = React.useState(() => savedSession?.currentWordIndex || 0);
    const [results, setResults] = React.useState(() => savedSession?.results || { correct: 0, wrong: 0 });
    const [answerLog, setAnswerLog] = React.useState(() => savedSession?.answerLog || []); // Track each answer: { word, translation, phase, isCorrect }

    // Result screen state (must be at top level for React hooks rules)
    const [showWrong, setShowWrong] = React.useState(true);
    const [showCorrect, setShowCorrect] = React.useState(false);
    const [showHistory, setShowHistory] = React.useState(false);
    const [historySaved, setHistorySaved] = React.useState(false);
    const [newExamBadges, setNewExamBadges] = React.useState([]);
    const [showExitConfirm, setShowExitConfirm] = React.useState(false);

    // Testing Phases: 'listening' -> 'spelling' -> 'sentence' -> 'matching'
    // Start with listening for all words, then spelling for all words? 
    // Or mixed? Usually test is mixed or phased. 
    // Proposal: Split words into 3 groups? Or do all phases for all words? 
    // Let's do: 
    // 1. Listening Quiz (All selected words)
    // 2. Spelling Quiz (Random subset or All? Let's do All for now)
    // 3. Sentence Builder (Strict)
    // 4. Matching Game (Strict)

    // Let's simplify: 
    // Phase 1: Listening (Multiple Choice)
    // Phase 2: Spelling (Typing)
    // Phase 3: Sentence (Order)
    // Phase 4: Matching (Groups of 8)
    const [phase, setPhase] = React.useState(() => savedSession?.phase || 'listening');

    // 获取所有可用单元
    const getAllUnits = () => {
        if (!window.vocabularyByCategory) return [];
        let units = [];
        // Flatten all categories
        for (const cat in window.vocabularyByCategory) {
            window.vocabularyByCategory[cat].forEach((u, i) => {
                units.push({
                    id: `${cat}_${i}`,
                    category: cat,
                    name: u.subCategory,
                    wordCount: (u.words || []).length
                });
            });
        }
        return units;
    };

    const handleStartTest = () => {
        if (selectedUnits.length === 0) return;
        clearTestingSession();

        // 1. Collect all words
        let pool = [];
        const allData = window.vocabularyByCategory;

        selectedUnits.forEach(uid => {
            // uid format: "Category_Index"
            // Need to parse back or store better reference? 
            // In getAllUnits we constructed ID as `${cat}_${i}`
            // We need to find the data back.
            // A bit hacky parsing, but works for now. 
            // Better: getAllUnits returns the actual data reference logic?
            // Re-implementing parsing:
            const parts = uid.split('_');
            const idx = parseInt(parts.pop());
            const cat = parts.join('_');

            if (allData[cat] && allData[cat][idx]) {
                const u = allData[cat][idx];
                pool = [...pool, ...u.words];
            }
        });

        // 2. Shuffle and Slice - respect debug mode
        const settings = window.ProgressService.getSettings();
        const debugMode = settings.debugMode || false;
        const actualCount = debugMode ? Math.min(2, questionCount) : questionCount;

        const shuffled = pool.sort(() => Math.random() - 0.5);
        const selected = shuffled.slice(0, actualCount);

        setTestWords(selected);
        setStep('testing');
        setPhase('listening');
        setCurrentWordIndex(0);
        setResults({ correct: 0, wrong: 0 });
        setAnswerLog([]); // Reset answer log
        // Reset result screen state
        setShowWrong(true);
        setShowCorrect(false);
        setShowHistory(false);
        setHistorySaved(false);
        setNewExamBadges([]);
    };

    const handleNext = (isCorrect) => {
        // Log this answer
        const currentWord = testWords[currentWordIndex];
        setAnswerLog(prev => [...prev, {
            word: currentWord.word,
            translation: currentWord.translation,
            phase,
            isCorrect
        }]);

        setResults(prev => ({
            correct: prev.correct + (isCorrect ? 1 : 0),
            wrong: prev.wrong + (isCorrect ? 0 : 1)
        }));

        if (currentWordIndex < testWords.length - 1) {
            setCurrentWordIndex(prev => prev + 1);
        } else {
            // Phase Complete
            if (phase === 'listening') {
                setPhase('spelling');
                setCurrentWordIndex(0);
                // Shuffle again for spelling? Or keep same order? Random is better.
                setTestWords(prev => [...prev].sort(() => Math.random() - 0.5));
            } else if (phase === 'spelling') {
                setPhase('sentence');
                setCurrentWordIndex(0);
                setTestWords(prev => [...prev].sort(() => Math.random() - 0.5));
            } else if (phase === 'sentence') {
                setPhase('matching');
                // Matching game handles its own internal logic for a batch
            } else {
                setStep('result');
                // 播放模考完成音频
                if (window.AudioService && window.AudioService.playCompletion) {
                    window.AudioService.playCompletion('exam');
                }
            }
        }
    };

    const handleMatchingAnswer = (isCorrect, current, total, wordItem) => {
        if (!wordItem) return;

        setAnswerLog(prev => [...prev, {
            word: wordItem.word,
            translation: wordItem.translation,
            phase: 'matching',
            isCorrect
        }]);

        setResults(prev => ({
            correct: prev.correct + (isCorrect ? 1 : 0),
            wrong: prev.wrong + (isCorrect ? 0 : 1)
        }));
    };

    const saveTestingSession = React.useCallback(() => {
        if (step !== 'testing') return;
        const payload = {
            step,
            phase,
            selectedUnits,
            questionCount,
            testWords,
            currentWordIndex,
            results,
            answerLog
        };
        sessionStorage.setItem(EXAM_SESSION_KEY, JSON.stringify(payload));
    }, [step, phase, selectedUnits, questionCount, testWords, currentWordIndex, results, answerLog]);

    const clearTestingSession = React.useCallback(() => {
        sessionStorage.removeItem(EXAM_SESSION_KEY);
    }, []);

    const confirmExitTesting = React.useCallback(() => {
        setShowExitConfirm(false);
        saveTestingSession();
        onBack();
    }, [onBack, saveTestingSession]);

    const handleExitTesting = React.useCallback((event) => {
        if (event) {
            if (typeof event.preventDefault === 'function') event.preventDefault();
            if (typeof event.stopPropagation === 'function') event.stopPropagation();
        }
        setShowExitConfirm(true);
    }, []);

    React.useEffect(() => {
        if (step === 'testing') {
            saveTestingSession();
        }
        if (step === 'result') {
            clearTestingSession();
        }
    }, [step, phase, currentWordIndex, results, answerLog, saveTestingSession, clearTestingSession]);

    React.useEffect(() => {
        if (step !== 'result' || historySaved || answerLog.length === 0) return;

        const score = Math.round((results.correct / (results.correct + results.wrong)) * 100) || 0;

        const meta = window.ProgressService && window.ProgressService.recordMockExamResult
            ? window.ProgressService.recordMockExamResult({
                score,
                correct: results.correct,
                wrong: results.wrong,
                total: results.correct + results.wrong,
                details: answerLog
            })
            : null;

        if (meta && Array.isArray(meta.unlockedBadges) && meta.unlockedBadges.length > 0) {
            const labels = meta.unlockedBadges.map((id) => {
                const def = window.BADGE_DEFINITIONS && window.BADGE_DEFINITIONS[id];
                return def ? def.name : id;
            });
            setNewExamBadges(labels);
        } else {
            setNewExamBadges([]);
        }

        setHistorySaved(true);
    }, [step, historySaved, answerLog, results.correct, results.wrong]);

    // Render Config UI
    if (step === 'config') {
        const units = getAllUnits().filter((unit) => (unit.wordCount || 0) > 0);
        const categories = [...new Set(units.map((unit) => unit.category))];
        const unitsByCategory = categories.reduce((acc, category) => {
            acc[category] = units.filter((unit) => unit.category === category);
            return acc;
        }, {});

        const totalWordsAvailable = selectedUnits.reduce((sum, uid) => {
            const u = units.find((unit) => unit.id === uid);
            return sum + (u ? u.wordCount : 0);
        }, 0);

        const allUnitIds = units.map((unit) => unit.id);
        const hasEnoughWords = totalWordsAvailable >= questionCount;
        const canStart = selectedUnits.length > 0 && hasEnoughWords;

        const toggleCategory = (category) => {
            setExpandedCategories((prev) => ({
                ...prev,
                [category]: !prev[category]
            }));
        };

        const setCategorySelection = (category, shouldSelectAll) => {
            const categoryUnitIds = (unitsByCategory[category] || []).map((unit) => unit.id);
            if (shouldSelectAll) {
                setSelectedUnits((prev) => [...new Set([...prev, ...categoryUnitIds])]);
            } else {
                setSelectedUnits((prev) => prev.filter((id) => !categoryUnitIds.includes(id)));
            }
        };

        const expandAll = (expanded) => {
            const next = {};
            categories.forEach((category) => {
                next[category] = expanded;
            });
            setExpandedCategories(next);
        };

        return (
            <div className="p-4 md:p-6 max-w-4xl mx-auto animate-fade-in pb-24">
                <header className="flex items-center gap-4 mb-6">
                    <button onClick={onBack} className="btn-ghost w-12 h-12">
                        <i className="fa-solid fa-arrow-left text-2xl"></i>
                    </button>
                    <div>
                        <h1 className="text-2xl font-black text-[var(--text-main)]">模拟考试</h1>
                        <p className="text-sm font-bold text-[var(--text-muted)] uppercase">Mock Exam</p>
                    </div>
                </header>

                <div className="space-y-5">
                    <div className="bento-card bg-white p-5">
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                            <h3 className="font-black text-lg">选择题库范围</h3>
                            <span className="text-xs font-black text-[var(--accent-primary)]">
                                已选 {selectedUnits.length} 单元 · {totalWordsAvailable} 词
                            </span>
                        </div>

                        <div className="flex flex-wrap gap-2 mb-4">
                            <button
                                type="button"
                                onClick={() => expandAll(true)}
                                className="px-3 py-1.5 rounded-xl bg-[#EEF3FF] text-[#4A65DB] text-xs font-black"
                            >
                                展开全部
                            </button>
                            <button
                                type="button"
                                onClick={() => expandAll(false)}
                                className="px-3 py-1.5 rounded-xl bg-[#F4F6FC] text-[#6A7599] text-xs font-black"
                            >
                                全部收起
                            </button>
                            <button
                                type="button"
                                onClick={() => setSelectedUnits(allUnitIds)}
                                className="px-3 py-1.5 rounded-xl bg-[#E9FBF6] text-[#0F9C73] text-xs font-black"
                            >
                                全选可用
                            </button>
                            <button
                                type="button"
                                onClick={() => setSelectedUnits([])}
                                className="px-3 py-1.5 rounded-xl bg-[#FFF3F3] text-[#C94A4A] text-xs font-black"
                            >
                                清空选择
                            </button>
                        </div>

                        <div className="space-y-3 max-h-[420px] overflow-y-auto custom-scrollbar pr-1">
                            {categories.map((category) => {
                                const categoryUnits = unitsByCategory[category] || [];
                                const categoryUnitIds = categoryUnits.map((unit) => unit.id);
                                const selectedCount = categoryUnitIds.filter((id) => selectedUnits.includes(id)).length;
                                const isExpanded = !!expandedCategories[category];
                                const allSelected = categoryUnitIds.length > 0 && selectedCount === categoryUnitIds.length;

                                return (
                                    <div key={category} className="rounded-2xl border-2 border-[var(--border-soft)] bg-[#FCFDFF]">
                                        <div className="flex items-center gap-2 p-3">
                                            <button
                                                type="button"
                                                onClick={() => toggleCategory(category)}
                                                className="flex-1 flex items-center justify-between text-left"
                                            >
                                                <div>
                                                    <p className="text-sm font-black text-[var(--text-main)]">{category}</p>
                                                    <p className="text-[11px] font-bold text-[var(--text-muted)]">
                                                        {selectedCount}/{categoryUnits.length} 单元已选
                                                    </p>
                                                </div>
                                                <i className={`fa-solid ${isExpanded ? 'fa-chevron-up' : 'fa-chevron-down'} text-[var(--text-muted)]`}></i>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setCategorySelection(category, !allSelected)}
                                                className={`px-2.5 py-1 rounded-lg text-xs font-black ${allSelected
                                                    ? 'bg-[#FFF3F3] text-[#C94A4A]'
                                                    : 'bg-[#E9FBF6] text-[#0F9C73]'
                                                    }`}
                                            >
                                                {allSelected ? '清空' : '全选'}
                                            </button>
                                        </div>

                                        {isExpanded && (
                                            <div className="px-3 pb-3 grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                                {categoryUnits.map((unit) => {
                                                    const selected = selectedUnits.includes(unit.id);
                                                    return (
                                                        <button
                                                            key={unit.id}
                                                            type="button"
                                                            onClick={() => {
                                                                if (selected) {
                                                                    setSelectedUnits((prev) => prev.filter((id) => id !== unit.id));
                                                                } else {
                                                                    setSelectedUnits((prev) => [...prev, unit.id]);
                                                                }
                                                            }}
                                                            className={`text-left px-3 py-2.5 rounded-xl border-2 transition-all ${selected
                                                                ? 'border-[#1DD1A1] bg-[#D1F2EB] text-[#0F9C73]'
                                                                : 'border-transparent bg-white text-[var(--text-main)]'
                                                                }`}
                                                        >
                                                            <div className="text-sm font-black truncate">{unit.name}</div>
                                                            <div className="text-xs opacity-75">{unit.wordCount} words</div>
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    <div className="bento-card bg-white p-5">
                        <div className="flex justify-between items-center mb-3">
                            <h3 className="font-black text-lg">题目数量</h3>
                            <span className={`text-xs font-black ${hasEnoughWords ? 'text-[#4A65DB]' : 'text-[#E05B5B]'}`}>
                                可用词汇: {totalWordsAvailable}
                            </span>
                        </div>
                        <div className="grid grid-cols-4 gap-2">
                            {[30, 50, 80, 100].map((n) => {
                                const disabled = totalWordsAvailable < n && selectedUnits.length > 0;
                                return (
                                    <button
                                        key={n}
                                        onClick={() => setQuestionCount(n)}
                                        disabled={disabled}
                                        className={`py-2.5 rounded-xl font-black transition-all ${questionCount === n
                                            ? 'bg-[var(--accent-primary)] text-white shadow-md'
                                            : disabled
                                                ? 'bg-[#F0F2F9] text-[#A7B0CA] cursor-not-allowed'
                                                : 'bg-[var(--bg-canvas)] text-[var(--text-muted)]'
                                            }`}
                                    >
                                        {n}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </div>

                <div className="sticky bottom-2 mt-4">
                    <button
                        onClick={handleStartTest}
                        disabled={!canStart}
                        className="btn-playful w-full h-14 text-xl shadow-lg disabled:opacity-50 disabled:transform-none"
                    >
                        {canStart ? `开始考试 (${Math.min(questionCount, totalWordsAvailable)}题)` : '先选择足够词汇后开始'}
                    </button>
                </div>
            </div>
        );
    }

    // Render Testing Phase
    if (step === 'testing') {
        const currentWord = testWords[currentWordIndex];
        const phaseMeta = [
            { key: 'listening', label: '听力', icon: 'fa-headphones', color: 'bg-[#A29BFE]' },
            { key: 'spelling', label: '拼写', icon: 'fa-pen', color: 'bg-[#48CAE4]' },
            { key: 'sentence', label: '句子', icon: 'fa-align-left', color: 'bg-[#FF9F43]' },
            { key: 'matching', label: '连线', icon: 'fa-link', color: 'bg-[#E17055]' }
        ];
        const currentPhaseIndex = phaseMeta.findIndex((item) => item.key === phase);
        const currentPhase = phaseMeta[currentPhaseIndex] || phaseMeta[0];

        const total = Math.max(1, testWords.length);
        const answeredInCurrentPhase = answerLog.filter((item) => item.phase === phase).length;
        const current = phase === 'matching'
            ? Math.min(total, answeredInCurrentPhase + 1)
            : Math.min(total, currentWordIndex + 1);
        const percent = (current / total) * 100;

        if (!currentWord && phase !== 'matching') {
            return (
                <div className="p-6 max-w-2xl mx-auto min-h-screen flex items-center justify-center text-[var(--text-muted)] font-bold">
                    正在加载题目...
                </div>
            );
        }

        return (
            <div className="practice-shell">
                <div className="flex items-center justify-start mb-1">
                    <button onClick={handleExitTesting} className="btn-ghost w-12 h-12" aria-label="退出考试" type="button">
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
                            {currentPhase.label}: {current} / {total}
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

                <div className="practice-content">
                    {phase === 'listening' && currentWord && (
                        <div className="practice-scroll">
                            <StrictListeningQuiz
                                key={`listen-${currentWord.id}`}
                                word={currentWord}
                                allWords={testWords}
                                onResult={(isCorrect) => handleNext(isCorrect)}
                            />
                        </div>
                    )}

                    {phase === 'spelling' && currentWord && (
                        <div className="practice-scroll">
                            <StrictSpellingQuiz
                                key={`spell-${currentWord.id}`}
                                word={currentWord}
                                onResult={(isCorrect) => handleNext(isCorrect)}
                            />
                        </div>
                    )}

                    {phase === 'sentence' && currentWord && (
                        <div className="practice-scroll">
                            <StrictSentenceQuiz
                                key={`sentence-${currentWord.id}`}
                                word={currentWord}
                                onResult={(isCorrect) => handleNext(isCorrect)}
                            />
                        </div>
                    )}

                    {phase === 'matching' && (
                        <div className="h-full min-h-0">
                            <MatchingGame
                                words={testWords}
                                onComplete={() => {
                                    setStep('result');
                                    // 播放模考完成音频
                                    if (window.AudioService && window.AudioService.playCompletion) {
                                        window.AudioService.playCompletion('exam');
                                    }
                                }}
                                onExit={handleExitTesting}
                                strictMode={true}
                                onAnswer={handleMatchingAnswer}
                                embedded={true}
                            />
                        </div>
                    )}
                </div>
                {showExitConfirm && (
                    <div className="fixed inset-0 z-[1800] bg-black/35 backdrop-blur-sm flex items-center justify-center p-4">
                        <div className="w-full max-w-sm rounded-3xl border-2 border-[var(--border-soft)] bg-white p-5 shadow-2xl">
                            <h3 className="text-lg font-black text-[var(--text-main)]">退出考试？</h3>
                            <p className="mt-2 text-sm font-bold text-[var(--text-muted)]">
                                退出后会保存考试进度，下次可继续。
                            </p>
                            <div className="mt-4 flex gap-2">
                                <button
                                    onClick={() => setShowExitConfirm(false)}
                                    className="btn-ghost flex-1 h-11 text-sm font-black"
                                    type="button"
                                >
                                    继续考试
                                </button>
                                <button
                                    onClick={confirmExitTesting}
                                    className="btn-playful flex-1 h-11 text-sm !rounded-2xl"
                                    type="button"
                                >
                                    确认退出
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        );
    }

    // Render Result
    if (step === 'result') {
        const score = Math.round((results.correct / (results.correct + results.wrong)) * 100) || 0;
        const phaseLabelMap = {
            listening: '听力',
            spelling: '拼写',
            sentence: '句子',
            matching: '连连看'
        };

        // Separate wrong and correct answers
        const wrongAnswers = answerLog.filter(a => !a.isCorrect);
        const correctAnswers = answerLog.filter(a => a.isCorrect);

        // Load history
        const testHistory = (() => {
            try {
                if (!window.ProgressService || typeof window.ProgressService.getData !== 'function') {
                    return [];
                }
                const data = window.ProgressService.getData();
                const history = (data && data.examProgress && Array.isArray(data.examProgress.history))
                    ? data.examProgress.history
                    : [];
                return history.map((item, idx) => ({
                    id: item.id || `exam_${idx}_${Date.now()}`,
                    date: item.date || item.completedAt || new Date().toISOString(),
                    score: Number(item.score || 0),
                    correct: Number(item.correct || 0),
                    wrong: Number(item.wrong || 0),
                    details: Array.isArray(item.details) ? item.details : []
                }));
            } catch (e) {
                return [];
            }
        })();

        if (showHistory) {
            return (
                <div className="min-h-screen p-6 animate-fade-in">
                    <header className="flex items-center gap-4 mb-6">
                        <button onClick={() => setShowHistory(false)} className="btn-ghost w-12 h-12">
                            <i className="fa-solid fa-arrow-left text-2xl"></i>
                        </button>
                        <h1 className="text-2xl font-black text-[var(--text-main)]">历史记录</h1>
                    </header>

                    <div className="space-y-4 max-w-md mx-auto">
                        {testHistory.length === 0 ? (
                            <p className="text-center text-[var(--text-muted)]">暂无历史记录</p>
                        ) : testHistory.map((record, idx) => (
                            <HistoryCard key={record.id} record={record} />
                        ))}
                    </div>
                </div>
            );
        }

        return (
            <div className="min-h-screen p-6 animate-fade-in overflow-y-auto pb-24">
                <div className="w-full max-w-md mx-auto">
                    {/* Header */}
                    <div className="bento-card text-center py-8 mb-6">
                        <h2 className="text-3xl font-black text-[var(--text-main)] mb-2">测试报告</h2>
                        <div className="text-6xl font-black text-[var(--accent-primary)] mb-4">{score}</div>

                        <div className="grid grid-cols-2 gap-4">
                            <div className="bg-[#D1F2EB] p-4 rounded-2xl">
                                <div className="text-2xl font-black text-[#10AC84]">{results.correct}</div>
                                <div className="text-xs uppercase font-bold text-[#10AC84]">正确</div>
                            </div>
                            <div className="bg-[#FFF5F5] p-4 rounded-2xl">
                                <div className="text-2xl font-black text-[#FF7675]">{results.wrong}</div>
                                <div className="text-xs uppercase font-bold text-[#FF7675]">错误</div>
                            </div>
                        </div>
                    </div>

                    {newExamBadges.length > 0 && (
                        <div className="bento-card bg-[#F3E8FF] border-[#D8B4FE]/50 mb-4">
                            <p className="text-[10px] font-black text-[#7C3AED] uppercase tracking-widest mb-2">New Badges</p>
                            <p className="text-sm font-black text-[#7C3AED]">🏅 {newExamBadges.join(' · ')}</p>
                        </div>
                    )}

                    {/* Wrong Answers Section */}
                    {wrongAnswers.length > 0 && (
                        <div className="mb-4">
                            <button
                                onClick={() => setShowWrong(!showWrong)}
                                className="w-full flex items-center justify-between p-4 bg-[#FFF5F5] rounded-xl text-left"
                            >
                                <span className="font-bold text-[#FF7675]">
                                    ❌ 错误单词 ({wrongAnswers.length})
                                </span>
                                <i className={`fa-solid fa-chevron-${showWrong ? 'up' : 'down'} text-[#FF7675]`}></i>
                            </button>
                            {showWrong && (
                                <div className="mt-2 bg-white rounded-xl border border-[var(--border-soft)] divide-y divide-[var(--border-soft)]">
                                    {wrongAnswers.map((a, i) => (
                                        <div key={i} className="p-3 flex justify-between items-center">
                                            <div>
                                                <span className="font-bold text-[var(--text-main)]">{a.word}</span>
                                                <span className="text-sm text-[var(--text-muted)] ml-2">{a.translation}</span>
                                            </div>
                                            <span className="text-xs px-2 py-1 rounded-full bg-[#FFF5F5] text-[#FF7675]">
                                                {phaseLabelMap[a.phase] || a.phase}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {/* Correct Answers Section */}
                    {correctAnswers.length > 0 && (
                        <div className="mb-6">
                            <button
                                onClick={() => setShowCorrect(!showCorrect)}
                                className="w-full flex items-center justify-between p-4 bg-[#D1F2EB] rounded-xl text-left"
                            >
                                <span className="font-bold text-[#10AC84]">
                                    ✅ 正确单词 ({correctAnswers.length})
                                </span>
                                <i className={`fa-solid fa-chevron-${showCorrect ? 'up' : 'down'} text-[#10AC84]`}></i>
                            </button>
                            {showCorrect && (
                                <div className="mt-2 bg-white rounded-xl border border-[var(--border-soft)] divide-y divide-[var(--border-soft)] max-h-48 overflow-y-auto">
                                    {correctAnswers.map((a, i) => (
                                        <div key={i} className="p-3 flex justify-between items-center">
                                            <div>
                                                <span className="font-bold text-[var(--text-main)]">{a.word}</span>
                                                <span className="text-sm text-[var(--text-muted)] ml-2">{a.translation}</span>
                                            </div>
                                            <span className="text-xs px-2 py-1 rounded-full bg-[#D1F2EB] text-[#10AC84]">
                                                {phaseLabelMap[a.phase] || a.phase}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {/* Buttons */}
                    <div className="space-y-3">
                        <button onClick={onBack} className="btn-playful w-full h-14 text-lg">
                            返回首页
                        </button>
                        <button
                            onClick={() => setShowHistory(true)}
                            className="w-full h-12 rounded-xl border-2 border-[var(--border-soft)] font-bold text-[var(--text-muted)] hover:bg-[var(--surface)]"
                        >
                            <i className="fa-solid fa-clock-rotate-left mr-1.5"></i>查看历史记录
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    return null;
}

window.TestLab = TestLab;
