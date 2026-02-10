// components/GalleryPage.js - 荣誉画廊 (Reward System)

function GalleryPage({ onBack }) {
    const [rewards, setRewards] = React.useState([]);
    const [selectedImage, setSelectedImage] = React.useState(null);
    const [seriesList, setSeriesList] = React.useState([]);
    const [activeSeries, setActiveSeries] = React.useState('hei');

    const [mascotGif] = React.useState(() => {
        const gifId = Math.floor(Math.random() * 23) + 1;
        return `pic/new_assets/${gifId < 10 ? '0' + gifId : gifId}.jpg`;
    });

    React.useEffect(() => {
        const unlocked = window.ProgressService.getUnlockedRewards() || [];
        setRewards(unlocked);

        const configured = (Array.isArray(window.REWARD_SERIES) ? window.REWARD_SERIES : [])
            .filter((series) => series && typeof series.id === 'string' && series.id.trim())
            .map((series) => ({
                id: series.id.trim(),
                name: typeof series.name === 'string' && series.name.trim() ? series.name.trim() : series.id.trim(),
                total: Math.max(0, Math.round(Number(series.total || 0)))
            }))
            .filter((series) => series.total > 0);

        const fallback = [{ id: 'hei', name: '罗小黑', total: 48 }];
        const nextSeriesList = configured.length > 0 ? configured : fallback;
        setSeriesList(nextSeriesList);
        setActiveSeries((prev) => nextSeriesList.some((item) => item.id === prev) ? prev : nextSeriesList[0].id);
    }, []);

    const seriesInfo = seriesList.find((series) => series.id === activeSeries);
    const sortedRewards = [...rewards]
        .filter((item) => item && item.series === activeSeries)
        .sort((a, b) => {
            const an = parseInt(String(a.id || '').replace(/\D+/g, ''), 10) || 0;
            const bn = parseInt(String(b.id || '').replace(/\D+/g, ''), 10) || 0;
            return an - bn;
        });

    const totalForSeries = seriesInfo ? seriesInfo.total : 0;
    const progress = totalForSeries > 0
        ? Math.round((sortedRewards.length / totalForSeries) * 100)
        : 0;
    const remainingCount = Math.max(0, totalForSeries - sortedRewards.length);

    return (
        <div className="p-6 max-w-4xl mx-auto animate-fade-in pb-24">
            <header className="flex items-center gap-4 mb-8">
                <button onClick={onBack} className="w-12 h-12 bg-white rounded-2xl border-2 border-[var(--border-soft)] shadow-sm flex items-center justify-center tap-scale hover:bg-[var(--bg-canvas)] transition-colors group">
                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="text-[var(--text-main)] group-hover:-translate-x-1 transition-transform">
                        <path d="M19 12H5"></path>
                        <path d="M12 19l-7-7 7-7"></path>
                    </svg>
                </button>
                <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center shadow-sm border-2 border-[var(--border-soft)] overflow-hidden">
                    <img src={mascotGif} alt="Mascot" className="w-full h-full object-cover" />
                </div>
                <div>
                    <h1 className="text-2xl font-black text-[var(--text-main)]">荣誉画廊</h1>
                    <p className="text-sm font-bold text-[var(--text-muted)] uppercase tracking-tight">Art Gallery</p>
                </div>
            </header>

            {seriesList.length > 1 && (
                <section className="mb-4 flex flex-wrap gap-2">
                    {seriesList.map((series) => {
                        const unlockedCount = rewards.filter((item) => item && item.series === series.id).length;
                        const active = series.id === activeSeries;
                        return (
                            <button
                                key={series.id}
                                type="button"
                                onClick={() => setActiveSeries(series.id)}
                                className={`px-3 py-2 rounded-2xl border-2 text-sm font-black transition ${
                                    active
                                        ? 'bg-[#EEF3FF] border-[#4A65DB] text-[#4A65DB]'
                                        : 'bg-white border-[var(--border-soft)] text-[var(--text-muted)]'
                                }`}
                            >
                                {series.name} {unlockedCount}/{series.total}
                            </button>
                        );
                    })}
                </section>
            )}

            <div className="bento-card bg-white border-[#E0E7FF]/50 mb-8 p-6">
                <div className="flex justify-between items-end mb-2">
                    <h2 className="text-lg font-bold text-[var(--text-main)]">{seriesInfo ? `${seriesInfo.name} 系列` : '奖励系列'}</h2>
                    <span className="text-sm font-bold text-[var(--accent-primary)]">
                        {sortedRewards.length} / {totalForSeries}
                    </span>
                </div>
                <div className="w-full h-3 bg-[var(--bg-canvas)] rounded-full overflow-hidden">
                    <div
                        className="h-full bg-[var(--accent-primary)] transition-all duration-1000 ease-out"
                        style={{ width: `${progress}%` }}
                    />
                </div>
                <p className="text-xs text-[var(--text-muted)] mt-2 text-center">
                    {progress === 100 ? '该系列已全收集' : '完成单词打卡或对话练习可随机解锁新图片'}
                </p>
            </div>

            {sortedRewards.length === 0 ? (
                <div className="text-center py-20 opacity-60">
                    <i className="fa-solid fa-image text-6xl text-[var(--border-soft)] mb-4 inline-block"></i>
                    <p>该系列还没有已解锁图片</p>
                    <p className="text-sm mt-2">完成单词打卡或对话练习即可解锁</p>
                </div>
            ) : (
                <div className="grid grid-cols-3 gap-3">
                    {sortedRewards.map((reward, index) => (
                        <div
                            key={`${reward.series}_${reward.id}_${index}`}
                            onClick={() => setSelectedImage(reward)}
                            className="aspect-square rounded-2xl overflow-hidden border-2 border-white shadow-sm active:scale-95 transition-transform cursor-pointer relative group"
                        >
                            <img
                                src={window.getRewardUrl ? window.getRewardUrl(reward.series, reward.id) : `gallery/${reward.series}/${reward.id}.jpg`}
                                alt="reward"
                                className="w-full h-full object-cover"
                                loading="lazy"
                            />
                            <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors" />
                        </div>
                    ))}
                    {Array.from({ length: Math.min(3, remainingCount) }).map((_, i) => (
                        <div key={`locked-${i}`} className="aspect-square rounded-2xl bg-[#F0F2F5] border-dashed border-2 border-[var(--border-soft)] flex items-center justify-center opacity-50">
                            <i className="fa-solid fa-lock text-[var(--text-muted)]"></i>
                        </div>
                    ))}
                    {remainingCount > 3 && (
                        <div className="col-span-3 text-center text-xs text-[var(--text-muted)] py-4">
                            还有 {remainingCount - 3} 张等待解锁
                        </div>
                    )}
                </div>
            )}

            {selectedImage && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 animate-fade-in p-4" onClick={() => setSelectedImage(null)}>
                    <div className="relative max-w-full max-h-full">
                        <img
                            src={window.getRewardUrl ? window.getRewardUrl(selectedImage.series, selectedImage.id) : `gallery/${selectedImage.series}/${selectedImage.id}.jpg`}
                            alt="Full Reward"
                            className="max-w-full max-h-[80vh] rounded-xl shadow-2xl animate-scale-in"
                        />
                        <p className="text-white/80 text-center mt-4 font-bold text-sm">
                            获得于 {new Date(selectedImage.date).toLocaleDateString()}
                        </p>
                        <button className="absolute -top-10 right-0 text-white p-2" type="button">
                            <i className="fa-solid fa-xmark text-2xl"></i>
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}

window.GalleryPage = GalleryPage;
