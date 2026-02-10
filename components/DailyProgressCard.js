// components/DailyProgressCard.js

function DailyProgressCard({ progress }) {
  // 安全检查，如果 progress 不存在则不渲染
  if (!progress) return null;

  const { completed, total, streak } = progress;
  const percentage = total > 0 ? (completed / total) * 100 : 0;
  
  // 获取今天的日期，格式为：8月1日
  const today = new Date();
  const dateString = `${today.getMonth() + 1}月${today.getDate()}日`;

  return (
    <div className="card p-6" data-name="daily-progress-card">
      <div className="flex justify-between items-center mb-1">
        <div className="flex items-center gap-3">
          <div className="fa-solid fa-calendar text-xl text-[var(--primary-color)]"></div>
          <h2 className="text-lg font-semibold text-[var(--text-primary)]">今日学习进度</h2>
        </div>
        <div className="text-2xl font-bold text-[var(--primary-color)]">
          {completed}<span className="text-base text-[var(--text-secondary)]">/{total} 单词</span>
        </div>
      </div>

      <div className="text-sm text-[var(--text-secondary)] mb-4">
        {dateString} · 已学习 {completed}/{total} 个单词
      </div>

      <div className="relative w-full h-3 bg-gray-200 dark:bg-gray-700 rounded-full">
        <div 
          className="absolute top-0 left-0 h-full rounded-full bg-gradient-to-r from-blue-400 to-green-400"
          style={{ width: `${percentage}%`, transition: 'width 0.5s ease-in-out' }}
        ></div>
        <div
          className="absolute top-1/2 w-5 h-5 bg-white border-2 border-blue-400 rounded-full shadow-md -translate-y-1/2"
          style={{ left: `calc(${percentage}% - 10px)`, transition: 'left 0.5s ease-in-out' }}
        ></div>
      </div>

      <div className="flex justify-between items-center mt-3 text-sm">
        <div className="text-[var(--text-secondary)]">
          <span className="fa-solid fa-bullseye mr-1.5"></span>
          打卡目标: {total} 词
        </div>
        <div className="text-orange-500 font-semibold flex items-center gap-1">
          <span className="fa-solid fa-fire"></span>
          连续{streak}天
        </div>
      </div>
    </div>
  );
}