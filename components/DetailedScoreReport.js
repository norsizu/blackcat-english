// components/DetailedScoreReport.js (最终GIF反馈版)

function DetailedScoreReport({ scoreData }) {
  if (!scoreData) {
    // 初始状态或无分数时返回 null 或一个占位符
    return null;
  }

  // ✨ 1. 新增：根据分数选择不同的GIF ✨
  const getFeedbackGif = (score) => {
    // 确保 score 是一个有效的数字
    const numericScore = Number(score);
    if (isNaN(numericScore)) {
      return 'pic/new_assets/05.jpg'; // 默认的“加油”GIF
    }

    if (numericScore >= 90) return 'pic/new_assets/02.jpg'; // 开心庆祝
    if (numericScore >= 70) return 'pic/new_assets/12.jpg'; // 点头认可
    return 'pic/new_assets/05.jpg'; // 鼓劲加油
  };

  // 根据分数返回对应的 Tailwind CSS 颜色类
  const getScoreColorClass = (score) => {
    if (score >= 80) return { text: 'text-[var(--success-color)]', bg: 'bg-[var(--success-color)]' };
    if (score >= 60) return { text: 'text-[var(--warning-color)]', bg: 'bg-[var(--error-color)]' };
    return { text: 'text-[var(--error-color)]', bg: 'bg-[var(--error-color)]' };
  };

  const overallScore = Math.round(scoreData.overallScore || 0);
  const overallColorClasses = getScoreColorClass(overallScore);

  const MetricItem = ({ label, score }) => {
    const roundedScore = Math.round(score || 0);
    const colorClasses = getScoreColorClass(roundedScore);
    return (
      <div className="w-full">
        <div className="flex justify-between items-center mb-1">
          <span className="text-xs text-[var(--text-secondary)]">{label}</span>
          <span className={`text-sm font-medium ${colorClasses.text}`}>{roundedScore}</span>
        </div>
        <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-1.5">
          <div className={`h-1.5 rounded-full ${colorClasses.bg}`} style={{ width: `${roundedScore}%`, transition: 'width 0.5s ease-in-out' }}></div>
        </div>
      </div>
    );
  };

  return (
    <div className="w-full h-full flex flex-col justify-center p-4" data-name="detailed-score-report-refactored">
      {/* ✨ 2. 将GIF和分数整合在一起 ✨ */}
      <div className="text-center mb-4 flex flex-col items-center">
        <img src={getFeedbackGif(overallScore)} alt="反馈动画" className="w-16 h-16 mx-auto mb-2" />
        <p className={`text-5xl font-bold ${overallColorClasses.text}`}>{overallScore}</p>
        <p className="text-xs text-[var(--text-secondary)] mt-1 px-2">{scoreData.feedback}</p>
      </div>

      <div className="w-full max-w-sm mx-auto grid grid-cols-2 gap-x-6 gap-y-3">
        <MetricItem label="准确度" score={scoreData.accuracyScore} />
        <MetricItem label="流利度" score={scoreData.fluencyScore} />
        <MetricItem label="完整性" score={scoreData.completenessScore} />
        <MetricItem label="韵律" score={scoreData.prosodyScore} />
      </div>
    </div>
  );
}