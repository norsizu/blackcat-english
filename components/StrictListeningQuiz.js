// components/StrictListeningQuiz.js
// 模拟考试专用 - 听力测试 (严格模式: 1次机会，无提示)

function StrictListeningQuiz({ word, allWords, onResult }) {
    const [options, setOptions] = React.useState([]);
    const [selected, setSelected] = React.useState(null);
    const [isPlaying, setIsPlaying] = React.useState(false);
    const [processed, setProcessed] = React.useState(false); // 是否已处理结果
    const [resultCorrect, setResultCorrect] = React.useState(null);

    React.useEffect(() => {
        // Init options
        const wrongOptions = allWords.filter(w => w.id !== word.id)
            .map(w => w.translation)
            .sort(() => Math.random() - 0.5)
            .slice(0, 3);

        // Ensure we have 3 wrongs even if pool is small (duplicate if needed for UI, but usually pool > 10)
        // If pool is super small, this might crash or duplicate. 
        // Mock Exam enforces > 30 words so we are safe.

        const allOptions = [...wrongOptions, word.translation].sort(() => Math.random() - 0.5);
        setOptions(allOptions);
        setSelected(null);
        setProcessed(false);
        setResultCorrect(null);
        playAudio();
    }, [word]);

    const playAudio = async () => {
        if (isPlaying || !word.word_audio) return;
        setIsPlaying(true);
        try { await window.AudioService.play(word.word_audio); } catch (e) { }
        setIsPlaying(false);
    };

    const handleSelect = (opt) => {
        if (processed) return;

        setSelected(opt);
        setProcessed(true);

        const isCorrect = opt === word.translation;
        setResultCorrect(isCorrect);

        // Immediate Feedback & Go Next
        if (window.AudioService) {
            window.AudioService.play(isCorrect ? 'click' : 'error'); // Strict mode maybe just click? Or feedback? 
            // User said "Wrong is wrong, directly next question". 
            // Usually a slight pause to see what happened is good.
        }

        // Delay slightly so user feels the click
        setTimeout(() => {
            onResult(isCorrect);
        }, 620);
    };

    return (
        <div className="max-w-3xl mx-auto h-full min-h-0 p-1 animate-fade-in relative flex flex-col overflow-hidden">
            {/* Header / Audio Button */}
            <div className="bento-card bg-white border-[#E0E7FF]/50 text-center mb-3">
                <p className="text-xs font-black text-[var(--accent-tertiary)] uppercase tracking-widest mb-4">
                    Listening Check (Strict)
                </p>
                <button
                    onClick={playAudio}
                    disabled={isPlaying}
                    className="btn-tertiary w-24 h-24 rounded-[32px] shadow-float mx-auto group active:scale-95 transition-transform flex items-center justify-center"
                >
                    <i className={`fa-solid ${isPlaying ? 'fa-spinner fa-spin' : 'fa-volume-high'} text-4xl`}></i>
                </button>
            </div>

            {/* Options */}
            <div className="grid grid-cols-2 gap-2.5 flex-1 min-h-0 overflow-y-auto custom-scrollbar pb-1">
                {options.map((opt, i) => {
                    const isCorrectOpt = opt === word.translation;
                    const isSelectedOpt = opt === selected;
                    let style = 'bg-white border-[var(--border-soft)] text-[var(--text-main)] hover:bg-[var(--bg-canvas)]';
                    if (!processed && isSelectedOpt) {
                        style = 'bg-[#EEF3FF] border-[#5F7BFF] text-[#4059D8] ring-2 ring-[#AFC0FF] shadow-sm';
                    }
                    if (processed) {
                        if (isCorrectOpt) {
                            style = 'bg-[#D1F2EB] border-[#1DD1A1] text-[#0F9C73]';
                        } else if (isSelectedOpt && !isCorrectOpt) {
                            style = 'bg-[#FFF1F1] border-[#EF4444] text-[#C81E1E]';
                        } else {
                            style = 'bg-white border-[var(--border-soft)] text-[var(--text-muted)] opacity-70';
                        }
                    }

                    return (
                        <button
                            key={i}
                            onClick={() => handleSelect(opt)}
                            disabled={processed}
                            className={`min-h-[72px] p-4 rounded-2xl font-bold text-base md:text-lg text-left border-2 transition-all tap-scale ${style}`}
                        >
                            <div className="flex justify-between items-center">
                                <span>{opt}</span>
                                {processed && isCorrectOpt && <i className="fa-solid fa-circle-check"></i>}
                                {processed && isSelectedOpt && !isCorrectOpt && <i className="fa-solid fa-circle-xmark"></i>}
                                {!processed && isSelectedOpt && <i className="fa-solid fa-circle-dot text-[#5F7BFF]"></i>}
                            </div>
                        </button>
                    );
                })}
            </div>

            <div className="h-8 flex items-center justify-center">
                {processed && (
                    <span className={`px-3 py-1 rounded-xl border-2 font-black text-sm ${
                        resultCorrect ? 'bg-[#E9FBF6] border-[#7EE3C4] text-[#0F9C73]' : 'bg-[#FFF3F3] border-[#FFBABA] text-[#C94A4A]'
                    }`}>
                        {resultCorrect ? '🙂 选对了' : '🙁 选错了'}
                    </span>
                )}
            </div>
        </div>
    );
}

window.StrictListeningQuiz = StrictListeningQuiz;
