// components/CustomPlanManager.js - 专项训练管理
// 功能: 列表展示专项计划 -> 新建计划 -> 开始计划

function CustomPlanManager({ onBack, onStartPlan, onNotify, currentMascot }) {
    const [view, setView] = React.useState('list'); // 'list', 'create'
    const [plans, setPlans] = React.useState([]);
    const [newPlanName, setNewPlanName] = React.useState('');
    const [selectedUnits, setSelectedUnits] = React.useState([]);
    const [pendingDeletePlan, setPendingDeletePlan] = React.useState(null);

    React.useEffect(() => {
        refreshPlans();
    }, []);

    const refreshPlans = () => {
        setPlans(window.ProgressService.getCustomPlans());
    };

    const handleDelete = (e, plan) => {
        e.stopPropagation();
        setPendingDeletePlan(plan);
    };

    const cancelDelete = () => {
        setPendingDeletePlan(null);
    };

    const confirmDelete = () => {
        if (!pendingDeletePlan) return;
        const deletedPlanName = pendingDeletePlan.name;
        window.ProgressService.deleteCustomPlan(pendingDeletePlan.id);
        refreshPlans();
        setPendingDeletePlan(null);
        if (typeof onNotify === 'function') {
            onNotify(`已删除计划「${deletedPlanName}」`, 'info');
        }
    };

    const handleCreate = () => {
        if (!newPlanName.trim() || selectedUnits.length === 0) return;

        // Calculate total words
        let count = 0;
        selectedUnits.forEach(uid => {
            const parts = uid.split('_');
            const idx = parseInt(parts.pop());
            const cat = parts.join('_');
            if (window.vocabularyByCategory[cat]?.[idx]) {
                count += window.vocabularyByCategory[cat][idx].words.length;
            }
        });

        window.ProgressService.createCustomPlan(newPlanName, selectedUnits, count);
        refreshPlans();
        setView('list');
        setNewPlanName('');
        setSelectedUnits([]);
    };

    const getAllUnits = () => {
        if (!window.vocabularyByCategory) return [];
        let units = [];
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

    if (view === 'list') {
        const activePlans = plans.filter(p => !p.completed);
        const completedPlans = plans.filter(p => p.completed);

        return (
            <div className="p-6 max-w-4xl mx-auto animate-fade-in pb-24">
                <header className="flex items-center gap-4 mb-8">
                    <button onClick={onBack}
                        className="w-12 h-12 bg-white rounded-2xl border-2 border-[var(--border-soft)] shadow-sm flex items-center justify-center tap-scale hover:bg-[var(--bg-canvas)] transition-colors group">
                        <i className="fa-solid fa-arrow-left text-2xl text-[var(--text-muted)] group-hover:-translate-x-1 transition-transform"></i>
                    </button>
                    <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center shadow-sm border-2 border-[var(--border-soft)] overflow-hidden">
                        <img src={currentMascot || 'pic/new_assets/01.jpg'} alt="Mascot" className="w-full h-full object-cover" />
                    </div>
                    <div>
                        <h1 className="text-2xl font-black text-[var(--text-main)]">专项训练 🔥</h1>
                        <p className="text-sm font-bold text-[var(--text-muted)]">Custom Training Plans</p>
                    </div>
                </header>

                <div className="space-y-6">
                    {/* Create Button */}
                    <button
                        onClick={() => setView('create')}
                        className="w-full py-4 rounded-2xl border-2 border-dashed border-[var(--accent-tertiary)] text-[var(--accent-tertiary)] font-bold flex items-center justify-center gap-2 hover:bg-[#F0F0FF] transition-all"
                    >
                        <i className="fa-solid fa-plus text-xl"></i>
                        新建专项计划
                    </button>

                    {/* Active Plans */}
                    <h3 className="font-bold text-lg text-[var(--text-main)]">进行中 ({activePlans.length})</h3>
                    {activePlans.length === 0 && (
                        <div className="text-center py-10 text-[var(--text-muted)] opacity-50">
                            暂无进行中的计划
                        </div>
                    )}
                    <div className="space-y-3">
                        {activePlans.map(plan => (
                            <div
                                key={plan.id}
                                onClick={() => onStartPlan(plan)}
                                className="bento-card bg-white p-4 flex justify-between items-center cursor-pointer hover:scale-[1.02] transition-transform active:scale-95 group"
                            >
                                <div>
                                    <h4 className="font-bold text-lg text-[var(--text-main)]">{plan.name}</h4>
                                    <div className="text-xs text-[var(--text-muted)] font-bold mt-1">
                                        {plan.unitIds.length} 单元 · {plan.totalWords} 词
                                    </div>
                                </div>
                                <div className="flex items-center gap-3">
                                    <span className="px-3 py-1 bg-[var(--accent-primary)] text-white text-xs font-bold rounded-full">
                                        继续
                                    </span>
                                    <button
                                        onClick={(e) => handleDelete(e, plan)}
                                        className="w-8 h-8 rounded-full bg-gray-100 text-gray-400 flex items-center justify-center hover:bg-[#FFF5F5] hover:text-[#FF7675]"
                                    >
                                        <i className="fa-solid fa-trash"></i>
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>

                    {/* Completed Plans */}
                    {completedPlans.length > 0 && (
                        <>
                            <h3 className="font-bold text-lg text-[var(--text-main)] opacity-50">已完成</h3>
                            <div className="space-y-3 opacity-60 grayscale hover:grayscale-0 transition-all">
                                {completedPlans.map(plan => (
                                    <div key={plan.id} className="bento-card bg-[#F8F9FA] p-4 flex justify-between items-center">
                                        <div>
                                            <h4 className="font-bold text-lg">{plan.name}</h4>
                                            <div className="text-xs font-bold mt-1">Completed on {plan.completedAt?.split('T')[0]}</div>
                                        </div>
                                        <i className="fa-solid fa-circle-check text-2xl text-[var(--accent-secondary)]"></i>
                                    </div>
                                ))}
                            </div>
                        </>
                    )}
                </div>
                {pendingDeletePlan && (
                    <div className="fixed inset-0 z-[1200] bg-black/40 backdrop-blur-[1px] flex items-center justify-center px-6">
                        <div className="w-full max-w-sm rounded-3xl bg-white border-2 border-[#ffd9d8] shadow-2xl p-5">
                            <div className="w-11 h-11 rounded-2xl bg-[#fff1ef] text-[#ea5d53] flex items-center justify-center mb-3">
                                <i className="fa-solid fa-trash-can"></i>
                            </div>
                            <h3 className="text-lg font-black text-[var(--text-main)]">删除这个计划？</h3>
                            <p className="text-sm font-bold text-[var(--text-muted)] mt-2 leading-relaxed">
                                {pendingDeletePlan.name}
                                <br />
                                删除后无法恢复。
                            </p>
                            <div className="mt-5 grid grid-cols-2 gap-3">
                                <button
                                    onClick={cancelDelete}
                                    className="py-3 rounded-2xl border-2 border-[var(--border-soft)] text-[var(--text-muted)] font-black tap-scale"
                                >
                                    取消
                                </button>
                                <button
                                    onClick={confirmDelete}
                                    className="py-3 rounded-2xl bg-[#ea5d53] text-white font-black tap-scale"
                                >
                                    删除
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        );
    }

    // Create View
    const units = getAllUnits();
    const categories = [...new Set(units.map(u => u.category))];

    return (
        <div className="p-6 max-w-4xl mx-auto animate-fade-in pb-24">
            <header className="flex items-center gap-4 mb-8">
                <button onClick={() => setView('list')}
                    className="w-12 h-12 bg-white rounded-2xl border-2 border-[var(--border-soft)] shadow-sm flex items-center justify-center tap-scale hover:bg-[var(--bg-canvas)] transition-colors group">
                    <i className="fa-solid fa-arrow-left text-2xl text-[var(--text-muted)] group-hover:-translate-x-1 transition-transform"></i>
                </button>
                <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center shadow-sm border-2 border-[var(--border-soft)] overflow-hidden">
                    <img src={currentMascot || 'pic/new_assets/01.jpg'} alt="Mascot" className="w-full h-full object-cover" />
                </div>
                <div>
                    <h1 className="text-xl font-black text-[var(--text-main)]">创建新计划</h1>
                    <p className="text-sm font-bold text-[var(--text-muted)] uppercase">Create New Plan</p>
                </div>
            </header>

            <div className="space-y-6">
                {/* 计划名称 */}
                <div>
                    <label className="block text-sm font-bold text-[var(--text-muted)] mb-2 uppercase">Plan Name</label>
                    <input
                        type="text"
                        value={newPlanName}
                        onChange={(e) => setNewPlanName(e.target.value)}
                        placeholder="例如: 难点攻克 Vol.1"
                        className="w-full p-4 rounded-xl bg-white border-2 border-transparent focus:border-[var(--accent-primary)] outline-none font-bold text-lg transition-all"
                    />
                </div>

                {/* 单元选择 */}
                <div className="space-y-4">
                    <div className="flex justify-between items-end">
                        <label className="block text-sm font-bold text-[var(--text-muted)] uppercase">Select Units</label>
                        <span className="text-xs font-bold text-[var(--accent-primary)]">{selectedUnits.length} selected</span>
                    </div>

                    {categories.map(cat => (
                        <div key={cat} className="bento-card bg-white p-4">
                            <h4 className="font-black text-[var(--accent-tertiary)] mb-3">{cat}</h4>
                            <div className="grid grid-cols-2 gap-3">
                                {units.filter(u => u.category === cat).map(u => (
                                    <button
                                        key={u.id}
                                        onClick={() => {
                                            if (selectedUnits.includes(u.id)) {
                                                setSelectedUnits(prev => prev.filter(id => id !== u.id));
                                            } else {
                                                setSelectedUnits(prev => [...prev, u.id]);
                                            }
                                        }}
                                        className={`text-left p-3 rounded-xl border-2 transition-all ${selectedUnits.includes(u.id)
                                            ? 'border-[#1DD1A1] bg-[#D1F2EB] text-[#10AC84] font-bold'
                                            : 'border-transparent bg-[var(--bg-canvas)] text-[var(--text-muted)]'
                                            }`}
                                    >
                                        <div className="text-sm truncate">{u.name}</div>
                                    </button>
                                ))}
                            </div>
                        </div>
                    ))}
                </div>

                {/* 底部悬浮按钮 */}
                <div className="fixed bottom-6 left-0 right-0 px-6 max-w-4xl mx-auto">
                    <button
                        onClick={handleCreate}
                        disabled={!newPlanName.trim() || selectedUnits.length === 0}
                        className="btn-playful w-full py-4 text-xl shadow-lg disabled:opacity-50 disabled:transform-none"
                    >
                        创建计划
                    </button>
                </div>
            </div>
        </div>
    );
}

window.CustomPlanManager = CustomPlanManager;
