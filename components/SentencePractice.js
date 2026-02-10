// components/SentencePractice.js (使用“手动模式”的最终修复版)

function SentencePractice({ wordData, successCount, onAttempt, showContinueButton, onContinue, successThreshold }) {
  try {
    if (!wordData) {
      console.warn("SentencePractice received undefined wordData prop. Rendering nothing.");
      return null;
    }

    // ✨ 注意：这里的 props 应该是关于句子的
    const { sentence, sentence_translation, sentence_audio } = wordData;

    // --- 状态管理 ---
    const [isFlipped, setIsFlipped] = React.useState(false);
    const [isRecording, setIsRecording] = React.useState(false);
    const [isPlaying, setIsPlaying] = React.useState(false);
    const [isAssessing, setIsAssessing] = React.useState(false);
    const [isFeedbackPlaying, setIsFeedbackPlaying] = React.useState(false);
    const [lastScore, setLastScore] = React.useState(null);
    const [assessingGif, setAssessingGif] = React.useState('pic/new_assets/10.jpg');
    // ✨ 新增 state，用于保存手动录音器实例
    const [manualRecorder, setManualRecorder] = React.useState(null);
    const [inlineNotice, setInlineNotice] = React.useState('');
    const noticeTimerRef = React.useRef(null);

    const showInlineNotice = React.useCallback((message, durationMs = 2600) => {
      if (!message) return;
      if (noticeTimerRef.current) {
        clearTimeout(noticeTimerRef.current);
      }
      setInlineNotice(message);
      noticeTimerRef.current = setTimeout(() => {
        setInlineNotice('');
        noticeTimerRef.current = null;
      }, durationMs);
    }, []);

    // 重置状态
    React.useEffect(() => {
      setIsFlipped(false);
      setLastScore(null);
    }, [sentence]);

    React.useEffect(() => {
      return () => {
        if (noticeTimerRef.current) {
          clearTimeout(noticeTimerRef.current);
        }
      };
    }, []);

    // ✨ 音频预加载
    React.useEffect(() => {
      if (sentence_audio) {
        // ✨ 使用全局变量
        window.AudioPreloader.preloadAudios([
          `practice/${sentence_audio}`,
          'audio/feedback_90plus.mp3',
          'audio/feedback_80plus.mp3',
          'audio/feedback_70plus.mp3',
          'audio/feedback_60plus.mp3',
          'audio/feedback_fail.mp3',
          'audio/sentence_complete.mp3',
          'audio/error_network.mp3'
        ]);
      }
    }, [sentence_audio]);

    // 播放范例读音
    const handlePlayAudio = async () => {
      if (isPlaying || isRecording || isAssessing || isFeedbackPlaying) return;
      setIsPlaying(true);
      try {
        const fullAudioPath = `practice/${sentence_audio}`;
        // ✨ 使用全局变量
        await window.SpeechService.playPracticeAudio(fullAudioPath);
      } catch (error) {
        console.error('播放音频失败:', error);
      } finally {
        setIsPlaying(false);
      }
    };

    // ✨ --- 这是为句子练习设计的、完全手动的录音流程 --- ✨
    const handleToggleRecording = async () => {
      if (!isRecording) {
        // --- 步骤 1: 开始手动录音 ---
        try {
          setLastScore(null);
          setIsRecording(true);
          // ✨ 调用手动模式
          const recorder = await window.SpeechService.startManualRecording();
          setManualRecorder(recorder);
        } catch (error) {
          console.error("开始手动录音失败:", error);
          showInlineNotice("无法启动录音，请检查麦克风权限。");
          setIsRecording(false);
        }
      } else {
        // --- 步骤 2: 停止手动录音并评估 ---
        if (!manualRecorder) return; // 安全检查

        setIsRecording(false);
        setIsAssessing(true);
        const randomId = Math.floor(Math.random() * 23) + 1;
        const paddedId = String(randomId).padStart(2, '0');
        setAssessingGif(`pic/new_assets/${paddedId}.jpg`);

        try {
          // 停止录音，获取音频 Blob
          const recordingResult = await manualRecorder.stop();

          // 将 Blob 和参考文本发送去评估
          const assessment = await window.SpeechService.assessAudioBlob(sentence, recordingResult);

          // --- 后续处理逻辑与 WordCard 类似 ---
          setLastScore(assessment);
          setIsFeedbackPlaying(true);
          const isSuccess = assessment.overallScore >= 70;

          let feedbackAudioFile = '';
          if (assessment.overallScore >= 90) feedbackAudioFile = 'feedback_90plus.mp3';
          else if (assessment.overallScore >= 80) feedbackAudioFile = 'feedback_80plus.mp3';
          else if (assessment.overallScore >= 70) feedbackAudioFile = 'feedback_70plus.mp3';
          else if (assessment.overallScore >= 60) feedbackAudioFile = 'feedback_60plus.mp3';
          else feedbackAudioFile = 'feedback_fail.mp3';

          if (window.audioService) {
            await window.audioService.playCharacterSound('audio/' + feedbackAudioFile);
          }

          onAttempt(isSuccess);

          if (isSuccess && (successCount + 1) >= successThreshold) {
            if (window.audioService) {
              await window.audioService.playCharacterSound('audio/sentence_complete.mp3');
            }
          }
        } catch (error) {
          console.error("停止录音或评估时出错:", error);
          setLastScore({ error: error.message || "评估失败，请重试。" });
          if (window.audioService) {
            await window.audioService.playCharacterSound('audio/error_network.mp3');
          }
          onAttempt(false);
        } finally {
          setIsAssessing(false);
          setIsFeedbackPlaying(false);
          setManualRecorder(null); // 清理录音器实例
        }
      }
    };

    // ✨ JSX 结构保持不变，但现在由正确的逻辑驱动
    return (
      <div className="flex flex-col items-center" data-name="sentence-practice-refactored">
        {inlineNotice && (
          <div className="w-full max-w-3xl mb-4 rounded-2xl border-2 border-[#ffd596] bg-[#fff7e8] text-[#9b6400] px-4 py-3">
            <div className="flex items-center gap-2">
              <i className="fa-solid fa-triangle-exclamation"></i>
              <p className="text-sm font-black">{inlineNotice}</p>
            </div>
          </div>
        )}
        <div className="flex items-center space-x-2 mb-6">
          <span className="text-[var(--text-secondary)]">句子进度:</span>
          {Array.from({ length: successThreshold }, (_, i) => (
            <div key={i} className={`w-3 h-3 rounded-full ${i < successCount ? 'bg-[var(--success-color)]' : 'bg-[var(--border)]'}`} />
          ))}
        </div>
        <div className="flex flex-col lg:flex-row items-stretch justify-center gap-8 w-full max-w-5xl">
          <div className="flex flex-col items-center space-y-6 w-full lg:w-[450px]">
            <div className="relative w-full h-60 mx-auto group">
              <div className={`card-flip w-full h-full cursor-pointer ${isFlipped ? 'flipped' : ''}`} onClick={() => setIsFlipped(!isFlipped)}>
                <div className="card-front bg-[var(--surface)] border border-[var(--border)] rounded-xl shadow-md p-6 flex flex-col items-center justify-center text-center">
                  <h2 className="text-2xl lg:text-3xl font-medium text-[var(--text-primary)] leading-relaxed">{sentence}</h2>
                  <div className="absolute bottom-4 flex items-center space-x-1.5 text-xs text-gray-400 opacity-60 group-hover:opacity-100 transition-opacity">
                    <i className="fa-solid fa-hand-pointer"></i><span>点击翻看翻译</span>
                  </div>
                </div>
                <div className="card-back bg-[var(--primary-color)] rounded-xl shadow-md p-6 flex flex-col items-center justify-center text-white text-center">
                  <h3 className="text-2xl font-medium leading-relaxed">{sentence_translation}</h3>
                  <p className="text-base text-indigo-300 opacity-80 mt-4 leading-relaxed">{sentence}</p>
                </div>
              </div>
            </div>
            <div className="flex space-x-4">
              <button onClick={handlePlayAudio} disabled={isPlaying || isRecording || isAssessing || isFeedbackPlaying} className="btn-secondary flex items-center space-x-2 disabled:opacity-50">
                <div className={`fa-solid fa-volume-high text-xl ${isPlaying ? 'text-[var(--primary-color)]' : 'text-[var(--text-primary)]'}`} />
                <span>{isPlaying ? '播放中...' : '听发音'}</span>
              </button>
              <button onClick={handleToggleRecording} disabled={isAssessing || isFeedbackPlaying || successCount >= successThreshold} className={`flex items-center space-x-2 px-6 py-3 rounded-lg font-medium transition-all duration-200 disabled:opacity-50 disabled:cursor-wait ${isRecording ? 'bg-red-500 text-white hover:bg-red-600' : 'btn-primary'}`}>
                <div className={`fa-solid fa-microphone text-xl ${isRecording ? 'animate-pulse' : ''} ${isAssessing || isFeedbackPlaying ? 'hidden' : 'block'}`} />
                {(isAssessing || isFeedbackPlaying) && <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div>}
                <span>{isAssessing ? '评分中...' : (isFeedbackPlaying ? '反馈中...' : (isRecording ? '停止录音' : '开始录音'))}</span>
              </button>
            </div>
          </div>
          <div className="w-full lg:flex-1 flex flex-col">
            <div className="bg-[var(--surface)] border border-[var(--border)] rounded-lg w-full h-60 flex justify-center items-center">
              {isAssessing || isFeedbackPlaying ? (
                <div className="text-center">
                  <img src={assessingGif} alt="处理中..." className="w-20 h-20 mx-auto mb-2" />
                  <p className="text-[var(--text-secondary)]">{isAssessing ? '正在评估发音...' : '正在播放反馈...'}</p>
                </div>
              ) : lastScore ? (
                lastScore.error ?
                  (<div className="p-6 text-center text-red-500 flex flex-col items-center justify-center"><div className="fa-solid fa-triangle-exclamation text-3xl mb-2"></div><p>{lastScore.error}</p></div>) :
                  (window.DetailedScoreReport ? <DetailedScoreReport scoreData={lastScore} /> : <p>总分: {lastScore.overallScore}</p>)
              ) : (
                <div className="text-center text-[var(--text-secondary)] space-y-2">
                  <div className="fa-solid fa-star-half text-4xl text-gray-300"></div>
                  <p>请录音后在此查看评分</p>
                </div>
              )}
            </div>
            <div className={`transition-all duration-300 w-full mt-6 ${showContinueButton ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
              <button onClick={onContinue} disabled={isAssessing || isFeedbackPlaying} className="btn-primary w-full disabled:opacity-50">
                进入下一个练习
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  } catch (error) {
    console.error('SentencePractice component error:', error);
    return null;
  }
}
