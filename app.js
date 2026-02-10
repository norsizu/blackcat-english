// app.js - 主应用入口（重构版 v2）

// 错误边界组件
class ErrorBoundary extends React.Component {
    constructor(props) {
        super(props);
        this.state = { hasError: false, error: null };
    }
    static getDerivedStateFromError(error) {
        return { hasError: true, error };
    }
    render() {
        if (this.state.hasError) {
            return (
                <div className="min-h-screen flex items-center justify-center p-6">
                    <div className="text-center">
                        <h1 className="text-2xl font-bold text-red-500 mb-4">出错了</h1>
                        <p className="text-[var(--text-secondary)]">{this.state.error?.message}</p>
                        <button onClick={() => window.location.reload()} className="mt-4 btn-primary">刷新页面</button>
                    </div>
                </div>
            );
        }
        return this.props.children;
    }
}

// 主应用
function App() {
    const ERROR_BOOK_MIN_PRACTICE_COUNT = 10;
    const [view, setView] = React.useState('home'); // home, selectVocab, checkIn, settings, badges, dialogues, gallery, errorBook
    const [selectedVocab, setSelectedVocab] = React.useState(null);
    const [checkInReturnView, setCheckInReturnView] = React.useState('home');
    const [selectedSeries, setSelectedSeries] = React.useState(null); // 新增: 选中的大类 (Series)
    const [selectedDialogue, setSelectedDialogue] = React.useState(null);
    const [selectedDialogueGrade, setSelectedDialogueGrade] = React.useState(null);
    const [selectedDialogueUnitKey, setSelectedDialogueUnitKey] = React.useState(null);
    const [showDialogueHistory, setShowDialogueHistory] = React.useState(false);
    const [theme, setTheme] = React.useState(() => localStorage.getItem('theme') || 'light');
    const [progressSyncTick, setProgressSyncTick] = React.useState(0);
    const [appNotice, setAppNotice] = React.useState(null);
    const appNoticeTimerRef = React.useRef(null);

    const showAppNotice = React.useCallback((message, type = 'info', durationMs = 2600) => {
        if (!message) return;
        if (appNoticeTimerRef.current) {
            clearTimeout(appNoticeTimerRef.current);
        }
        setAppNotice({ message, type });
        appNoticeTimerRef.current = setTimeout(() => {
            setAppNotice(null);
            appNoticeTimerRef.current = null;
        }, durationMs);
    }, []);

    React.useEffect(() => {
        document.documentElement.setAttribute('data-theme', theme);
        localStorage.setItem('theme', theme);
    }, [theme]);

    React.useEffect(() => {
        if (view !== 'dialogues' && (selectedDialogue || selectedDialogueGrade || selectedDialogueUnitKey)) {
            setSelectedDialogue(null);
            setSelectedDialogueGrade(null);
            setSelectedDialogueUnitKey(null);
            setShowDialogueHistory(false);
        }
    }, [view, selectedDialogue, selectedDialogueGrade, selectedDialogueUnitKey]);

    React.useEffect(() => {
        const onRemoteReload = () => {
            setProgressSyncTick((v) => v + 1);
        };
        window.addEventListener('grace-progress-reloaded', onRemoteReload);
        return () => window.removeEventListener('grace-progress-reloaded', onRemoteReload);
    }, []);

    React.useEffect(() => {
        return () => {
            if (appNoticeTimerRef.current) {
                clearTimeout(appNoticeTimerRef.current);
            }
        };
    }, []);

    // 吉祥物生成器
    const getRandomMascot = () => {
        const gifId = Math.floor(Math.random() * 23) + 1;
        return `pic/new_assets/${gifId < 10 ? '0' + gifId : gifId}.jpg`;
    };

    // 基于 view 更新吉祥物 (每次切换页面都会换一个)
    const currentMascot = React.useMemo(() => getRandomMascot(), [view]);

    // 获取指定系列的词库列表
    const getVocabulariesBySeries = (seriesKey) => {
        if (!window.vocabularyByCategory || !window.vocabularyByCategory[seriesKey]) return [];
        return window.vocabularyByCategory[seriesKey].map((subCat, idx) => ({
            id: `${seriesKey}_${idx}`,
            category: seriesKey,
            name: subCat.subCategory,
            words: subCat.words || [],
            wordCount: (subCat.words || []).length
        }));
    };

    // 测试模式统一题量（避免不同流程数量不一致）
    const getDebugAwareCount = (normalCount) => {
        const settings = window.ProgressService.getSettings();
        return settings.debugMode ? Math.min(2, normalCount) : normalCount;
    };

    const getVocabularyMetaById = (vocabularyId) => {
        if (!vocabularyId || typeof vocabularyId !== 'string') return null;
        const cutAt = vocabularyId.lastIndexOf('_');
        if (cutAt < 0) return null;

        const categoryKey = vocabularyId.slice(0, cutAt);
        const index = parseInt(vocabularyId.slice(cutAt + 1), 10);
        if (!Number.isInteger(index) || index < 0) return null;

        const unit = window.vocabularyByCategory
            && window.vocabularyByCategory[categoryKey]
            && window.vocabularyByCategory[categoryKey][index];
        if (!unit) return null;

        return {
            id: vocabularyId,
            categoryKey,
            index,
            name: unit.subCategory || vocabularyId,
            words: unit.words || []
        };
    };

    const buildErrorBookReviewWords = (maxCount, options = {}) => {
        const { all = false } = options;
        const limit = Math.max(1, maxCount || 1);
        const activeErrors = window.ProgressService.getActiveErrors();
        const sorted = [...activeErrors].sort((a, b) => new Date(b.lastError || 0) - new Date(a.lastError || 0));
        const seen = new Set();
        const candidates = [];

        for (const error of sorted) {
            const key = `${error.vocabularyId}__${error.wordId}`;
            if (seen.has(key)) continue;
            seen.add(key);

            const vocab = getVocabularyMetaById(error.vocabularyId);
            if (!vocab) continue;

            const word = vocab.words.find((w) => w.id === error.wordId);
            if (!word) continue;

            candidates.push({
                ...word,
                sourceVocabId: error.vocabularyId,
                fromErrorBook: true
            });
        }

        if (all) return candidates;

        if (window.ProgressService && typeof window.ProgressService.selectMixedWords === 'function') {
            return window.ProgressService.selectMixedWords(candidates, limit);
        }

        return [...candidates].sort(() => Math.random() - 0.5).slice(0, limit);
    };

    const startMixedSeriesCheckIn = (series) => {
        const vocabs = getVocabulariesBySeries(series.dataKey);
        let allWords = [];

        vocabs.forEach((v) => {
            const wordsWithSource = (v.words || []).map((w) => ({ ...w, sourceVocabId: v.id }));
            allWords = [...allWords, ...wordsWithSource];
        });

        if (allWords.length === 0) {
            showAppNotice('该系列暂无内容。', 'warning');
            return;
        }

        const sessionId = `${series.id || 'mixed'}_session`;
        const sessionName = `${series.name || '系列'}混池打卡`;
        const settings = window.ProgressService.getSettings();
        const configuredDailyCount = Math.max(1, Number(settings.dailyWordCount) || 10);
        const batchSize = getDebugAwareCount(configuredDailyCount);
        const selected = (window.ProgressService && typeof window.ProgressService.selectMixedWords === 'function')
            ? window.ProgressService.selectMixedWords(allWords, batchSize)
            : allWords.sort(() => Math.random() - 0.5).slice(0, batchSize);

        setSelectedVocab({
            id: sessionId,
            name: sessionName,
            selectedWords: selected,
            isVirtual: true
        });
        setCheckInReturnView('home');
        setView('checkIn');
    };

    // 开始打卡
    const handleStartCheckIn = (vocab) => {
        const words = window.ProgressService.selectDailyWords(vocab.id, vocab.words);
        setSelectedVocab({ ...vocab, selectedWords: words });
        setCheckInReturnView('home');
        setView('checkIn');
    };

    // 开始专项计划
    const handleStartPlan = (plan) => {
        // Collect words from all units in the plan
        let planWords = [];
        plan.unitIds.forEach(uid => {
            const parts = uid.split('_');
            const idx = parseInt(parts.pop());
            const cat = parts.join('_');
            if (window.vocabularyByCategory[cat]?.[idx]) {
                planWords = [...planWords, ...window.vocabularyByCategory[cat][idx].words];
            }
        });

        // Filter for specific uncompleted words if needed, or just standard selection across this *virtual* vocabulary
        // For now, let's treat the plan as a Virtual Vocabulary
        // But we want to persist progress specifically for this plan? 
        // The user said "uncompleted will hang there". 
        // Current ProgressService tracks word mastery globally per unit. 
        // If we want "Plan Progress", we need to filter words that are NOT mastered globally? 
        // Or track mastery specific to this plan? Usually global mastery is better. 
        // Let's filter words that are NOT mastered globally. 

        const unmastered = planWords.filter(w => {
            // We need original vocabId for getWordProgress
            // WARNING: word objects don't store their vocabId. 
            // We need to pass vocabId with the word? 
            // Our standard word object: { id, word, translation... }
            // ProgressService expects (vocabId, wordId).

            // Re-finding vocabId for each word is expensive/tricky without modification.
            // Assumption: word.id is unique enough? Or we pass context. 

            // Simplify: Just check global state if we can find it. 
            // Or, let's accept that for this V1, we just pick a random set from the plan's scope
            // and checking in updates the global progress normally.

            // To properly track "Plan Completion", we should filter out mastered words.
            // But we don't easily know the source vocabId for each word here.

            // Let's do a best effort search or change how we store/retrieve.
            // For now: Just pick 15 random words from the plan's list. 
            return true;
        });

        // Better Logic:
        // We know the Unit IDs. We can iterate units, get unmastered words from each unit.
        let candidates = [];
        plan.unitIds.forEach(uid => {
            const parts = uid.split('_'); // category_index
            const idx = parseInt(parts.pop());
            const cat = parts.join('_');
            const vocab = window.vocabularyByCategory[cat][idx];

            const unmasteredInUnit = vocab.words.filter(w => {
                const p = window.ProgressService.getWordProgress(uid, w.id);
                return !p.mastered;
            });
            candidates = [...candidates, ...unmasteredInUnit.map(w => ({ ...w, sourceVocabId: uid }))];
        });

        if (candidates.length === 0) {
            showAppNotice('恭喜！该计划包含的所有单词都已掌握！', 'success');
            window.ProgressService.completeCustomPlan(plan.id);
            return;
        }

        // Select batch (normal: 10, debug/test mode: 2)
        const batchSize = getDebugAwareCount(10);
        const selected = candidates.sort(() => Math.random() - 0.5).slice(0, batchSize);

        // We need to ensure BatchCheckIn uses word.sourceVocabId to track progress correctly.
        // The word objects in 'selected' already have 'sourceVocabId' attached from the candidates mapping above. 

        // We need to ensure BatchCheckIn uses word.sourceVocabId if available, else falls back to prop vocabId.

        setSelectedVocab({
            id: 'custom_plan_session',
            name: plan.name,
            selectedWords: selected,
            isCustomPlan: true // Flag for BatchCheckIn if needed
        });
        setCheckInReturnView('home');
        setView('checkIn');
    };

    const handleStartErrorBookPractice = () => {
        const available = buildErrorBookReviewWords(999, { all: true });
        if (available.length < ERROR_BOOK_MIN_PRACTICE_COUNT) {
            showAppNotice(`错题本需要至少 ${ERROR_BOOK_MIN_PRACTICE_COUNT} 题才能开始复习，当前 ${available.length} 题。`, 'warning');
            return;
        }

        const selected = buildErrorBookReviewWords(getDebugAwareCount(10));
        if (selected.length === 0) {
            showAppNotice('错题本里暂时没有可练习的题目。', 'warning');
            return;
        }

        setSelectedVocab({
            id: 'error_book_session',
            name: '错题本复习',
            selectedWords: selected,
            isVirtual: true
        });
        setCheckInReturnView('errorBook');
        setView('checkIn');
    };

    // 渲染首页 - Sophisticated Playground 风格
    const renderHome = () => {
        const stats = window.ProgressService.getStats();
        const missionStatus = window.ProgressService.getDailyMissionStatus
            ? window.ProgressService.getDailyMissionStatus()
            : {
                wordDone: window.ProgressService.isDailyGoalComplete(),
                dialogueAvailable: true,
                dialogueDone: true,
                dialogueCompleted: 0,
                dialogueRequired: 1,
                complete: window.ProgressService.isDailyGoalComplete()
            };
        const isDailyComplete = !!missionStatus.complete;
        const dialogueProgressDisplay = missionStatus.dialogueAvailable
            ? `${Math.min(missionStatus.dialogueCompleted, missionStatus.dialogueRequired)}/${missionStatus.dialogueRequired}`
            : '未配置';
        const unlockedRewards = window.ProgressService.getUnlockedRewards().length;
        const unlockedBadges = window.ProgressService.getBadges().length;

        return (
            <div className="p-4 md:p-7 max-w-4xl mx-auto animate-fade-in">
                <header className="flex justify-between items-center mb-5">
                    <div className="flex items-center gap-3">
                        <div className="w-14 h-14 rounded-[20px] overflow-hidden border-2 border-[var(--border-soft)] shadow-soft bg-white">
                            <img src={currentMascot} alt="Mascot" className="w-full h-full object-cover" />
                        </div>
                        <div>
                            <p className="text-[11px] font-black text-[var(--text-soft)] uppercase tracking-[0.18em]">Hello Learner</p>
                            <h1 className="text-2xl md:text-3xl font-black text-[var(--text-main)]">小黑猫学英语</h1>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <div className="px-3.5 py-2 rounded-2xl bg-white border-2 border-[var(--border-soft)] text-[var(--text-main)] shadow-soft">
                            <div className="flex items-center gap-1.5 text-sm font-black">
                                <i className="fa-solid fa-star text-[var(--accent-tertiary)]"></i>
                                <span>{stats.totalWordsLearned}</span>
                            </div>
                        </div>
                        {stats.streakDays > 0 && (
                            <div className="px-3.5 py-2 rounded-2xl bg-[#fff5df] border-2 border-[#ffd9a0] text-[#d97b08] text-sm font-black">
                                <i className="fa-solid fa-fire mr-1"></i>{stats.streakDays}天
                            </div>
                        )}
                        <button onClick={() => setView('settings')} className="btn-ghost w-12 h-12 tap-scale">
                            <i className="fa-solid fa-gear text-lg text-[var(--text-muted)]"></i>
                        </button>
                    </div>
                </header>

                <section className={`bento-card mb-5 ${isDailyComplete ? 'border-[#9be8d1]' : 'border-[#ffd9a0]'}`}>
                    <div className="relative grid md:grid-cols-[1.2fr_0.8fr] gap-4 items-center">
                        <div>
                            <div className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-black mb-3 ${isDailyComplete ? 'bg-[#2ecfa2] text-white' : 'bg-[#ffca7d] text-[#9b5a00]'}`}>
                                <i className={`fa-solid ${isDailyComplete ? 'fa-circle-check' : 'fa-bullseye'}`}></i>
                                {isDailyComplete ? 'Today Mission Complete' : 'Today Mission'}
                            </div>
                            <h2 className="text-3xl md:text-4xl font-black text-[var(--text-main)] mb-1">
                                {isDailyComplete ? '今天表现超棒！' : '开始今天的学习冒险'}
                            </h2>
                            <p className="text-[var(--text-muted)] text-base font-bold">
                                {isDailyComplete ? (
                                    missionStatus.dialogueAvailable
                                        ? <>单词打卡与对话练习都已完成，今天任务已达成。</>
                                        : <>当前未配置对话内容，单词打卡已完成。</>
                                ) : (
                                    missionStatus.dialogueAvailable
                                        ? <>完成 <span className="text-[var(--accent-primary)]">单词打卡 + 对话练习</span>，才算完成今天任务。</>
                                        : <>当前未配置对话内容，完成 <span className="text-[var(--accent-primary)]">单词打卡</span> 即可。</>
                                )}
                            </p>
                            <div className="flex flex-wrap gap-2 mt-3">
                                <span className={`px-3 py-1 rounded-full text-xs font-black ${missionStatus.wordDone ? 'bg-[#dcfce7] text-[#15803d]' : 'bg-[#fee2e2] text-[#b91c1c]'}`}>
                                    单词打卡 {missionStatus.wordDone ? '✅' : '0/1'}
                                </span>
                                <span className={`px-3 py-1 rounded-full text-xs font-black ${
                                    !missionStatus.dialogueAvailable
                                        ? 'bg-slate-100 text-slate-500'
                                        : missionStatus.dialogueDone
                                            ? 'bg-[#dcfce7] text-[#15803d]'
                                            : 'bg-[#eef3ff] text-[#4a65db]'
                                }`}>
                                    对话练习 {dialogueProgressDisplay}
                                </span>
                            </div>
                            <div className="flex flex-wrap gap-3 mt-4">
                                <button onClick={() => setView('selectVocab')} className="btn-playful min-w-[170px]">
                                    {isDailyComplete ? '再练一轮' : '开始学习'} <i className="fa-solid fa-arrow-right ml-1"></i>
                                </button>
                                <button
                                    onClick={() => setView('dialogues')}
                                    className="px-4 py-3 rounded-2xl bg-white border-2 border-[#c7f1e2] text-[#0f8f69] font-black shadow-soft tap-scale"
                                >
                                    <i className="fa-solid fa-comments mr-1.5 text-[#0b9d74]"></i>对话练习
                                </button>
                            </div>
                        </div>
                        <div className="hidden md:grid grid-cols-2 gap-2">
                            <div className="rounded-2xl border border-[#d9e2ff] bg-[#eef3ff] p-4 text-center">
                                <div className="rounded-full overflow-hidden w-12 h-12 mx-auto mb-2 shadow-soft">
                                    <img src="pic/new_assets/icon_speaking.jpg" alt="跟读" className="w-full h-full object-cover" />
                                </div>
                                <p className="text-xs font-black text-[#4a65db] uppercase">跟读训练</p>
                            </div>
                            <div className="rounded-2xl border border-[#d7f2e9] bg-[#e9fbf6] p-4 text-center">
                                <div className="rounded-full overflow-hidden w-12 h-12 mx-auto mb-2 shadow-soft">
                                    <img src="pic/new_assets/icon_vocabulary.jpg" alt="专项训练" className="w-full h-full object-cover" />
                                </div>
                                <p className="text-xs font-black text-[#0b9d74] uppercase">专项训练</p>
                            </div>
                            <div className="rounded-2xl border border-[#ffe5ca] bg-[#fff4e8] p-4 text-center">
                                <div className="rounded-full overflow-hidden w-12 h-12 mx-auto mb-2 shadow-soft">
                                    <img src="pic/new_assets/icon_listening.jpg" alt="听力" className="w-full h-full object-cover" />
                                </div>
                                <p className="text-xs font-black text-[#c97400] uppercase">听力闯关</p>
                            </div>
                            <div className="rounded-2xl border border-[#eddcff] bg-[#f5edff] p-4 text-center">
                                <div className="rounded-full overflow-hidden w-12 h-12 mx-auto mb-2 shadow-soft">
                                    <img src="pic/new_assets/icon_writing.jpg" alt="拼写" className="w-full h-full object-cover" />
                                </div>
                                <p className="text-xs font-black text-[#7f42d4] uppercase">拼写句子</p>
                            </div>
                        </div>
                    </div>
                </section>

                <section className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
                    <button onClick={() => setView('testLab')} className="bento-card text-left p-4 tap-scale hover:shadow-card">
                        <div className="w-11 h-11 rounded-2xl bg-[#ece9ff] flex items-center justify-center mb-3 overflow-hidden">
                            <img src="pic/new_assets/icon_thinking.jpg" alt="模拟考试" className="w-full h-full object-cover" />
                        </div>
                        <p className="text-lg font-black text-[var(--text-main)]">模拟考试</p>
                        <p className="text-[11px] font-bold text-[var(--text-soft)] uppercase tracking-wide">听拼句连</p>
                    </button>

                    <button onClick={() => setView('customPlanManager')} className="bento-card text-left p-4 tap-scale hover:shadow-card">
                        <div className="w-11 h-11 rounded-2xl bg-[#eef3ff] flex items-center justify-center mb-3 overflow-hidden">
                            <img src="pic/new_assets/icon_vocabulary.jpg" alt="专项训练计划" className="w-full h-full object-cover" />
                        </div>
                        <p className="text-lg font-black text-[var(--text-main)]">专项训练计划</p>
                        <p className="text-[11px] font-bold text-[var(--text-soft)] uppercase tracking-wide">Smart Plan</p>
                    </button>

                    <button onClick={() => setView('errorBook')} className="bento-card text-left p-4 tap-scale hover:shadow-card">
                        <div className="w-11 h-11 rounded-2xl bg-[#fff1ef] flex items-center justify-center mb-3 overflow-hidden">
                            <img src="pic/new_assets/icon_homework.jpg" alt="错题本" className="w-full h-full object-cover" />
                        </div>
                        <p className="text-lg font-black text-[var(--text-main)]">错题本</p>
                        <p className="text-[11px] font-bold text-[var(--text-soft)] uppercase tracking-wide">{stats.errorBookSize} 条待复习</p>
                    </button>

                    <button onClick={() => setView('badges')} className="bento-card text-left p-4 tap-scale hover:shadow-card">
                        <div className="w-11 h-11 rounded-2xl bg-[#fff7e5] flex items-center justify-center mb-3 overflow-hidden">
                            <img src="pic/new_assets/icon_star.jpg" alt="徽章" className="w-full h-full object-cover" />
                        </div>
                        <p className="text-lg font-black text-[var(--text-main)]">徽章收藏</p>
                        <p className="text-[11px] font-bold text-[var(--text-soft)] uppercase tracking-wide">{unlockedBadges} 枚已解锁</p>
                    </button>
                </section>

                <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <button onClick={() => setView('gallery')} className="bento-card text-left tap-scale hover:shadow-card">
                        <div className="flex items-start gap-3">
                            <div className="w-14 h-14 rounded-2xl bg-[#fff3e1] border border-[#ffd9a8] flex items-center justify-center overflow-hidden">
                                <img src="pic/new_assets/icon_success.jpg" alt="画廊" className="w-full h-full object-cover" />
                            </div>
                            <div className="flex-1">
                                <p className="text-xs font-black text-[#d98711] uppercase tracking-widest">More Stories</p>
                                <p className="text-2xl font-black text-[var(--text-main)] leading-tight mt-1">故事与奖励画廊</p>
                                <p className="text-sm font-bold text-[var(--text-muted)] mt-2">已解锁 {unlockedRewards} 张奖励图</p>
                            </div>
                            <i className="fa-solid fa-arrow-right text-[var(--accent-primary)] mt-1"></i>
                        </div>
                    </button>

                    <button onClick={() => setView('selectVocab')} className="bento-card text-left tap-scale hover:shadow-card">
                        <div className="flex items-start gap-3">
                            <div className="w-14 h-14 rounded-2xl bg-[#e9fbf6] border border-[#c7f1e2] flex items-center justify-center overflow-hidden">
                                <img src="pic/new_assets/icon_matching.jpg" alt="单词" className="w-full h-full object-cover" />
                            </div>
                            <div className="flex-1">
                                <p className="text-xs font-black text-[#0ea97d] uppercase tracking-widest">Kids Practice</p>
                                <p className="text-2xl font-black text-[var(--text-main)] leading-tight mt-1">单词闯关与跟读练习</p>
                                <p className="text-sm font-bold text-[var(--text-muted)] mt-2">听说读写全流程训练</p>
                            </div>
                            <i className="fa-solid fa-arrow-right text-[var(--accent-primary)] mt-1"></i>
                        </div>
                    </button>
                </section>
            </div >
        );
    };

    // 选择词库页面 (2级导航: 系列 -> 单元)
    const renderSelectVocab = () => {
        // Map series to mascot images
        const seriesList = window.COURSE_CATALOG || [];
        const seriesImages = {
            '核心考点': 'series_grammar',
            '高频词汇': 'series_vocabulary',
            '小学必背单词': 'series_primary',
            '六年级下册': 'series_textbook'
        };
        const getSeriesImage = (series, index) => {
            const imageName = seriesImages[series?.name] || ['series_grammar', 'series_vocabulary', 'series_primary', 'series_textbook'][index % 4];
            return `pic/new_assets/badges/${imageName}.png`;
        };

        // Level 1: 系列选择 (Series Selection)
        if (!selectedSeries) {
            const totalUnits = seriesList.reduce((sum, item) => {
                const units = getVocabulariesBySeries(item.dataKey || '').length;
                return sum + units;
            }, 0);
            const totalWords = seriesList.reduce((sum, item) => {
                const units = getVocabulariesBySeries(item.dataKey || '');
                return sum + units.reduce((uSum, unit) => uSum + (unit.wordCount || 0), 0);
            }, 0);

            return (
                <div className="p-4 md:p-7 max-w-4xl mx-auto animate-fade-in">
                    <header className="flex items-center gap-4 mb-5">
                        <button
                            onClick={() => setView('home')}
                            className="w-12 h-12 bg-white rounded-2xl border-2 border-[var(--border-soft)] shadow-soft flex items-center justify-center tap-scale group"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="text-[var(--accent-primary)] group-hover:-translate-x-1 transition-transform">
                                <path d="M19 12H5"></path>
                                <path d="M12 19l-7-7 7-7"></path>
                            </svg>
                        </button>
                        <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center shadow-soft border-2 border-[var(--border-soft)] overflow-hidden">
                            <img src={currentMascot} alt="Mascot" className="w-full h-full object-cover" />
                        </div>
                        <div>
                            <h1 className="text-2xl md:text-3xl font-black text-[var(--text-main)]">学习路线选择</h1>
                            <p className="text-xs md:text-sm font-black text-[var(--text-soft)] uppercase tracking-[0.16em]">Pick A Learning Journey</p>
                        </div>
                    </header>

                    <section className="bento-card mb-5">
                        <div className="grid grid-cols-3 gap-3 text-center">
                            <div className="rounded-2xl bg-[#eef3ff] border border-[#d5defd] py-3">
                                <p className="text-[10px] font-black text-[#5f7bff] uppercase tracking-widest">系列</p>
                                <p className="text-2xl font-black text-[#4a65db] mt-1">{seriesList.length}</p>
                            </div>
                            <div className="rounded-2xl bg-[#e9fbf6] border border-[#c8f2e4] py-3">
                                <p className="text-[10px] font-black text-[#0aa97d] uppercase tracking-widest">单元</p>
                                <p className="text-2xl font-black text-[#089e73] mt-1">{totalUnits}</p>
                            </div>
                            <div className="rounded-2xl bg-[#fff4e5] border border-[#ffdcb5] py-3">
                                <p className="text-[10px] font-black text-[#dd8f1b] uppercase tracking-widest">词汇量</p>
                                <p className="text-2xl font-black text-[#cf7d00] mt-1">{totalWords}</p>
                            </div>
                        </div>
                    </section>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {seriesList.map((series, index) => (
                            <button
                                key={series.id}
                                onClick={() => startMixedSeriesCheckIn(series)}
                                className="bento-card group p-0 overflow-hidden flex flex-col text-left tap-scale hover:shadow-card"
                            >
                                <div className="px-4 pt-4 pb-2 bg-gradient-to-br from-[#f5f8ff] to-[#eef3ff] border-b border-[#dce4ff]">
                                    <div className="flex items-start justify-between gap-3">
                                        <div>
                                            <h3 className="text-2xl font-black text-[var(--text-main)] leading-tight">{series.name}</h3>
                                            <div className="flex flex-wrap gap-1.5 mt-1.5">
                                                {(series.tags || []).slice(0, 3).map((tag) => (
                                                    <span key={tag} className="px-2 py-0.5 rounded-md bg-white text-[#5670d9] text-[10px] font-black uppercase tracking-wide border border-[#d3defd]">
                                                        {tag}
                                                    </span>
                                                ))}
                                            </div>
                                        </div>
                                        <div className="w-12 h-12 rounded-2xl bg-white border border-[#d3defd] overflow-hidden">
                                            <img src={getSeriesImage(series, index)} alt={series.name} className="w-full h-full object-cover" />
                                        </div>
                                    </div>
                                </div>
                                <div className="px-4 py-4">
                                    <p className="text-sm font-bold text-[var(--text-muted)] leading-relaxed min-h-[44px]">
                                        {series.description || '选择本系列，开始闯关学习。'}
                                    </p>
                                    <div className="mt-3 flex items-center justify-between">
                                        <span className="text-xs font-black text-[var(--accent-primary)] uppercase tracking-wide">开始</span>
                                        <i className="fa-solid fa-arrow-right text-[var(--accent-primary)] group-hover:translate-x-1 transition-transform"></i>
                                    </div>
                                </div>
                            </button>
                        ))}
                    </div>
                </div>
            );
        }

        // Level 2: 单元列表 (Unit Selection)
        const vocabs = getVocabulariesBySeries(selectedSeries.dataKey);
        const seriesWordTotal = vocabs.reduce((sum, item) => sum + (item.wordCount || 0), 0);

        return (
            <div className="p-4 md:p-7 max-w-4xl mx-auto animate-fade-in">
                <header className="flex items-center gap-4 mb-5">
                    <button
                        onClick={() => setSelectedSeries(null)}
                        className="w-12 h-12 bg-white rounded-2xl border-2 border-[var(--border-soft)] shadow-soft flex items-center justify-center tap-scale group"
                    >
                        <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="text-[var(--accent-primary)] group-hover:-translate-x-1 transition-transform">
                            <path d="M19 12H5"></path>
                            <path d="M12 19l-7-7 7-7"></path>
                        </svg>
                    </button>
                    <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center shadow-soft border-2 border-[var(--border-soft)] overflow-hidden">
                        <img src={currentMascot} alt="Mascot" className="w-full h-full object-cover" />
                    </div>
                    <div>
                        <h1 className="text-2xl md:text-3xl font-black text-[var(--text-main)]">{selectedSeries.name}</h1>
                        <p className="text-xs md:text-sm font-black text-[var(--text-soft)] uppercase tracking-[0.16em]">Choose Unit To Start</p>
                    </div>
                </header>

                <section className="bento-card mb-5 bg-gradient-to-br from-[#f7f9ff] to-[#edf2ff]">
                    <div className="flex items-center justify-between gap-3">
                        <div>
                            <p className="text-xs font-black text-[#5f7bff] uppercase tracking-widest">Learning Track</p>
                            <h2 className="text-2xl md:text-3xl font-black text-[var(--text-main)]">{selectedSeries.name}</h2>
                        </div>
                        <div className="shrink-0 flex items-center gap-2">
                            <div className="w-12 h-12 rounded-2xl bg-white border border-[#d3defd] text-[#4f6af0] flex items-center justify-center">
                                <i className={`fa-solid ${seriesIcon(selectedSeries, 0)} text-xl`}></i>
                            </div>
                            <div className="px-3 py-2 rounded-2xl bg-white border border-[#d3defd] text-right">
                                <p className="text-[10px] font-black uppercase tracking-wider text-[#5f7bff]">总词汇</p>
                                <p className="text-lg font-black leading-none text-[#4a65db]">{seriesWordTotal}</p>
                            </div>
                        </div>
                    </div>
                </section>

                <div className="space-y-3.5">
                    {vocabs.length === 0 ? (
                        <div className="bento-card text-center py-14">
                            <i className="fa-solid fa-inbox text-4xl text-[var(--text-soft)] mb-3"></i>
                            <p className="text-lg font-black text-[var(--text-main)]">该系列暂无课程内容</p>
                            <p className="text-sm font-bold text-[var(--text-muted)] mt-1">稍后再来看看，或先体验其他系列。</p>
                        </div>
                    ) : (
                        vocabs.map((vocab, idx) => {
                            const progress = window.ProgressService.getData().vocabularies[vocab.id];
                            const mastered = progress ? Object.values(progress.wordProgress).filter((p) => p.mastered).length : 0;
                            const percent = vocab.wordCount > 0 ? Math.round((mastered / vocab.wordCount) * 100) : 0;
                            const badgeTone = percent >= 90
                                ? { bg: '#e9fbf6', text: '#099e72' }
                                : percent >= 50
                                    ? { bg: '#eef3ff', text: '#4a65db' }
                                    : { bg: '#fff4e8', text: '#d98711' };

                            return (
                                <button
                                    key={vocab.id}
                                    onClick={() => handleStartCheckIn(vocab)}
                                    className="bento-card w-full text-left group tap-scale hover:shadow-card"
                                >
                                    <div className="flex items-start justify-between gap-3">
                                        <div>
                                            <p className="text-[10px] font-black text-[var(--text-soft)] uppercase tracking-widest">Unit {idx + 1}</p>
                                            <h3 className="text-xl md:text-2xl font-black text-[var(--text-main)] group-hover:text-[var(--accent-primary)] transition-colors">
                                                {vocab.name}
                                            </h3>
                                            <p className="text-xs font-bold text-[var(--text-muted)] mt-1">
                                                {mastered}/{vocab.wordCount} 已掌握
                                            </p>
                                        </div>
                                        <span
                                            className="px-3 py-1 rounded-xl text-sm font-black"
                                            style={{ background: badgeTone.bg, color: badgeTone.text }}
                                        >
                                            {percent}%
                                        </span>
                                    </div>

                                    <div className="mt-3 relative h-3.5 rounded-full overflow-hidden border border-[var(--border-soft)] bg-[#f5f7ff]">
                                        <div
                                            className="h-full rounded-full transition-all duration-700"
                                            style={{
                                                width: `${percent}%`,
                                                background: percent >= 100
                                                    ? 'linear-gradient(90deg, #2ecfa2 0%, #18b98b 100%)'
                                                    : 'linear-gradient(90deg, #5f7bff 0%, #8f9dff 100%)'
                                            }}
                                        />
                                    </div>

                                    <div className="mt-3 flex items-center justify-between">
                                        <span className="text-xs font-black text-[var(--accent-primary)] uppercase tracking-wide">进入练习</span>
                                        <i className="fa-solid fa-arrow-right text-[var(--accent-primary)] group-hover:translate-x-1 transition-transform"></i>
                                    </div>
                                </button>
                            );
                        })
                    )}
                </div>
            </div>
        );
    };

    // 对话练习页
    const renderDialogues = () => {
        const normalizeSemesterSuffix = (raw) => {
            const text = String(raw || '').trim();
            if (!text) return '';
            if (text.includes('上')) return '上册';
            if (text.includes('下')) return '下册';
            if (text.includes('册')) return text;
            return `${text}册`;
        };

        const mergeGradeAndSemester = (gradeRaw, semesterRaw) => {
            const grade = String(gradeRaw || '').trim();
            const semester = normalizeSemesterSuffix(semesterRaw);
            if (!grade && !semester) return '未分年级';
            if (!semester) return grade || '未分年级';
            if (!grade) return semester;
            if (grade.includes(semester)) return grade;
            if (grade.includes('上册') || grade.includes('下册')) return grade;
            if (/上$/.test(grade)) return `${grade.slice(0, -1)}上册`;
            if (/下$/.test(grade)) return `${grade.slice(0, -1)}下册`;
            return `${grade}${semester}`;
        };

        const dialogues = (window.DIALOGUE_LIBRARY || [])
            .filter((item) => item && item.id && Array.isArray(item.lines) && item.lines.length > 0)
            .map((item) => ({
                ...item,
                gradeLabel: mergeGradeAndSemester(item.grade || item.category, item.semester),
                semesterLabel: normalizeSemesterSuffix(item.semester) || '未分册次',
                unitLabel: item.unit || '未分单元',
                lessonLabel: item.lesson || item.title || '未分课次'
            }));
        const dialogueStats = window.ProgressService.getDialogueStats();
        const dialogueHistory = window.ProgressService.getDialogueHistory(6);
        const allBadges = window.ProgressService.getBadges() || [];
        const badgeDefinitions = window.BADGE_DEFINITIONS || {};
        const configuredDialogueBadgeIds = Object.keys(badgeDefinitions).filter((id) => {
            const def = badgeDefinitions[id];
            return def && def.category === 'dialogue';
        });
        const dialogueBadgeIds = configuredDialogueBadgeIds.length > 0
            ? configuredDialogueBadgeIds
            : ['dialogue_50', 'actor'];
        const dialogueBadgeCount = allBadges.filter((badge) => dialogueBadgeIds.includes(badge.id)).length;
        const galleryRewardCount = window.ProgressService.getUnlockedRewards().length;

        const formatHistoryTime = (iso) => {
            if (!iso) return '';
            const date = new Date(iso);
            const month = date.getMonth() + 1;
            const day = date.getDate();
            const hour = String(date.getHours()).padStart(2, '0');
            const minute = String(date.getMinutes()).padStart(2, '0');
            return `${month}/${day} ${hour}:${minute}`;
        };

        const goBackFromDialogues = () => {
            if (selectedDialogue) {
                setSelectedDialogue(null);
                return;
            }
            if (selectedDialogueUnitKey) {
                setSelectedDialogueUnitKey(null);
                return;
            }
            if (selectedDialogueGrade) {
                setSelectedDialogueGrade(null);
                return;
            }
            setView('home');
        };

        if (selectedDialogue) {
            return (
                <DialoguePractice
                    dialogue={selectedDialogue}
                    onComplete={() => setSelectedDialogue(null)}
                    onExit={() => setSelectedDialogue(null)}
                    onOpenBadges={() => setView('badges')}
                    onOpenGallery={() => setView('gallery')}
                />
            );
        }

        const gradeOptions = Array.from(new Set(dialogues.map(d => d.gradeLabel)));
        const getNum = (txt) => {
            const m = String(txt || '').match(/\d+/);
            return m ? parseInt(m[0], 10) : 999;
        };
        const semesterRank = (label) => {
            if (String(label || '').includes('上')) return 0;
            if (String(label || '').includes('下')) return 1;
            return 2;
        };

        const gradeDialogues = dialogues.filter((d) => d.gradeLabel === selectedDialogueGrade);
        const unitMap = new Map();
        gradeDialogues.forEach((dialogue) => {
            const unitKey = `${dialogue.semesterLabel}__${dialogue.unitLabel}`;
            if (!unitMap.has(unitKey)) {
                unitMap.set(unitKey, {
                    key: unitKey,
                    semesterLabel: dialogue.semesterLabel,
                    unitLabel: dialogue.unitLabel,
                    dialogues: []
                });
            }
            unitMap.get(unitKey).dialogues.push(dialogue);
        });

        const unitOptions = Array.from(unitMap.values()).sort((a, b) => {
            const semDiff = semesterRank(a.semesterLabel) - semesterRank(b.semesterLabel);
            if (semDiff !== 0) return semDiff;
            return getNum(a.unitLabel) - getNum(b.unitLabel);
        });

        const selectedUnit = unitOptions.find((unit) => unit.key === selectedDialogueUnitKey) || null;
        const unitDialogues = selectedUnit
            ? [...selectedUnit.dialogues].sort((a, b) => {
                const lessonDiff = getNum(a.lessonLabel) - getNum(b.lessonLabel);
                if (lessonDiff !== 0) return lessonDiff;
                return String(a.title || '').localeCompare(String(b.title || ''), 'zh-Hans-CN');
            })
            : [];

        let breadcrumb = '选择年级';
        if (selectedDialogueGrade && !selectedDialogueUnitKey) breadcrumb = `${selectedDialogueGrade} · 选择单元`;
        if (selectedDialogueGrade && selectedDialogueUnitKey) {
            const unitLabel = selectedUnit ? selectedUnit.unitLabel : '单元';
            breadcrumb = `${selectedDialogueGrade} · ${unitLabel} · 选择对话`;
        }

        return (
            <div className="p-4 md:p-7 max-w-4xl mx-auto animate-fade-in">
                <header className="flex items-center gap-4 mb-5">
                    <button
                        onClick={goBackFromDialogues}
                        className="w-12 h-12 bg-white rounded-2xl border-2 border-[var(--border-soft)] shadow-soft flex items-center justify-center tap-scale group"
                    >
                        <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="text-[var(--accent-primary)] group-hover:-translate-x-1 transition-transform">
                            <path d="M19 12H5"></path>
                            <path d="M12 19l-7-7 7-7"></path>
                        </svg>
                    </button>
                    <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center shadow-soft border-2 border-[var(--border-soft)] overflow-hidden">
                        <img src={currentMascot} alt="Mascot" className="w-full h-full object-cover" />
                    </div>
                    <div>
                        <h1 className="text-2xl md:text-3xl font-black text-[var(--text-main)]">对话练习</h1>
                        <p className="text-xs md:text-sm font-black text-[var(--text-soft)] uppercase tracking-[0.16em]">{breadcrumb}</p>
                    </div>
                </header>

                <section className="bento-card mb-5 bg-gradient-to-br from-[#f6f9ff] to-[#edf3ff]">
                    <div className="flex items-center justify-between gap-3">
                        <div>
                            <p className="text-xs font-black text-[#5f7bff] uppercase tracking-widest">Role Play Studio</p>
                            <h2 className="text-2xl md:text-3xl font-black text-[var(--text-main)]">沉浸式口语练习</h2>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="w-12 h-12 rounded-2xl bg-white border border-[#d4dffd] text-[#4f6af0] flex items-center justify-center">
                                <i className="fa-solid fa-comments text-xl"></i>
                            </div>
                            <div className="px-3 py-2 rounded-2xl bg-white border border-[#d4dffd] text-right">
                                <p className="text-[10px] font-black uppercase tracking-wider text-[#5f7bff]">总对话</p>
                                <p className="text-lg font-black leading-none text-[#4a65db]">{dialogues.length}</p>
                            </div>
                        </div>
                    </div>
                </section>

                <section className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
                    <div className="bento-card text-center py-4 border-[#c9f1e3]">
                        <p className="text-[10px] font-black text-[#08a579] uppercase tracking-widest">完成次数</p>
                        <p className="text-2xl font-black text-[#089f73] mt-1">{dialogueStats.totalCompleted}</p>
                    </div>
                    <div className="bento-card text-center py-4 border-[#d2defd]">
                        <p className="text-[10px] font-black text-[#4a65db] uppercase tracking-widest">语音通过</p>
                        <p className="text-2xl font-black text-[#4a65db] mt-1">{dialogueStats.totalCorrect}</p>
                    </div>
                    <button onClick={() => setView('badges')} className="bento-card text-center py-4 border-[#eadcff] tap-scale hover:shadow-card">
                        <p className="text-[10px] font-black text-[#8448d9] uppercase tracking-widest">对话荣誉</p>
                        <p className="text-2xl font-black text-[#8448d9] mt-1">{dialogueBadgeCount}</p>
                    </button>
                    <button onClick={() => setView('gallery')} className="bento-card text-center py-4 border-[#ffe6bf] tap-scale hover:shadow-card">
                        <p className="text-[10px] font-black text-[#cd7f08] uppercase tracking-widest">奖励画廊</p>
                        <p className="text-2xl font-black text-[#cd7f08] mt-1">{galleryRewardCount}</p>
                    </button>
                </section>

                {dialogueHistory.length > 0 && (
                    <section className="mb-3 flex justify-end">
                        <button
                            onClick={() => setShowDialogueHistory((prev) => !prev)}
                            className="px-4 py-2 rounded-2xl bg-white border-2 border-[#d4dffd] text-[#4a65db] font-black text-sm tap-scale"
                        >
                            <i className={`fa-solid ${showDialogueHistory ? 'fa-eye-slash' : 'fa-eye'} mr-1.5`}></i>
                            {showDialogueHistory ? '收起最近记录' : `查看最近记录（${dialogueHistory.length}）`}
                        </button>
                    </section>
                )}

                {dialogues.length === 0 ? (
                    <section className="bento-card py-14 text-center">
                        <i className="fa-solid fa-comment text-4xl text-[var(--text-soft)] mb-3"></i>
                        <p className="text-xl font-black text-[var(--text-main)]">暂时没有对话内容</p>
                        <p className="text-sm font-bold text-[var(--text-muted)] mt-1">请先在 `data/dialogues` 中添加对话数据。</p>
                    </section>
                ) : !selectedDialogueGrade ? (
                    <section className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {gradeOptions.map((grade, idx) => (
                            <button
                                key={grade}
                                onClick={() => {
                                    setSelectedDialogueGrade(grade);
                                    setSelectedDialogueUnitKey(null);
                                }}
                                className="bento-card group text-left tap-scale hover:shadow-card"
                            >
                                <p className="text-[10px] font-black text-[var(--text-soft)] uppercase tracking-widest">Grade {idx + 1}</p>
                                <div className="mt-1 flex items-center justify-between">
                                    <h3 className="text-2xl font-black text-[var(--text-main)] group-hover:text-[var(--accent-primary)] transition-colors">{grade}</h3>
                                    <i className="fa-solid fa-arrow-right text-[var(--accent-primary)] group-hover:translate-x-1 transition-transform"></i>
                                </div>
                            </button>
                        ))}
                    </section>
                ) : !selectedDialogueUnitKey ? (
                    <section className="space-y-3">
                        {unitOptions.map((unitItem, idx) => (
                            <button
                                key={unitItem.key}
                                onClick={() => setSelectedDialogueUnitKey(unitItem.key)}
                                className="bento-card group w-full text-left tap-scale hover:shadow-card"
                            >
                                <div className="flex items-start justify-between gap-3">
                                    <div>
                                        <p className="text-[10px] font-black text-[var(--text-soft)] uppercase tracking-widest">Unit {idx + 1}</p>
                                        <h3 className="text-xl md:text-2xl font-black text-[var(--text-main)] group-hover:text-[var(--accent-primary)] transition-colors">{unitItem.unitLabel}</h3>
                                        <p className="text-sm font-bold text-[var(--text-muted)] mt-1">{unitItem.semesterLabel}</p>
                                    </div>
                                    <span className="px-3 py-1 rounded-xl bg-[#eef3ff] text-[#4a65db] text-sm font-black">
                                        {unitItem.dialogues.length} 段
                                    </span>
                                </div>
                            </button>
                        ))}
                    </section>
                ) : (
                    <section className="space-y-3">
                        {unitDialogues.map((dialogue) => {
                            const pathLabel = [dialogue.lessonLabel, dialogue.scene]
                                .filter((value, index, arr) => value && arr.indexOf(value) === index)
                                .join(' · ');
                            const completedCount = (dialogueStats.byDialogue && dialogueStats.byDialogue[dialogue.id])
                                ? dialogueStats.byDialogue[dialogue.id].count || 0
                                : 0;
                            return (
                                <button
                                    key={dialogue.id}
                                    onClick={() => setSelectedDialogue(dialogue)}
                                    className="bento-card group w-full text-left tap-scale hover:shadow-card"
                                >
                                    <div className="flex items-start justify-between gap-3">
                                        <div>
                                            <h3 className="text-xl md:text-2xl font-black text-[var(--text-main)] group-hover:text-[var(--accent-primary)] transition-colors">
                                                {pathLabel || dialogue.lessonLabel}
                                            </h3>
                                            <p className="text-sm font-bold text-[var(--text-muted)] mt-1">
                                                {dialogue.scene ? `${dialogue.scene} · ${dialogue.title}` : dialogue.title}
                                            </p>
                                        </div>
                                        <i className="fa-solid fa-arrow-right text-[var(--accent-primary)] group-hover:translate-x-1 transition-transform"></i>
                                    </div>
                                    <div className="mt-3 flex flex-wrap items-center gap-2">
                                        <span className="px-3 py-1 rounded-xl bg-[#eef3ff] text-[#4a65db] text-xs font-black">{dialogue.roles.length} 角色</span>
                                        <span className="px-3 py-1 rounded-xl bg-[#e9fbf6] text-[#089f73] text-xs font-black">{dialogue.lines.length} 句台词</span>
                                        {completedCount > 0 && (
                                            <span className="px-3 py-1 rounded-xl bg-[#fff3e5] text-[#cf7d00] text-xs font-black">已练 {completedCount} 次</span>
                                        )}
                                    </div>
                                </button>
                            );
                        })}
                    </section>
                )}

                {dialogueHistory.length > 0 && showDialogueHistory && (
                    <section className="bento-card mt-4">
                        <div className="flex items-center justify-between mb-3">
                            <h2 className="text-sm font-black text-[var(--text-main)] uppercase tracking-widest">最近记录</h2>
                            <span className="text-xs font-bold text-[var(--text-muted)]">最新 {dialogueHistory.length} 条</span>
                        </div>
                        <div className="space-y-2">
                            {dialogueHistory.map((record) => (
                                <div key={record.id} className="px-3 py-2 rounded-xl bg-[#f6f8ff] border border-[#dde5ff]">
                                    <div className="flex items-center justify-between gap-2">
                                        <p className="text-sm font-black text-[var(--text-main)] line-clamp-1">{record.dialogueTitle}</p>
                                        <span className="text-[10px] font-black text-[var(--text-muted)]">{formatHistoryTime(record.completedAt)}</span>
                                    </div>
                                    <p className="text-xs font-bold text-[var(--text-muted)] mt-1">正确 {record.correct} · 重试 {record.retry}</p>
                                </div>
                            ))}
                        </div>
                    </section>
                )}
            </div>
        );
    };

    const renderErrorBook = () => {
        const activeErrors = window.ProgressService.getActiveErrors()
            .slice()
            .sort((a, b) => new Date(b.lastError || 0) - new Date(a.lastError || 0));
        const reviewCandidates = buildErrorBookReviewWords(999, { all: true });
        const reviewWords = buildErrorBookReviewWords(getDebugAwareCount(10));
        const canStartReview = reviewCandidates.length >= ERROR_BOOK_MIN_PRACTICE_COUNT;
        const totalErrorCount = activeErrors.reduce((sum, item) => sum + (item.errorCount || 0), 0);
        const totalResolvedProgress = activeErrors.reduce((sum, item) => sum + Math.min(item.consecutiveCorrect || 0, 3), 0);

        const formatTime = (iso) => {
            if (!iso) return '-';
            const date = new Date(iso);
            const month = date.getMonth() + 1;
            const day = date.getDate();
            const hour = String(date.getHours()).padStart(2, '0');
            const minute = String(date.getMinutes()).padStart(2, '0');
            return `${month}/${day} ${hour}:${minute}`;
        };

        const getResolvedMeta = (error) => {
            const vocab = getVocabularyMetaById(error.vocabularyId);
            const sourceWord = vocab && vocab.words.find((w) => w.id === error.wordId);
            return {
                vocabName: vocab ? vocab.name : (error.vocabularyId || '未知词库'),
                word: sourceWord ? sourceWord.word : (error.word || error.wordId || 'unknown'),
                translation: sourceWord ? sourceWord.translation : ''
            };
        };

        return (
            <div className="p-4 md:p-7 max-w-4xl mx-auto animate-fade-in">
                <header className="flex items-center gap-4 mb-5">
                    <button
                        onClick={() => setView('home')}
                        className="w-12 h-12 bg-white rounded-2xl border-2 border-[var(--border-soft)] shadow-soft flex items-center justify-center tap-scale group"
                    >
                        <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="text-[var(--accent-primary)] group-hover:-translate-x-1 transition-transform">
                            <path d="M19 12H5"></path>
                            <path d="M12 19l-7-7 7-7"></path>
                        </svg>
                    </button>
                    <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center shadow-soft border-2 border-[var(--border-soft)] overflow-hidden">
                        <img src={currentMascot} alt="Mascot" className="w-full h-full object-cover" />
                    </div>
                    <div>
                        <h1 className="text-2xl md:text-3xl font-black text-[var(--text-main)]">错题复习中心</h1>
                        <p className="text-xs md:text-sm font-black text-[var(--text-soft)] uppercase tracking-[0.16em]">Fix Mistakes And Level Up</p>
                    </div>
                </header>

                <section className="bento-card mb-5 bg-gradient-to-br from-[#fff6f6] to-[#fff0f0]">
                    <div className="flex items-center justify-between gap-3">
                        <div>
                            <p className="text-xs font-black text-[#ea5d53] uppercase tracking-widest">Review Lab</p>
                            <p className="text-2xl md:text-3xl font-black text-[var(--text-main)]">把错题变成强项</p>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="w-12 h-12 rounded-2xl bg-white border border-[#ffd3d1] text-[#ea5d53] flex items-center justify-center">
                                <i className="fa-solid fa-triangle-exclamation text-xl"></i>
                            </div>
                            <div className="px-3 py-2 rounded-2xl bg-white border border-[#ffd3d1] text-right">
                                <p className="text-[10px] font-black uppercase tracking-widest text-[#ea5d53]">待复习</p>
                                <p className="text-lg font-black leading-none text-[#cf4a41]">{activeErrors.length}</p>
                            </div>
                        </div>
                    </div>
                </section>

                <section className="grid grid-cols-3 gap-3 mb-4">
                    <div className="bento-card py-4 text-center border-[#ffd9d8]">
                        <p className="text-[10px] font-black text-[#ea5d53] uppercase tracking-widest">当前错题</p>
                        <p className="text-2xl font-black text-[#ea5d53] mt-1">{activeErrors.length}</p>
                    </div>
                    <div className="bento-card py-4 text-center border-[#d4e0fd]">
                        <p className="text-[10px] font-black text-[#4a65db] uppercase tracking-widest">累计错误</p>
                        <p className="text-2xl font-black text-[#4a65db] mt-1">{totalErrorCount}</p>
                    </div>
                    <div className="bento-card py-4 text-center border-[#c8f1e4]">
                        <p className="text-[10px] font-black text-[#089f73] uppercase tracking-widest">连对进度</p>
                        <p className="text-2xl font-black text-[#089f73] mt-1">{totalResolvedProgress}</p>
                    </div>
                </section>

                <button
                    onClick={handleStartErrorBookPractice}
                    disabled={!canStartReview}
                    className="btn-playful w-full py-4 mb-5 disabled:opacity-50 disabled:pointer-events-none"
                >
                    {canStartReview
                        ? `开始错题复习（${reviewWords.length} 题）`
                        : `至少 ${ERROR_BOOK_MIN_PRACTICE_COUNT} 题可开启（当前 ${reviewCandidates.length}）`}
                </button>

                {activeErrors.length === 0 ? (
                    <section className="bento-card py-14 text-center">
                        <div className="w-20 h-20 rounded-[28px] bg-[#e9fbf6] border border-[#c8f2e4] mx-auto flex items-center justify-center mb-4">
                            <i className="fa-solid fa-circle-check text-4xl text-[#089f73]"></i>
                        </div>
                        <p className="text-2xl font-black text-[var(--text-main)]">错题本已清空</p>
                        <p className="text-sm font-bold text-[var(--text-muted)] mt-2">继续保持，答错的新题会自动进入错题本。</p>
                    </section>
                ) : (
                    <section className="space-y-3">
                        {activeErrors.map((error) => {
                            const meta = getResolvedMeta(error);
                            const progress = Math.min(error.consecutiveCorrect || 0, 3);
                            const progressPercent = Math.round((progress / 3) * 100);
                            return (
                                <div key={`${error.vocabularyId}_${error.wordId}`} className="bento-card border-[#e8edff]">
                                    <div className="flex items-start justify-between gap-3">
                                        <div>
                                            <h3 className="text-xl md:text-2xl font-black text-[var(--text-main)]">{meta.word}</h3>
                                            <p className="text-sm font-bold text-[var(--text-muted)] mt-0.5">{meta.translation || '暂无中文释义'}</p>
                                            <p className="text-[11px] font-black text-[var(--text-soft)] mt-1">{meta.vocabName}</p>
                                        </div>
                                        <div className="text-right">
                                            <span className="px-2.5 py-1 rounded-lg bg-[#fff1ef] text-[#ea5d53] text-[10px] font-black">
                                                错误 {error.errorCount || 1}
                                            </span>
                                            <p className="text-[10px] font-bold text-[var(--text-muted)] mt-2">最近: {formatTime(error.lastError)}</p>
                                        </div>
                                    </div>
                                    <div className="mt-3">
                                        <div className="flex justify-between items-center mb-1">
                                            <span className="text-[10px] font-black text-[#089f73] uppercase tracking-widest">清除进度</span>
                                            <span className="text-[10px] font-black text-[#089f73]">{progress}/3</span>
                                        </div>
                                        <div className="relative h-3 rounded-full overflow-hidden border border-[#c8f2e4] bg-[#f0faf7]">
                                            <div
                                                className="h-full rounded-full transition-all duration-500"
                                                style={{
                                                    width: `${progressPercent}%`,
                                                    background: 'linear-gradient(90deg, #2ecfa2 0%, #18b98b 100%)'
                                                }}
                                            />
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </section>
                )}
            </div>
        );
    };

    // 设置页面导航处理
    const handleNavigate = (target) => {
        setView(target);
    };

    // 路由
    const renderContent = () => {
        switch (view) {
            case 'home': return renderHome();
            case 'selectVocab': return renderSelectVocab();
            case 'customPlanManager':
                return (
                    <CustomPlanManager
                        onBack={() => setView('home')}
                        onStartPlan={handleStartPlan}
                        onNotify={showAppNotice}
                        currentMascot={currentMascot}
                    />
                );
            case 'testLab':
                return (
                    <TestLab
                        onBack={() => setView('home')}
                        currentMascot={currentMascot}
                    />
                );
            case 'checkIn':
                return (
                    <BatchCheckIn
                        vocabulary={selectedVocab}
                        vocabularyId={selectedVocab.id}
                        words={selectedVocab.selectedWords}
                        onComplete={() => setView(checkInReturnView)}
                        onExit={() => setView(checkInReturnView)}
                    />
                );
            case 'settings':
                return <SettingsPage onBack={() => setView('home')} onNavigate={handleNavigate} />;
            case 'badges':
                return <BadgeGallery earnedBadges={window.ProgressService.getBadges()} onBack={() => setView('home')} />;
            case 'dialogues':
                return renderDialogues();
            case 'gallery':
                return <GalleryPage onBack={() => setView('home')} />;
            case 'errorBook':
                return renderErrorBook();
            default:
                return renderHome();
        }
    };

    const noticeTone = appNotice && (appNotice.type === 'success'
        ? {
            icon: 'fa-circle-check',
            bg: 'bg-[#e8fff5]',
            border: 'border-[#8be3bf]',
            text: 'text-[#0f8f67]'
        }
        : appNotice.type === 'warning'
            ? {
                icon: 'fa-triangle-exclamation',
                bg: 'bg-[#fff7e8]',
                border: 'border-[#ffd596]',
                text: 'text-[#9b6400]'
            }
            : {
                icon: 'fa-circle-info',
                bg: 'bg-[#eef3ff]',
                border: 'border-[#c8d7ff]',
                text: 'text-[#3a4f99]'
            });

    return (
        <div className="min-h-screen bg-[var(--bg-canvas)]">
            <div className="max-w-5xl mx-auto px-2 md:px-4">
                {renderContent()}
            </div>
            {appNotice && noticeTone && (
                <div className="fixed left-1/2 -translate-x-1/2 bottom-5 z-[1300] w-[min(92vw,460px)] pointer-events-none">
                    <div className={`rounded-2xl border-2 shadow-lg px-4 py-3 backdrop-blur-sm ${noticeTone.bg} ${noticeTone.border} ${noticeTone.text}`}>
                        <div className="flex items-center gap-2">
                            <i className={`fa-solid ${noticeTone.icon} text-base`}></i>
                            <p className="text-sm font-black leading-snug">{appNotice.message}</p>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

window.App = App;
window.ErrorBoundary = ErrorBoundary;
