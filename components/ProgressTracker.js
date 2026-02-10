// components/ProgressTracker.js (最终美化版)

function ProgressTracker({ progress }) {
  try {
    const { completed, total } = progress || { completed: 0, total: 10 };
    const percentage = total > 0 ? Math.round((completed / total) * 100) : 0;
    
    const getEncouragementMessage = () => {
      if (completed === 0) return "开始今天的学习之旅吧！";
      if (completed >= total) return "今日任务已完成，太棒了！ 🎉";
      return `已完成 ${completed} 个，继续加油！`;
    };

    return (
      <div 
        className="bg-[var(--surface)] border border-[var(--border)] rounded-full shadow-sm p-2 w-full max-w-2xl mx-auto" 
        data-name="progress-tracker"
      >
        <div className="flex items-center justify-between space-x-4">
          
          {/* 左侧：进度环和信息 */}
          <div className="flex-grow flex items-center space-x-3 pl-2">
            <div className="relative flex-shrink-0">
              <svg className="w-8 h-8" viewBox="0 0 36 36">
                <path
                  className="stroke-current text-gray-200 dark:text-gray-700"
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  fill="none"
                  strokeWidth="3.5"
                />
                <path
                  className="progress-ring stroke-current text-[var(--primary-color)] transition-all duration-500"
                  strokeDasharray={`${percentage}, 100`}
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  fill="none"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center">
                 <div className={`fa-solid ${completed >= total ? 'fa-check' : 'fa-fire'} text-sm text-[var(--primary-color)]`} />
              </div>
            </div>
            
            <p className="text-sm text-[var(--text-secondary)] hidden sm:block">
              {getEncouragementMessage()}
            </p>
          </div>
          
          {/* 右侧：数字进度 */}
          <div className="flex-shrink-0 bg-[var(--background)] border border-[var(--border)] rounded-full px-3 py-1 text-sm font-medium">
            <span className="text-[var(--text-primary)]">{completed}</span>
            <span className="text-gray-400"> / {total}</span>
          </div>
        </div>
      </div>
    );
  } catch (error) {
    console.error('ProgressTracker component error:', error);
    return null;
  }
}