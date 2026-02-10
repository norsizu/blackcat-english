// components/SettingsPage.js - 设置与管理页面 (Sophisticated Playground 风格)

function SettingsPage({ onBack, onNavigate }) {
    const [showAdmin, setShowAdmin] = React.useState(false);
    const [password, setPassword] = React.useState('');
    const [passwordError, setPasswordError] = React.useState(false);
    const [isUnlocked, setIsUnlocked] = React.useState(false);
    const [settings, setSettings] = React.useState(window.ProgressService.getSettings());
    const [stats, setStats] = React.useState(window.ProgressService.getStats());
    const [unitStatsSnapshot, setUnitStatsSnapshot] = React.useState(() => window.ProgressService.getUnitMasteryStats());
    const [expandedUnitStats, setExpandedUnitStats] = React.useState({});
    const [showUnitStats, setShowUnitStats] = React.useState(false);
    const [showSaved, setShowSaved] = React.useState(false);
    const [savedLabel, setSavedLabel] = React.useState('Settings Auto-saved ✅');
    const [showResetAllConfirm, setShowResetAllConfirm] = React.useState(false);
    const [pendingUnitReset, setPendingUnitReset] = React.useState(null);
    const savedTimeoutRef = React.useRef(null);

    // 吉祥物 (Random GIF)
    const [mascotGif] = React.useState(() => {
        const gifId = Math.floor(Math.random() * 23) + 1;
        return `pic/new_assets/${gifId < 10 ? '0' + gifId : gifId}.jpg`;
    });

    const handlePasswordSubmit = (e) => {
        e.preventDefault();
        if (window.ProgressService.verifyPassword(password)) {
            setIsUnlocked(true);
            setPasswordError(false);
        } else {
            setPasswordError(true);
            setPassword('');
        }
    };

    const showStatus = (label) => {
        setSavedLabel(label);
        setShowSaved(true);
        if (savedTimeoutRef.current) clearTimeout(savedTimeoutRef.current);
        savedTimeoutRef.current = setTimeout(() => setShowSaved(false), 2200);
    };

    const clearRuntimeSessions = (targetVocabularyId = null) => {
        try {
            const checkInKey = 'grace_checkin_session_v2';
            const examKey = 'grace_exam_session_v1';
            const dialoguePrefix = 'grace_dialogue_session_v2_';

            if (!targetVocabularyId) {
                sessionStorage.removeItem(checkInKey);
                sessionStorage.removeItem(examKey);
                for (let i = sessionStorage.length - 1; i >= 0; i--) {
                    const key = sessionStorage.key(i);
                    if (key && key.startsWith(dialoguePrefix)) {
                        sessionStorage.removeItem(key);
                    }
                }
                return;
            }

            const raw = sessionStorage.getItem(checkInKey);
            if (!raw) return;
            const parsed = JSON.parse(raw);
            if (parsed && parsed.vocabularyId === targetVocabularyId) {
                sessionStorage.removeItem(checkInKey);
            }
        } catch (e) {
            console.warn('[Settings] clear runtime session failed:', e);
        }
    };

    const handleSettingChange = (key, value) => {
        const newSettings = { ...settings, [key]: value };
        setSettings(newSettings);
        window.ProgressService.updateSettings({ [key]: value });
        showStatus('设置已保存 ✅');
    };

    const handleResetProgress = () => {
        setShowResetAllConfirm(true);
    };

    const confirmResetAllProgress = () => {
        setShowResetAllConfirm(false);
        localStorage.removeItem(window.ProgressService.STORAGE_KEY);
        window.ProgressService.initializeData();
        clearRuntimeSessions();
        setSettings(window.ProgressService.getSettings());
        setStats(window.ProgressService.getStats());
        setUnitStatsSnapshot(window.ProgressService.getUnitMasteryStats());
        setExpandedUnitStats({});
        showStatus('所有学习进度已重置 ✅');
    };

    const confirmResetUnitProgress = () => {
        if (!pendingUnitReset) return;
        const { unitId, unitName } = pendingUnitReset;
        setPendingUnitReset(null);

        if (window.ProgressService.resetVocabularyProgress(unitId)) {
            clearRuntimeSessions(unitId);
            refreshAdminStats();
            showStatus(`${unitName} 进度已重置 ✅`);
        }
    };

    const refreshAdminStats = () => {
        setStats(window.ProgressService.getStats());
        setUnitStatsSnapshot(window.ProgressService.getUnitMasteryStats());
    };

    return (
        <div className="p-6 max-w-4xl mx-auto animate-fade-in">
            {/* 顶部导航 */}
            <header className="flex items-center gap-4 mb-8">
                <button onClick={onBack}
                    className="w-12 h-12 bg-white rounded-2xl border-2 border-[var(--border-soft)] shadow-sm flex items-center justify-center tap-scale hover:bg-[var(--bg-canvas)] transition-colors group">
                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="text-[var(--accent-primary)] group-hover:-translate-x-1 transition-transform">
                        <path d="M19 12H5"></path>
                        <path d="M12 19l-7-7 7-7"></path>
                    </svg>
                </button>
                <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center shadow-sm border-2 border-[var(--border-soft)] overflow-hidden">
                    <img src={mascotGif} alt="Mascot" className="w-full h-full object-cover" />
                </div>
                <div>
                    <h1 className="text-2xl font-black text-[var(--text-main)] flex items-center gap-3">
                        设置与管理
                        {showSaved && (
                            <span className="px-3 py-1 rounded-full bg-green-100 text-green-600 text-[10px] font-black uppercase tracking-wider animate-bounce-in">
                                {savedLabel}
                            </span>
                        )}
                    </h1>
                    <p className="text-sm font-bold text-[var(--text-muted)] uppercase tracking-tight">Manage your journey 🐾</p>
                </div>
            </header>

            <div className="space-y-6">
                {/* 学习统计 - Bento 风格 */}
                <section className="grid grid-cols-2 gap-4">
                    <div className="bento-card col-span-2 bg-gradient-to-br from-white to-[#FFFAF0] border-[#FFEAA7]">
                        <div className="flex justify-between items-center mb-4">
                            <h2 className="text-xl font-black text-[var(--text-main)]">学习概览</h2>
                            <div className="w-10 h-10 rounded-2xl bg-[#FFEAA7] flex items-center justify-center">
                                <i className="fa-solid fa-chart-bar text-[#D35400]"></i>
                            </div>
                        </div>
                        <div className="grid grid-cols-4 gap-2">
                            {[
                                { val: stats.totalWordsLearned, label: '掌握词', color: 'text-[var(--accent-primary)]' },
                                { val: stats.streakDays, label: '天数', color: 'text-orange-500' },
                                { val: stats.errorBookSize, label: '错题', color: 'text-red-500' },
                                { val: stats.badgesCount, label: '徽章', color: 'text-purple-500' }
                            ].map((s, i) => (
                                <div key={i} className="text-center p-3 rounded-2xl bg-white/50 border border-white/50">
                                    <p className={`text-xl font-black ${s.color} leading-none mb-1`}>{s.val}</p>
                                    <p className="text-[10px] font-black text-[var(--text-muted)] opacity-60 uppercase">{s.label}</p>
                                </div>
                            ))}
                        </div>
                        <p className="text-[10px] font-black text-center text-[var(--text-muted)] mt-5 opacity-40 uppercase tracking-widest">
                            LAST PASS: {stats.lastCheckIn || 'NEVER'}
                        </p>
                    </div>

                    {/* 快捷入口 */}
                    <button
                        onClick={() => onNavigate('badges')}
                        className="bento-card group bg-[#E0FFF6] border-[#1DD1A1]/20 flex flex-col items-center justify-center py-8 hover:bg-white"
                    >
                        <div className="w-14 h-14 rounded-[24px] bg-white flex items-center justify-center mb-4 shadow-sm group-hover:scale-110 transition-transform">
                            <i className="fa-solid fa-award text-3xl text-[#1DD1A1]"></i>
                        </div>
                        <p className="text-lg font-black text-[#10AC84]">我的徽章</p>
                        <p className="text-[10px] font-black text-[#10AC84]/60 uppercase tracking-tighter">VIEW TROPHIES</p>
                    </button>

                    <button
                        onClick={() => onNavigate('errorBook')}
                        className="bento-card group bg-[#FFF5F5] border-[#FF7675]/20 flex flex-col items-center justify-center py-8 hover:bg-white"
                    >
                        <div className="w-14 h-14 rounded-[24px] bg-white flex items-center justify-center mb-4 shadow-sm group-hover:scale-110 transition-transform">
                            <i className="fa-solid fa-book-skull text-3xl text-[#FF7675]"></i>
                        </div>
                        <p className="text-lg font-black text-[#FF7675]">错题本</p>
                        <p className="text-[10px] font-black text-[#FF7675]/60 uppercase tracking-tighter">REVIEW ERRORS</p>
                    </button>
                </section>

                {/* 管理模式 */}
                <section className="bento-card bg-white border-[var(--border-soft)] p-8">
                    {!isUnlocked ? (
                        <div className="flex flex-col items-center py-4">
                            {!showAdmin ? (
                                <>
                                    <div className="w-20 h-20 rounded-[32px] bg-[var(--bg-canvas)] flex items-center justify-center mb-6 border-4 border-white shadow-sm">
                                        <i className="fa-solid fa-lock text-3xl text-[var(--text-muted)] opacity-50"></i>
                                    </div>
                                    <h2 className="text-xl font-black text-[var(--text-main)] mb-2">家长管理</h2>
                                    <p className="text-sm font-bold text-[var(--text-muted)] mb-8 opacity-60">点击进入家长控制模式</p>
                                    <button
                                        onClick={() => setShowAdmin(true)}
                                        className="btn-playful w-full py-4 text-sm"
                                    >
                                        进入管理模式 <i className="fa-solid fa-key ml-2"></i>
                                    </button>
                                </>
                            ) : (
                                <form onSubmit={handlePasswordSubmit} className="w-full space-y-6">
                                    <div className="text-center">
                                        <h2 className="text-xl font-black text-[var(--text-main)] mb-1">验证身份</h2>
                                        <p className="text-[10px] font-black text-[var(--text-muted)] uppercase tracking-widest opacity-60">PARENTAL CONTROL</p>
                                    </div>
                                    <div className="relative">
                                        <input
                                            type="password"
                                            value={password}
                                            onChange={(e) => setPassword(e.target.value)}
                                            placeholder="••••"
                                            className={`w-full text-center text-3xl py-6 rounded-3xl border-4 bg-[var(--bg-canvas)] ${passwordError ? 'border-red-400 animate-shake' : 'border-white'
                                                } focus:outline-none focus:border-[var(--accent-primary)] transition-all`}
                                            autoFocus
                                        />
                                        {passwordError && (
                                            <p className="absolute -bottom-6 left-0 right-0 text-red-500 text-[10px] font-black text-center uppercase tracking-widest">WRONG PASSWORD 🐾</p>
                                        )}
                                    </div>
                                    <div className="flex gap-4">
                                        <button type="button" onClick={() => setShowAdmin(false)}
                                            className="btn-tertiary flex-1 py-4 text-sm bg-white">
                                            取消
                                        </button>
                                        <button type="submit" className="btn-playful flex-1 py-4 text-sm" disabled={!password}>
                                            确认解锁
                                        </button>
                                    </div>
                                </form>
                            )}
                        </div>
                    ) : (
                        <div className="space-y-10 animate-fade-in">
                            <div className="flex justify-between items-center">
                                <div>
                                    <h2 className="text-xl font-black text-[var(--text-main)] leading-none mb-1">管理员设置</h2>
                                    <p className="text-[10px] font-black text-green-500 uppercase tracking-widest flex items-center gap-1">
                                        <i className="fa-solid fa-unlock text-[8px]"></i> AUTHENTICATED
                                    </p>
                                </div>
                                <button onClick={() => setIsUnlocked(false)} className="px-3 py-1.5 rounded-xl bg-[var(--bg-canvas)] text-[10px] font-black text-[var(--text-muted)] uppercase hover:bg-red-50 hover:text-red-500 transition-colors">
                                    LOCK OUT
                                </button>
                            </div>

                            <div className="space-y-8">
                                {[
                                    { label: '每日打卡单词数', key: 'dailyWordCount', min: 5, max: 30, color: 'bg-orange-400', unit: '词' },
                                    { label: '每日对话练习段数', key: 'dailyDialogueCount', min: 1, max: 10, color: 'bg-teal-400', unit: '段' },
                                    { label: '每词跟读次数', key: 'requiredReads', min: 1, max: 5, color: 'bg-purple-400', unit: '次' },
                                    { label: '掌握阈值（累计答对）', key: 'masteryThreshold', min: 3, max: 10, color: 'bg-green-400', unit: '次' }
                                ].map((cfg, idx) => (
                                    <div key={idx} className="space-y-4">
                                        <div className="flex justify-between items-center">
                                            <label className="text-sm font-black text-[var(--text-main)] uppercase tracking-tight">{cfg.label}</label>
                                            <span className="px-4 py-1.5 rounded-2xl bg-[var(--bg-canvas)] text-lg font-black text-[var(--text-main)] border-2 border-white shadow-sm min-w-[60px] text-center">
                                                {settings[cfg.key]}<span className="text-[10px] ml-1 opacity-50">{cfg.unit}</span>
                                            </span>
                                        </div>
                                        <input
                                            type="range"
                                            min={cfg.min}
                                            max={cfg.max}
                                            value={settings[cfg.key]}
                                            onChange={(e) => handleSettingChange(cfg.key, parseInt(e.target.value))}
                                            className={`w-full h-3 rounded-full appearance-none cursor-pointer bg-[var(--bg-canvas)] border-2 border-white`}
                                            style={{
                                                background: `linear-gradient(to right, var(--accent-primary) ${(settings[cfg.key] - cfg.min) / (cfg.max - cfg.min) * 100}%, #F1F2F6 0%)`
                                            }}
                                        />
                                    </div>
                                ))}

                                <div className="space-y-4">
                                    <label className="text-sm font-black text-[var(--text-main)] uppercase tracking-tight">修改管理密码</label>
                                    <input
                                    />
                                </div>

                                {/* 测试模式开关 */}
                                <div className="flex justify-between items-center p-4 rounded-2xl bg-blue-50 border-2 border-blue-100">
                                    <div>
                                        <h3 className="text-sm font-black text-[var(--text-main)] uppercase tracking-tight mb-1">测试模式 🛠️</h3>
                                        <p className="text-[10px] font-bold text-[var(--text-muted)]">仅需少量题目快速过流程，且不计入任何学习统计</p>
                                    </div>
                                    <button
                                        onClick={() => handleSettingChange('debugMode', !settings.debugMode)}
                                        className={`w-12 h-7 rounded-full transition-colors relative ${settings.debugMode ? 'bg-blue-500' : 'bg-gray-300'}`}
                                    >
                                        <div className={`absolute top-1 w-5 h-5 rounded-full bg-white transition-transform shadow-sm ${settings.debugMode ? 'left-6' : 'left-1'}`} />
                                    </button>
                                </div>

                                {/* 按词库重置 (Granular Reset) - Grouped by Category */}
                                <div className="space-y-4 pt-8 border-t-2 border-[var(--bg-canvas)]">
                                    <h3 className="text-sm font-black text-[var(--text-main)] uppercase tracking-tight mb-2">重置指定课程进度 🔄</h3>
                                    <div className="space-y-3">
                                        {(() => {
                                            // Group by category
                                            const grouped = {};
                                            if (window.vocabularyByCategory) {
                                                for (const cat in window.vocabularyByCategory) {
                                                    grouped[cat] = window.vocabularyByCategory[cat].map((sub, idx) => ({
                                                        id: `${cat}_${idx}`,
                                                        name: sub.subCategory
                                                    }));
                                                }
                                            }

                                            // Category display names
                                            const catNames = {
                                                exam_points: '📚 考点专项',
                                                pep3_1: '📖 PEP三上',
                                                pep3_2: '📖 PEP三下',
                                                pep4_1: '📖 PEP四上',
                                                pep4_2: '📖 PEP四下',
                                                pep5_1: '📖 PEP五上',
                                                pep5_2: '📖 PEP五下',
                                                pep6_1: '📖 PEP六上',
                                                pep6_2: '📖 PEP六下'
                                            };

                                            return Object.keys(grouped).map(cat => (
                                                <CategoryResetGroup
                                                    key={cat}
                                                    categoryId={cat}
                                                    categoryName={catNames[cat] || cat}
                                                    units={grouped[cat]}
                                                    onReset={(unitId, unitName) => {
                                                        setPendingUnitReset({ unitId, unitName });
                                                    }}
                                                />
                                            ));
                                        })()}
                                    </div>
                                </div>

                                <div className="space-y-3 pt-8 border-t-2 border-[var(--bg-canvas)]">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <h3 className="text-sm font-black text-[var(--text-main)] uppercase tracking-tight">单元掌握统计 📊</h3>
                                        <div className="flex gap-2">
                                            <button
                                                type="button"
                                                onClick={refreshAdminStats}
                                                className="px-3 py-1.5 rounded-xl bg-[#EEF3FF] text-[#4A65DB] text-[10px] font-black uppercase tracking-widest"
                                            >
                                                刷新
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setShowUnitStats((prev) => !prev)}
                                                className="px-3 py-1.5 rounded-xl bg-[#F4F6FC] text-[#6A7599] text-[10px] font-black uppercase tracking-widest"
                                            >
                                                {showUnitStats ? '收起' : '展开'}
                                            </button>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                                        <div className="rounded-2xl bg-[#EEF3FF] border border-[#D5DFFF] p-3 text-center">
                                            <p className="text-[10px] font-black text-[#4A65DB] uppercase tracking-widest">单元</p>
                                            <p className="text-lg font-black text-[#4A65DB]">{unitStatsSnapshot.totals.unitCount || 0}</p>
                                        </div>
                                        <div className="rounded-2xl bg-[#E9FBF6] border border-[#C8F2E4] p-3 text-center">
                                            <p className="text-[10px] font-black text-[#0F9C73] uppercase tracking-widest">掌握率</p>
                                            <p className="text-lg font-black text-[#0F9C73]">{unitStatsSnapshot.totals.masteryPercent || 0}%</p>
                                        </div>
                                        <div className="rounded-2xl bg-[#FFF5F5] border border-[#FFD4D4] p-3 text-center">
                                            <p className="text-[10px] font-black text-[#C94A4A] uppercase tracking-widest">错误</p>
                                            <p className="text-lg font-black text-[#C94A4A]">{unitStatsSnapshot.totals.errorAttempts || 0}</p>
                                        </div>
                                        <div className="rounded-2xl bg-[#FFF4E8] border border-[#FFDDB8] p-3 text-center">
                                            <p className="text-[10px] font-black text-[#CD7F08] uppercase tracking-widest">练习次数</p>
                                            <p className="text-lg font-black text-[#CD7F08]">{unitStatsSnapshot.totals.totalAttempts || 0}</p>
                                        </div>
                                    </div>

                                    {showUnitStats && (
                                        <div className="space-y-2 max-h-[380px] overflow-y-auto custom-scrollbar pr-1">
                                            {(unitStatsSnapshot.categories || []).map((category) => (
                                                <div key={category.category} className="rounded-2xl border-2 border-[var(--border-soft)] bg-white p-3">
                                                    <div className="flex items-center justify-between gap-2 mb-2">
                                                        <div>
                                                            <p className="text-sm font-black text-[var(--text-main)]">{category.category}</p>
                                                            <p className="text-[11px] font-bold text-[var(--text-muted)]">
                                                                {category.masteredWords}/{category.totalWords} 掌握 · {category.totalAttempts} 次练习
                                                            </p>
                                                        </div>
                                                        <span className="px-2.5 py-1 rounded-lg bg-[#EEF3FF] text-[#4A65DB] text-xs font-black">
                                                            {category.masteryPercent}%
                                                        </span>
                                                    </div>

                                                    <div className="space-y-2">
                                                        {category.units.map((unit) => {
                                                            const expanded = !!expandedUnitStats[unit.vocabularyId];
                                                            return (
                                                                <div key={unit.vocabularyId} className="rounded-xl border border-[#E2E8FF] bg-[#FCFDFF]">
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => {
                                                                            setExpandedUnitStats((prev) => ({
                                                                                ...prev,
                                                                                [unit.vocabularyId]: !prev[unit.vocabularyId]
                                                                            }));
                                                                        }}
                                                                        className="w-full px-3 py-2 text-left flex items-center justify-between"
                                                                    >
                                                                        <div>
                                                                            <p className="text-sm font-black text-[var(--text-main)]">{unit.unitName}</p>
                                                                            <p className="text-[11px] font-bold text-[var(--text-muted)]">
                                                                                掌握 {unit.masteredWords}/{unit.totalWords} · 练习 {unit.totalAttempts} 次
                                                                            </p>
                                                                        </div>
                                                                        <i className={`fa-solid ${expanded ? 'fa-chevron-up' : 'fa-chevron-down'} text-[var(--text-muted)]`}></i>
                                                                    </button>

                                                                    {expanded && (
                                                                        <div className="px-3 pb-3">
                                                                            <div className="grid grid-cols-3 gap-2 mb-2">
                                                                                <div className="rounded-lg bg-[#E9FBF6] p-2 text-center">
                                                                                    <p className="text-[10px] font-black text-[#0F9C73] uppercase">掌握</p>
                                                                                    <p className="text-sm font-black text-[#0F9C73]">{unit.masteredWords}</p>
                                                                                </div>
                                                                                <div className="rounded-lg bg-[#FFF3F3] p-2 text-center">
                                                                                    <p className="text-[10px] font-black text-[#C94A4A] uppercase">错误</p>
                                                                                    <p className="text-sm font-black text-[#C94A4A]">{unit.errorAttempts}</p>
                                                                                </div>
                                                                                <div className="rounded-lg bg-[#EEF3FF] p-2 text-center">
                                                                                    <p className="text-[10px] font-black text-[#4A65DB] uppercase">最近</p>
                                                                                    <p className="text-xs font-black text-[#4A65DB]">{unit.lastPractice || '-'}</p>
                                                                                </div>
                                                                            </div>
                                                                            <div className="max-h-[180px] overflow-y-auto custom-scrollbar rounded-lg border border-[#EAEFFD]">
                                                                                {(unit.wordStats || []).map((wordItem) => (
                                                                                    <div key={wordItem.wordId} className="px-2.5 py-1.5 border-b border-[#F2F4FF] last:border-b-0 flex items-center justify-between gap-2">
                                                                                        <div className="min-w-0">
                                                                                            <p className="text-xs font-black text-[var(--text-main)] truncate">{wordItem.word}</p>
                                                                                            <p className="text-[10px] text-[var(--text-muted)] truncate">{wordItem.translation}</p>
                                                                                        </div>
                                                                                        <div className="text-right shrink-0">
                                                                                            <p className={`text-[10px] font-black ${wordItem.mastered ? 'text-[#0F9C73]' : 'text-[#8B96B7]'}`}>
                                                                                                {wordItem.mastered ? '已掌握' : '未掌握'}
                                                                                            </p>
                                                                                            <p className="text-[10px] font-black text-[#6B7698]">
                                                                                                对{wordItem.correctCount} / 错{wordItem.errorCount}
                                                                                            </p>
                                                                                        </div>
                                                                                    </div>
                                                                                ))}
                                                                            </div>
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                <div className="pt-8 border-t-2 border-[var(--bg-canvas)]">
                                    <p className="text-[10px] font-black text-red-500 uppercase tracking-widest mb-4">DANGER ZONE 🚧</p>
                                    <button
                                        onClick={handleResetProgress}
                                        className="w-full py-4 bg-red-50 text-red-500 rounded-2xl font-black text-xs uppercase tracking-widest hover:bg-red-100 transition-colors border-2 border-red-100"
                                    >
                                        RESET ALL PROGRESS
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}
                </section>
            </div >
            {showResetAllConfirm && (
                <div className="fixed inset-0 z-[1800] bg-black/35 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="w-full max-w-sm rounded-3xl border-2 border-[var(--border-soft)] bg-white p-5 shadow-2xl">
                        <h3 className="text-lg font-black text-[var(--text-main)]">重置全部进度？</h3>
                        <p className="mt-2 text-sm font-bold text-[var(--text-muted)]">
                            此操作不可恢复，将清空学习记录与统计数据。
                        </p>
                        <div className="mt-4 flex gap-2">
                            <button
                                onClick={() => setShowResetAllConfirm(false)}
                                className="btn-ghost flex-1 h-11 text-sm font-black"
                                type="button"
                            >
                                取消
                            </button>
                            <button
                                onClick={confirmResetAllProgress}
                                className="w-full flex-1 h-11 rounded-2xl bg-red-500 text-white font-black text-sm hover:bg-red-600 transition-colors"
                                type="button"
                            >
                                确认重置
                            </button>
                        </div>
                    </div>
                </div>
            )}
            {pendingUnitReset && (
                <div className="fixed inset-0 z-[1800] bg-black/35 backdrop-blur-sm flex items-center justify-center p-4">
                    <div className="w-full max-w-sm rounded-3xl border-2 border-[var(--border-soft)] bg-white p-5 shadow-2xl">
                        <h3 className="text-lg font-black text-[var(--text-main)]">重置课程进度？</h3>
                        <p className="mt-2 text-sm font-bold text-[var(--text-muted)]">
                            将重置 “{pendingUnitReset.unitName}” 的掌握与错题记录。
                        </p>
                        <div className="mt-4 flex gap-2">
                            <button
                                onClick={() => setPendingUnitReset(null)}
                                className="btn-ghost flex-1 h-11 text-sm font-black"
                                type="button"
                            >
                                取消
                            </button>
                            <button
                                onClick={confirmResetUnitProgress}
                                className="w-full flex-1 h-11 rounded-2xl bg-red-500 text-white font-black text-sm hover:bg-red-600 transition-colors"
                                type="button"
                            >
                                确认重置
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div >
    );
}

window.SettingsPage = SettingsPage;
