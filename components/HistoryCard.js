// components/HistoryCard.js - 历史记录卡片组件

function HistoryCard({ record }) {
    const [expanded, setExpanded] = React.useState(false);

    const formatDate = (isoString) => {
        const date = new Date(isoString);
        return `${date.getMonth() + 1}月${date.getDate()}日 ${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
    };

    const wrongAnswers = (record.details || []).filter(a => !a.isCorrect);
    const correctAnswers = (record.details || []).filter(a => a.isCorrect);

    // Score color
    const scoreColor = record.score >= 80 ? '#10AC84' : record.score >= 60 ? '#FF9F43' : '#FF7675';

    return (
        <div className="bento-card p-4">
            {/* Summary Row */}
            <button
                onClick={() => setExpanded(!expanded)}
                className="w-full flex items-center justify-between text-left"
            >
                <div>
                    <div className="font-bold text-[var(--text-main)]">{formatDate(record.date)}</div>
                    <div className="text-xs text-[var(--text-muted)]">
                        正确 {record.correct} / 错误 {record.wrong}
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <div
                        className="text-2xl font-black"
                        style={{ color: scoreColor }}
                    >
                        {record.score}
                    </div>
                    <i className={`fa-solid fa-chevron-${expanded ? 'up' : 'down'} text-[var(--text-muted)]`}></i>
                </div>
            </button>

            {/* Expanded Details */}
            {expanded && record.details && record.details.length > 0 && (
                <div className="mt-4 pt-4 border-t border-[var(--border-soft)]">
                    {/* Wrong answers */}
                    {wrongAnswers.length > 0 && (
                        <div className="mb-3">
                            <div className="text-xs font-bold text-[#FF7675] mb-2">❌ 错误 ({wrongAnswers.length})</div>
                            <div className="flex flex-wrap gap-2">
                                {wrongAnswers.map((a, i) => (
                                    <span
                                        key={i}
                                        className="text-xs px-2 py-1 rounded-full bg-[#FFF5F5] text-[#FF7675]"
                                    >
                                        {a.word}
                                    </span>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Correct answers (truncated) */}
                    {correctAnswers.length > 0 && (
                        <div>
                            <div className="text-xs font-bold text-[#10AC84] mb-2">✅ 正确 ({correctAnswers.length})</div>
                            <div className="flex flex-wrap gap-2">
                                {correctAnswers.slice(0, 10).map((a, i) => (
                                    <span
                                        key={i}
                                        className="text-xs px-2 py-1 rounded-full bg-[#D1F2EB] text-[#10AC84]"
                                    >
                                        {a.word}
                                    </span>
                                ))}
                                {correctAnswers.length > 10 && (
                                    <span className="text-xs text-[var(--text-muted)]">
                                        +{correctAnswers.length - 10} more
                                    </span>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

window.HistoryCard = HistoryCard;
