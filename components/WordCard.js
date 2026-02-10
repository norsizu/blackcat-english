// components/WordCard.js - 重构版（移除评分，改为跟读计数）

function WordCard({ wordData, readCount, onReadComplete, showContinueButton, onContinue, requiredReads = 3 }) {
  try {
    if (!wordData) {
      console.warn("WordCard received undefined wordData prop.");
      return null;
    }

    const { word, translation, phonetic, word_audio, image } = wordData;

    const [isFlipped, setIsFlipped] = React.useState(false);
    const [isPlaying, setIsPlaying] = React.useState(false);

    // Reset state when word changes
    React.useEffect(() => {
      setIsFlipped(false);
    }, [word]);

    // 播放音频
    const handlePlayAudio = async () => {
      if (isPlaying) return;
      setIsPlaying(true);
      try {
        await window.AudioService.play(word_audio);
      } catch (error) {
        console.error('播放音频失败:', error);
      } finally {
        setIsPlaying(false);
      }
    };

    // 跟读完成
    const handleReadDone = () => {
      if (readCount < requiredReads) {
        onReadComplete();
      }
    };

    const isComplete = readCount >= requiredReads;

    return (
      <div className="flex flex-col items-center" data-name="word-card">
        {/* 进度指示器 */}
        <div className="flex items-center space-x-2 mb-6">
          <span className="text-[var(--text-secondary)]">跟读进度:</span>
          {Array.from({ length: requiredReads }, (_, i) => (
            <div key={i} className={`w-4 h-4 rounded-full transition-all ${i < readCount ? 'bg-[var(--success-color)] scale-110' : 'bg-[var(--border)]'}`} />
          ))}
        </div>

        <div className="flex flex-col lg:flex-row items-stretch justify-center gap-8 w-full max-w-4xl">
          {/* 单词卡片 */}
          <div className="flex flex-col items-center space-y-6 w-full lg:w-[400px]">
            <div className="relative w-full h-64 mx-auto group">
              <div className={`card-flip w-full h-full cursor-pointer ${isFlipped ? 'flipped' : ''}`} onClick={() => setIsFlipped(!isFlipped)}>
                {/* 正面：英文 + 可选图片 */}
                <div className="card-front bg-[var(--surface)] border border-[var(--border)] rounded-xl shadow-lg p-6 flex flex-col items-center justify-center text-center">
                  {image && <img src={image} alt={word} className="w-24 h-24 object-contain mb-4" />}
                  <h2 className="text-5xl font-bold text-[var(--text-primary)]">{word}</h2>
                  {phonetic && <p className="text-lg text-[var(--text-secondary)] mt-2">{phonetic}</p>}
                  <div className="absolute bottom-4 flex items-center space-x-1.5 text-xs text-gray-400 opacity-60 group-hover:opacity-100 transition-opacity">
                    <i className="fa-solid fa-hand-pointer"></i><span>点击翻看释义</span>
                  </div>
                </div>
                {/* 背面：中文释义 */}
                <div className="card-back bg-gradient-to-br from-indigo-500 to-purple-600 rounded-xl shadow-lg p-6 flex flex-col items-center justify-center text-white text-center">
                  <h3 className="text-4xl font-medium">{translation}</h3>
                  <p className="text-xl text-indigo-200 mt-4">{word}</p>
                  {phonetic && <p className="text-lg text-indigo-300 mt-2">{phonetic}</p>}
                </div>
              </div>
            </div>

            {/* 操作按钮 */}
            <div className="flex space-x-4">
              <button
                onClick={handlePlayAudio}
                disabled={isPlaying}
                className="btn-secondary flex items-center space-x-2 disabled:opacity-50"
              >
                <i className={`fa-solid fa-volume-high text-xl ${isPlaying ? 'text-[var(--primary-color)] animate-pulse' : ''}`}></i>
                <span>{isPlaying ? '播放中...' : '听发音'}</span>
              </button>

              <button
                onClick={handleReadDone}
                disabled={isComplete}
                className={`flex items-center space-x-2 px-6 py-3 rounded-lg font-medium transition-all duration-200 ${isComplete
                    ? 'bg-[var(--success-color)] text-white cursor-default'
                    : 'btn-primary hover:scale-105'
                  }`}
              >
                <i className={`${isComplete ? 'fa-solid fa-circle-check' : 'fa-solid fa-microphone'} text-xl`}></i>
                <span>{isComplete ? '已完成' : `已跟读 (${readCount}/${requiredReads})`}</span>
              </button>
            </div>
          </div>

          {/* 右侧提示区 */}
          <div className="w-full lg:flex-1 flex flex-col">
            <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl w-full h-64 flex flex-col justify-center items-center p-6">
              {isComplete ? (
                <div className="text-center space-y-4">
                  <div className="w-20 h-20 rounded-full bg-[var(--success-color)] flex items-center justify-center mx-auto">
                    <i className="fa-solid fa-check text-4xl text-white"></i>
                  </div>
                  <p className="text-xl font-medium text-[var(--success-color)]">单词跟读完成!</p>
                  <p className="text-[var(--text-secondary)]">点击下方按钮进入例句练习</p>
                </div>
              ) : (
                <div className="text-center space-y-4">
                  <div className="w-16 h-16 rounded-full bg-[var(--primary-color)] bg-opacity-20 flex items-center justify-center mx-auto">
                    <i className="fa-solid fa-headphones text-3xl text-[var(--primary-color)]"></i>
                  </div>
                  <p className="text-lg text-[var(--text-primary)]">请听发音并跟读 {requiredReads} 次</p>
                  <p className="text-sm text-[var(--text-secondary)]">
                    1. 点击"听发音"听单词发音<br />
                    2. 大声跟读单词<br />
                    3. 点击"已跟读"按钮确认
                  </p>
                </div>
              )}
            </div>

            {/* 继续按钮 */}
            <div className={`transition-all duration-300 w-full mt-6 ${showContinueButton ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
              <button onClick={onContinue} className="btn-primary w-full text-lg py-4">
                进入例句练习 →
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  } catch (error) {
    console.error('WordCard component error:', error);
    return null;
  }
}

window.WordCard = WordCard;