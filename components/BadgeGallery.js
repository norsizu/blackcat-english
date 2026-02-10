// components/BadgeGallery.js - 徽章展示页（分组版）

const BADGE_CATEGORY_META = {
    checkin: { name: '打卡成就', accent: 'text-[#D97706]', bg: 'bg-[#FFF7ED]', border: 'border-[#FDBA74]/50' },
    vocabulary: { name: '词汇成就', accent: 'text-[#059669]', bg: 'bg-[#ECFDF5]', border: 'border-[#6EE7B7]/50' },
    dialogue: { name: '对话成就', accent: 'text-[#7C3AED]', bg: 'bg-[#F5F3FF]', border: 'border-[#C4B5FD]/50' },
    exam: { name: '模考成就', accent: 'text-[#2563EB]', bg: 'bg-[#EFF6FF]', border: 'border-[#93C5FD]/50' },
    plan: { name: '专项成就', accent: 'text-[#0F766E]', bg: 'bg-[#F0FDFA]', border: 'border-[#99F6E4]/50' },
    gallery: { name: '收藏成就', accent: 'text-[#BE185D]', bg: 'bg-[#FDF2F8]', border: 'border-[#F9A8D4]/50' },
    error: { name: '错题成就', accent: 'text-[#DC2626]', bg: 'bg-[#FEF2F2]', border: 'border-[#FCA5A5]/50' },
    legacy: { name: '历史成就', accent: 'text-[#6B7280]', bg: 'bg-[#F9FAFB]', border: 'border-[#D1D5DB]/50' }
};

const BADGE_CATEGORY_ORDER = ['checkin', 'vocabulary', 'dialogue', 'exam', 'plan', 'gallery', 'error', 'legacy'];

// 徽章定义（统一在这里扩展）
const BADGE_DEFINITIONS = {
    first_checkin: { name: '初次打卡', description: '首次完成一次打卡流程', icon: '🌱', category: 'checkin', repeatable: false },
    checkin_10: { name: '10次打卡', description: '累计完成 10 次打卡', icon: '🔟', category: 'checkin', repeatable: false },
    checkin_30: { name: '30次打卡', description: '累计完成 30 次打卡', icon: '📆', category: 'checkin', repeatable: false },
    checkin_100: { name: '百次打卡', description: '累计完成 100 次打卡', icon: '💯', category: 'checkin', repeatable: false },
    streak_7: { name: '7天连击', description: '连续打卡达到 7 天', icon: '🔥', category: 'checkin', repeatable: true },
    streak_30: { name: '30天连击', description: '连续打卡达到 30 天', icon: '⚡', category: 'checkin', repeatable: true },
    streak_100: { name: '100天连击', description: '连续打卡达到 100 天', icon: '👑', category: 'checkin', repeatable: true },
    speed: { name: '闪电手', description: '一次训练在速度阈值内完成', icon: '🏃', category: 'checkin', repeatable: true },
    speed_5: { name: '闪电达人', description: '累计 5 次获得闪电手', icon: '🌩️', category: 'checkin', repeatable: false },
    perfect: { name: '零错误', description: '一次训练全对通关', icon: '🎯', category: 'checkin', repeatable: true },
    perfect_5: { name: '完美五连', description: '累计 5 次零错误通关', icon: '🏆', category: 'checkin', repeatable: false },
    perfect_20: { name: '完美大师', description: '累计 20 次零错误通关', icon: '🥇', category: 'checkin', repeatable: false },
    night_owl: { name: '夜猫子', description: '22:00 后完成一次训练', icon: '🌙', category: 'checkin', repeatable: true },
    early_bird: { name: '早起鸟', description: '06:00 前完成一次训练', icon: '🌅', category: 'checkin', repeatable: true },
    lucky: { name: '幸运星', description: '训练时触发随机幸运奖励', icon: '🍀', category: 'checkin', repeatable: true },

    vocab_clear: { name: '首个通关词库', description: '首次完成一个词库', icon: '📘', category: 'vocabulary', repeatable: false },
    vocab_5: { name: '词库进阶', description: '累计完成 5 个词库', icon: '📚', category: 'vocabulary', repeatable: false },
    vocab_10: { name: '词库达人', description: '累计完成 10 个词库', icon: '🧠', category: 'vocabulary', repeatable: false },
    vocab_20: { name: '词库王者', description: '累计完成 20 个词库', icon: '🎓', category: 'vocabulary', repeatable: false },
    words_50: { name: '50词掌握', description: '累计掌握 50 个单词', icon: '5️⃣', category: 'vocabulary', repeatable: false },
    words_100: { name: '100词掌握', description: '累计掌握 100 个单词', icon: '🔤', category: 'vocabulary', repeatable: false },
    words_300: { name: '300词掌握', description: '累计掌握 300 个单词', icon: '📖', category: 'vocabulary', repeatable: false },

    error_clear: { name: '错题清空', description: '首次清空错题本', icon: '🧽', category: 'error', repeatable: false },
    resolver_20: { name: '纠错高手', description: '累计解决 20 条错题', icon: '🛠️', category: 'error', repeatable: false },

    dialogue_1: { name: '对话开张', description: '完成首个对话练习', icon: '💬', category: 'dialogue', repeatable: false },
    dialogue_10: { name: '对话熟手', description: '累计完成 10 次对话练习', icon: '🗣️', category: 'dialogue', repeatable: false },
    dialogue_30: { name: '对话达人', description: '累计完成 30 次对话练习', icon: '🎙️', category: 'dialogue', repeatable: false },
    dialogue_50: { name: '对话大师', description: '累计完成 50 次对话练习', icon: '🎭', category: 'dialogue', repeatable: false },
    actor: { name: '双角色演员', description: 'A/B 角色各完成 10 次', icon: '🧑‍🎤', category: 'dialogue', repeatable: false },
    actor_master: { name: '全能演员', description: 'A/B 角色各完成 30 次', icon: '🌟', category: 'dialogue', repeatable: false },

    exam_first: { name: '首场模考', description: '完成第一场模拟考试', icon: '📝', category: 'exam', repeatable: false },
    exam_5: { name: '模考五场', description: '累计完成 5 场模拟考试', icon: '📋', category: 'exam', repeatable: false },
    exam_20: { name: '模考二十场', description: '累计完成 20 场模拟考试', icon: '📊', category: 'exam', repeatable: false },
    exam_90: { name: '90分选手', description: '模考成绩达到 90 分及以上', icon: '🥈', category: 'exam', repeatable: false },
    exam_perfect: { name: '满分选手', description: '模考成绩达到满分', icon: '🏅', category: 'exam', repeatable: false },

    plan_creator: { name: '计划制定者', description: '首次创建专项训练计划', icon: '🧩', category: 'plan', repeatable: false },
    plan_finisher: { name: '计划执行者', description: '首次完成一个专项训练计划', icon: '✅', category: 'plan', repeatable: false },
    plan_5: { name: '计划工厂', description: '累计创建 5 个专项训练计划', icon: '🏗️', category: 'plan', repeatable: false },

    gallery_10: { name: '收藏新手', description: '荣誉画廊累计解锁 10 张图片', icon: '🖼️', category: 'gallery', repeatable: false },
    gallery_30: { name: '收藏达人', description: '荣誉画廊累计解锁 30 张图片', icon: '🎨', category: 'gallery', repeatable: false }
};

function BadgeGallery({ earnedBadges = [], onBack }) {
    const [selectedBadge, setSelectedBadge] = React.useState(null);

    const [mascotGif] = React.useState(() => {
        const gifId = Math.floor(Math.random() * 23) + 1;
        return `pic/new_assets/${gifId < 10 ? '0' + gifId : gifId}.jpg`;
    });

    // Helper to get badge image path, fallback to emoji if image doesn't exist
    const getBadgeImage = (badgeId) => {
        const imagePath = `pic/new_assets/badges/${badgeId}.png`;
        return imagePath;
    };

    const allBadgeIds = React.useMemo(() => {
        const ids = new Set(Object.keys(BADGE_DEFINITIONS));
        (earnedBadges || []).forEach((item) => {
            if (item && item.id) ids.add(item.id);
        });
        return Array.from(ids);
    }, [earnedBadges]);

    const getBadgeData = (badgeId) => {
        const earned = (earnedBadges || []).find((b) => b.id === badgeId);
        const def = BADGE_DEFINITIONS[badgeId] || {
            name: badgeId,
            description: '历史徽章（旧版本遗留）',
            icon: '🏅',
            category: 'legacy',
            repeatable: false
        };
        return {
            ...def,
            id: badgeId,
            earned: !!earned,
            count: earned?.count || 0,
            dates: earned?.dates || []
        };
    };

    const allBadges = allBadgeIds
        .map(getBadgeData)
        .sort((a, b) => {
            const aIdx = BADGE_CATEGORY_ORDER.indexOf(a.category);
            const bIdx = BADGE_CATEGORY_ORDER.indexOf(b.category);
            if (aIdx !== bIdx) return aIdx - bIdx;
            if (a.earned !== b.earned) return a.earned ? -1 : 1;
            return String(a.name).localeCompare(String(b.name), 'zh-Hans-CN');
        });

    const earnedCount = allBadges.filter((b) => b.earned).length;
    const totalCount = allBadges.length;

    const groupedBadges = BADGE_CATEGORY_ORDER
        .map((key) => {
            const badges = allBadges.filter((badge) => badge.category === key);
            if (badges.length === 0) return null;
            return {
                key,
                meta: BADGE_CATEGORY_META[key] || BADGE_CATEGORY_META.legacy,
                badges
            };
        })
        .filter(Boolean);

    return (
        <div className="p-6 max-w-4xl mx-auto animate-fade-in">
            <header className="flex items-center gap-4 mb-6">
                <button
                    onClick={onBack}
                    className="w-12 h-12 bg-white rounded-2xl border-2 border-[var(--border-soft)] shadow-sm flex items-center justify-center tap-scale hover:bg-[var(--bg-canvas)] transition-colors group"
                >
                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="text-[var(--accent-primary)] group-hover:-translate-x-1 transition-transform">
                        <path d="M19 12H5"></path>
                        <path d="M12 19l-7-7 7-7"></path>
                    </svg>
                </button>
                <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center shadow-sm border-2 border-[var(--border-soft)] overflow-hidden">
                    <img src={mascotGif} alt="Mascot" className="w-full h-full object-cover" />
                </div>
                <div>
                    <h1 className="text-2xl font-black text-[var(--text-main)]">成就荣誉室</h1>
                    <p className="text-sm font-bold text-[var(--text-muted)] uppercase tracking-tight">Badge Gallery</p>
                </div>
            </header>

            <div className="bento-card bg-gradient-to-br from-[#FFEAA7] to-[#FFF9DB] border-[#FAB005]/20 mb-6 py-7">
                <div className="flex items-center justify-between">
                    <div>
                        <p className="text-[10px] font-black text-[#D35400]/70 uppercase tracking-widest">Collection Progress</p>
                        <h2 className="text-3xl font-black text-[#D35400] mt-1">{earnedCount} / {totalCount}</h2>
                        <p className="text-sm font-bold text-[#D35400]/70 mt-1">已解锁 {totalCount === 0 ? 0 : Math.round((earnedCount / totalCount) * 100)}%</p>
                    </div>
                    <div className="w-20 h-20 rounded-[28px] bg-white border-4 border-white shadow-sm flex items-center justify-center text-4xl">
                        🏆
                    </div>
                </div>
            </div>

            <div className="space-y-5">
                {groupedBadges.map((group) => {
                    const earnedInGroup = group.badges.filter((badge) => badge.earned).length;
                    return (
                        <section key={group.key} className={`bento-card ${group.meta.bg} ${group.meta.border}`}>
                            <div className="flex items-center justify-between mb-4">
                                <h2 className={`text-lg font-black ${group.meta.accent}`}>{group.meta.name}</h2>
                                <span className={`text-xs font-black ${group.meta.accent}`}>
                                    {earnedInGroup}/{group.badges.length}
                                </span>
                            </div>

                            <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                                {group.badges.map((badge) => (
                                    <button
                                        key={badge.id}
                                        onClick={() => setSelectedBadge(badge)}
                                        className={`relative rounded-2xl border-2 p-3 text-center transition-all tap-scale ${badge.earned
                                            ? 'bg-white border-[var(--border-soft)] shadow-sm'
                                            : 'bg-white/50 border-transparent opacity-70'
                                            }`}
                                    >
                                        <div className="w-14 h-14 rounded-2xl bg-[var(--bg-canvas)] mx-auto mb-2 overflow-hidden">
                                            <img
                                                src={badge.earned ? getBadgeImage(badge.id) : 'pic/new_assets/badges/badge_locked.png'}
                                                alt={badge.earned ? badge.name : '未解锁'}
                                                className="w-full h-full object-cover"
                                                onError={(e) => { e.target.style.display = 'none'; e.target.nextSibling.style.display = 'flex'; }}
                                            />
                                            <div className="w-full h-full items-center justify-center text-2xl hidden">{badge.earned ? badge.icon || '🏅' : '🔒'}</div>
                                        </div>
                                        <p className="text-[10px] font-black text-[var(--text-muted)] leading-tight line-clamp-2 min-h-[28px]">
                                            {badge.name}
                                        </p>

                                        {badge.earned && badge.count > 1 && (
                                            <div className="absolute top-1 right-1 px-1.5 py-0.5 rounded-lg bg-[var(--accent-primary)] text-white text-[9px] font-black shadow-sm">
                                                x{badge.count}
                                            </div>
                                        )}
                                    </button>
                                ))}
                            </div>
                        </section>
                    );
                })}
            </div>

            {selectedBadge && (
                <div
                    className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-6 animate-fade-in"
                    onClick={() => setSelectedBadge(null)}
                >
                    <div
                        className="bento-card bg-white p-8 max-w-sm w-full text-center shadow-float animate-bounce-in"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="w-28 h-28 rounded-[28px] bg-[var(--bg-canvas)] mx-auto mb-5 overflow-hidden">
                            <img
                                src={selectedBadge.earned ? getBadgeImage(selectedBadge.id) : 'pic/new_assets/badges/badge_locked.png'}
                                alt={selectedBadge.earned ? selectedBadge.name : '未解锁'}
                                className="w-full h-full object-cover"
                                onError={(e) => { e.target.style.display = 'none'; e.target.nextSibling.style.display = 'flex'; }}
                            />
                            <div className="w-full h-full items-center justify-center text-5xl hidden">{selectedBadge.earned ? selectedBadge.icon || '🏅' : '🔒'}</div>
                        </div>

                        <h3 className="text-2xl font-black text-[var(--text-main)] mb-2">{selectedBadge.name}</h3>
                        <p className="text-sm font-bold text-[var(--text-muted)] mb-6">{selectedBadge.description}</p>

                        {selectedBadge.earned ? (
                            <div className="p-4 rounded-2xl bg-[#ECFDF5] border border-[#6EE7B7]/30 mb-6">
                                <p className="text-[10px] font-black text-[#059669] uppercase tracking-widest mb-1">Unlocked</p>
                                <p className="text-sm font-black text-[#059669]">已获得 {selectedBadge.count} 次</p>
                                <p className="text-[10px] font-bold text-[#059669]/70 mt-1">
                                    最近一次: {selectedBadge.dates.length > 0 ? new Date(selectedBadge.dates[selectedBadge.dates.length - 1]).toLocaleDateString() : '-'}
                                </p>
                            </div>
                        ) : (
                            <div className="p-4 rounded-2xl bg-[#FEF2F2] border border-[#FCA5A5]/30 mb-6">
                                <p className="text-[10px] font-black text-[#DC2626] uppercase tracking-widest mb-1">Locked</p>
                                <p className="text-sm font-black text-[#DC2626]">继续学习就能解锁</p>
                            </div>
                        )}

                        <button onClick={() => setSelectedBadge(null)} className="btn-playful w-full">
                            我知道了
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}

window.BadgeGallery = BadgeGallery;
window.BADGE_DEFINITIONS = BADGE_DEFINITIONS;
