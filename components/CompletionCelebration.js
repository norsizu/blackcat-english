// components/CompletionCelebration.js (罗小黑优化最终完整版)

function CompletionCelebration({ progress, onContinue, taskType = 'checkin', badgeUnlocked = false, unitCompleted = false }) {
  try {
    const [rewardImage, setRewardImage] = React.useState('');
    const [isLightboxOpen, setIsLightboxOpen] = React.useState(false);

    React.useEffect(() => {
      // 1. 随机选择一张奖励图片
      const randomImageId = Math.floor(Math.random() * 48) + 1;
      const paddedId = String(randomImageId).padStart(2, '0');
      const imageUrl = `pic/${paddedId}.jpg`;
      setRewardImage(imageUrl);

      // ✨ 播放任务完成音频（使用优先级系统）✨
      // 优先级: 徽章解锁 > 单元完成 > 任务完成
      if (window.AudioService && window.AudioService.playCompletion) {
        window.AudioService.playCompletion(taskType, { badgeUnlocked, unitCompleted });
      }
    }, []); // 空依赖数组确保只在组件首次加载时执行

    const openLightbox = () => setIsLightboxOpen(true);
    const closeLightbox = () => setIsLightboxOpen(false);

    return (
      <div className="text-center space-y-8 relative" data-name="completion-celebration">

        {/* 主要庆祝内容 */}
        <div className="relative z-10">
          <img src="pic/new_assets/02.jpg" alt="庆祝" className="w-32 h-32 mx-auto mb-4" />

          <h1 className="text-4xl font-bold text-[var(--text-primary)] mb-4">
            🎉 今日打卡成功！
          </h1>
          <p className="text-lg text-[var(--text-secondary)] mb-8">
            恭喜你获得一张特别奖励卡片！点击卡片查看大图。
          </p>

          <div
            className="max-w-md mx-auto rounded-xl shadow-lg overflow-hidden cursor-pointer transform hover:scale-105 transition-transform duration-300"
            onClick={openLightbox}
          >
            <img src={rewardImage} alt="奖励图片" className="w-full h-auto object-cover" />
          </div>

          <div className="mt-8">
            <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl shadow-[var(--shadow-md)] p-6 max-w-md mx-auto mb-8">
              <h2 className="text-xl font-semibold text-[var(--text-primary)] mb-4">今日成就</h2>
              <div className="space-y-3">
                <div className="flex items-center justify-between"><span className="text-[var(--text-secondary)]">完成单词学习</span><span className="font-bold text-[var(--success-color)]">{progress.completed} 个</span></div>
                <div className="flex items-center justify-between"><span className="text-[var(--text-secondary)]">学习时长</span><span className="font-bold text-[var(--primary-color)]">约 {progress.completed * 2} 分钟</span></div>
                <div className="flex items-center justify-between"><span className="text-[var(--text-secondary)]">完成率</span><span className="font-bold text-[var(--success-color)]">100%</span></div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <button onClick={onContinue} className="btn-primary flex items-center space-x-2 justify-center">
                <div className="fa-solid fa-bolt text-xl" /><span>继续挑战</span>
              </button>
              <button onClick={() => window.location.reload()} className="btn-secondary flex items-center space-x-2 justify-center">
                <div className="fa-solid fa-calendar text-xl" /><span>明日再来</span>
              </button>
            </div>
          </div>
        </div>

        {/* 灯箱 (Lightbox) 弹窗 */}
        {isLightboxOpen && (
          <div
            className="fixed inset-0 bg-black bg-opacity-80 backdrop-blur-md flex items-center justify-center z-50"
            onClick={closeLightbox}
          >
            <div className="relative max-w-[90vw] max-h-[90vh] p-4">
              <img
                src={rewardImage}
                alt="奖励大图"
                className="w-auto h-auto max-w-full max-h-full object-contain rounded-lg shadow-2xl"
              />
              <button
                onClick={closeLightbox}
                className="absolute -top-2 -right-2 bg-white text-black rounded-full w-8 h-8 flex items-center justify-center text-xl font-bold hover:scale-110 transition-transform"
                title="关闭"
              >
                ×
              </button>
            </div>
          </div>
        )}
      </div>
    );
  } catch (error) {
    console.error('CompletionCelebration component error:', error);
    return null;
  }
}