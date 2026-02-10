// components/CategoryDetail.js (UI 优化版)

function CategoryDetail({ categoryName, subCategories, onSelectSubCategory, onBack, globalProgress, dailyProgress }) {
  const unit = categoryName === "高频词汇" ? "词汇" : "考点";
  const totalPoints = subCategories.reduce((acc, subCat) => acc + (subCat.words?.length || 0), 0);
  const completedPoints = subCategories.reduce((acc, subCat) => {
    return acc + (subCat.words?.filter(word => globalProgress[word.id]?.sentence_success_count >= 3).length || 0);
  }, 0);
  const percentage = totalPoints > 0 ? Math.round((completedPoints / totalPoints) * 100) : 0;

  return (
    <div>
      {/* ✨ --- 这是全新的顶部栏 --- ✨ */}
      <div className="flex justify-between items-center mb-6">
        {/* 左侧：返回按钮 */}
        <button onClick={onBack} className="btn-secondary flex items-center gap-2">
            <div className="fa-solid fa-arrow-left"></div>返回主页
        </button>
        {/* 右侧：分类标题和完成率 */}
        <div className="text-right">
          <h2 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)]">{categoryName}</h2>
          <p className="text-sm text-[var(--text-secondary)]">
            已完成 {completedPoints}/{totalPoints} 个{unit} 
            <span className="font-bold text-[var(--primary-color)] ml-2">{percentage}%</span>
          </p>
        </div>
      </div>

      {/* 每日学习进度卡片 */}
      <div className="mb-8">
        <DailyProgressCard progress={dailyProgress} />
      </div>

      {/* ✨ 移除了旧的分类总进度卡片，因为它已经被整合到顶部了 ✨ */}
      
      {/* 子分类网格 */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {subCategories.map(subCat => {
            const isCompleted = subCat.words?.every(word => globalProgress[word.id]?.sentence_success_count >= 3);
            return (
              <button key={subCat.subCategory} onClick={() => onSelectSubCategory(categoryName, subCat)} className={`p-4 rounded-xl border text-left transition-all hover:shadow-md hover:border-[var(--primary-color)] ${isCompleted ? 'bg-green-50 border-green-200 dark:bg-green-900/50' : 'bg-[var(--surface)]'}`}>
                  <div className="flex items-start justify-between">
                      <span className="font-bold text-[var(--text-primary)] pr-4">{subCat.subCategory}</span>
                      <div className={`flex-shrink-0 w-5 h-5 rounded-full border-2 flex items-center justify-center ${isCompleted ? 'bg-[var(--primary-color)] border-[var(--primary-color)]' : 'border-gray-300'}`}>
                          {isCompleted && <div className="fa-solid fa-check text-white text-xs"></div>}
                      </div>
                  </div>
                  <div className="mt-4 flex items-center justify-between text-xs text-[var(--text-secondary)]">
                      <span>{subCat.words?.length || 0} 词</span>
                      <span>{isCompleted ? '已完成' : '去学习'}</span>
                  </div>
              </button>
            )
        })}
      </div>
    </div>
  );
}