// components/MatchingGame.js - 单词选项匹配（逐题模式）
// 玩法: 每次显示一个英文单词，选择正确中文选项

function MatchingGame({ words, onComplete, onExit, strictMode = false, onAnswer, embedded = false }) {
    const [quizWords, setQuizWords] = React.useState([]);
    const [currentIndex, setCurrentIndex] = React.useState(0);
    const [options, setOptions] = React.useState([]);
    const [selectedOption, setSelectedOption] = React.useState(null);
    const [locked, setLocked] = React.useState(false);
    const [isCorrect, setIsCorrect] = React.useState(null);
    const [gameWon, setGameWon] = React.useState(false);
    const [stats, setStats] = React.useState({ correct: 0, wrong: 0 });

    // 工具函数：洗牌
    const shuffle = (arr) => [...arr].sort(() => Math.random() - 0.5);

    // 初始化题目
    React.useEffect(() => {
        const uniqueWords = [];
        const seen = new Set();

        words.forEach((w) => {
            const key = `${w.word}__${w.translation}`;
            if (!seen.has(key)) {
                seen.add(key);
                uniqueWords.push(w);
            }
        });

        const limit = Math.min(8, uniqueWords.length);
        setQuizWords(shuffle(uniqueWords).slice(0, limit));
        setCurrentIndex(0);
        setOptions([]);
        setSelectedOption(null);
        setLocked(false);
        setIsCorrect(null);
        setGameWon(false);
        setStats({ correct: 0, wrong: 0 });
    }, [words]);

    const currentWord = quizWords[currentIndex];

    // 生成当前题选项
    React.useEffect(() => {
        if (!currentWord) return;

        const allTranslations = Array.from(new Set(
            words.map(w => w.translation).filter(Boolean)
        ));

        const distractors = shuffle(
            allTranslations.filter(t => t !== currentWord.translation)
        );

        const optionCount = Math.min(4, Math.max(2, allTranslations.length));
        const generated = shuffle([
            currentWord.translation,
            ...distractors.slice(0, Math.max(0, optionCount - 1))
        ]);

        setOptions(generated);
        setSelectedOption(null);
        setLocked(false);
        setIsCorrect(null);
    }, [currentWord, words]);

    const handleSelect = (opt) => {
        if (locked || !currentWord) return;

        const correct = opt === currentWord.translation;
        setSelectedOption(opt);
        setIsCorrect(correct);
        setLocked(true);
        setStats(prev => ({
            correct: prev.correct + (correct ? 1 : 0),
            wrong: prev.wrong + (correct ? 0 : 1)
        }));

        if (window.AudioService) {
            window.AudioService.play(correct ? 'success' : 'error');
        }

        if (typeof onAnswer === 'function') {
            onAnswer(correct, currentIndex + 1, quizWords.length, currentWord);
        }
    };

    const handleNext = () => {
        if (currentIndex < quizWords.length - 1) {
            setCurrentIndex(prev => prev + 1);
            return;
        }

        setGameWon(true);
        if (window.AudioService && window.AudioService.playCompletion) {
            // 连连看通常是打卡流程的一部分
            window.AudioService.playCompletion('checkin');
        }
    };

    if (gameWon) {
        return (
            <div className={`${embedded ? 'h-full min-h-0 px-2 pt-8 pb-4 overflow-y-auto custom-scrollbar' : 'min-h-[50vh]'} flex flex-col items-center justify-center animate-fade-in`}>
                <div className="w-24 h-24 bg-[#1DD1A1] rounded-full flex items-center justify-center mb-5 shadow-md">
                    <i className="fa-solid fa-check text-5xl text-white"></i>
                </div>
                <h2 className="text-3xl font-black text-[var(--text-main)] mb-2">连线完成!</h2>
                <p className="text-[var(--text-muted)] mb-1">本轮共 {quizWords.length} 题</p>
                <p className="text-sm font-bold text-[#10AC84] mb-0.5">正确 {stats.correct} 题</p>
                <p className="text-sm font-bold text-[#FF7675] mb-5">错误 {stats.wrong} 题</p>
                <button onClick={onComplete} className="btn-playful w-full max-w-[420px] h-[74px] text-[30px] mt-3">
                    继续下一步 <i className="fa-solid fa-arrow-right ml-2"></i>
                </button>
            </div>
        );
    }

    if (!currentWord) {
        return (
            <div className="min-h-[40vh] flex items-center justify-center text-[var(--text-muted)] font-bold">
                暂无可用题目
            </div>
        );
    }

    const progressPercent = ((currentIndex + 1) / Math.max(1, quizWords.length)) * 100;

    return (
        <div className={`w-full ${embedded ? 'max-w-3xl' : 'max-w-md'} mx-auto animate-fade-in flex flex-col ${embedded ? 'h-full min-h-0 p-1 overflow-hidden' : 'min-h-[620px] p-2'}`}>
            {!embedded && (
                <header className="flex justify-between items-center mb-6">
                    <button onClick={onExit} className="btn-ghost w-10 h-10">
                        <i className="fa-solid fa-xmark text-xl"></i>
                    </button>
                    <h2 className="text-xl font-black text-[var(--text-main)]">单词连连看 🧩</h2>
                    <div className="w-10"></div>
                </header>
            )}

            {!embedded && (
                <div className="mb-5">
                    <div className="flex justify-between items-center mb-2">
                        <span className="text-xs font-black text-[var(--text-muted)] uppercase tracking-widest">
                            题目 {currentIndex + 1} / {quizWords.length}
                        </span>
                        <div className="flex gap-2">
                            <span className="px-2 py-0.5 rounded-lg bg-[#D1F2EB] text-[#10AC84] text-[10px] font-black">{stats.correct} 对</span>
                            <span className="px-2 py-0.5 rounded-lg bg-[#FFF5F5] text-[#FF7675] text-[10px] font-black">{stats.wrong} 错</span>
                        </div>
                    </div>
                    <div className="h-2.5 bg-white border border-[var(--border-soft)] rounded-full overflow-hidden shadow-inner">
                        <div
                            className="h-full bg-gradient-to-r from-[#A29BFE] to-[#48CAE4] transition-all duration-400 ease-out"
                            style={{ width: `${progressPercent}%` }}
                        />
                    </div>
                </div>
            )}

            <div className={`bento-card bg-white border-[#E0E7FF]/50 text-center ${embedded ? 'mb-3 min-h-[108px]' : 'mb-6 min-h-[150px]'} flex flex-col justify-center`}>
                <p className="text-xs font-black text-[#A29BFE] uppercase tracking-widest mb-3">选择正确中文</p>
                <p className={`${embedded ? 'text-3xl' : 'text-4xl'} font-black text-[var(--text-main)]`}>{currentWord.word}</p>
            </div>

            <div className={`grid grid-cols-2 ${embedded ? 'gap-2.5 mb-3 flex-1 min-h-0 overflow-y-auto custom-scrollbar' : 'gap-3 mb-6'}`}>
                {options.map((opt) => {
                    const isRightOption = opt === currentWord.translation;
                    const isPicked = selectedOption === opt;

                    let style = 'bg-white border-2 border-[var(--border-soft)] text-[var(--text-main)] hover:border-[var(--accent-primary)] hover:bg-[var(--bg-canvas)]';
                    if (locked) {
                        if (isRightOption) {
                            style = 'bg-[#D1F2EB] border-[#1DD1A1] text-[#10AC84]';
                        } else if (isPicked && !isRightOption) {
                            style = strictMode
                                ? 'bg-[#FFF5F5] border-[#FF7675] text-[#FF7675]'
                                : 'bg-[#FFF5F5] border-[#FF7675] text-[#FF7675] animate-shake';
                        } else {
                            style = 'bg-white border-2 border-[var(--border-soft)] text-[var(--text-muted)] opacity-60';
                        }
                    }

                    return (
                        <button
                            key={opt}
                            onClick={() => handleSelect(opt)}
                            disabled={locked}
                            className={`${embedded ? 'min-h-[60px] text-base p-2.5' : 'min-h-[72px] text-lg p-3'} rounded-2xl font-black transition-all active:scale-95 ${style}`}
                        >
                            {opt}
                        </button>
                    );
                })}
            </div>

            <div className={`${embedded ? 'h-[40px]' : 'h-[72px]'} flex items-center justify-center mb-2`}>
                {locked && (
                    <p className={`font-black text-lg ${isCorrect ? 'text-[#10AC84]' : 'text-[#FF7675]'}`}>
                        {isCorrect ? '答对了！' : '这题答错了'}
                    </p>
                )}
            </div>

            <div className="mt-auto">
                {!locked ? (
                    <button disabled className={`w-full ${embedded ? 'py-4 text-base' : 'py-5 text-lg'} rounded-2xl font-black bg-[var(--bg-canvas)] text-[var(--text-muted)] opacity-70`}>
                        请选择一个答案
                    </button>
                ) : (
                    <button
                        onClick={handleNext}
                        className={`w-full ${embedded ? 'py-4 text-lg' : 'py-5 text-xl'} rounded-2xl font-black ${isCorrect ? 'btn-playful' : 'bg-[#FFF5F5] border-2 border-[#FFB3B3] text-[#FF7675]'}`}
                    >
                        下一题 <i className="fa-solid fa-arrow-right ml-2"></i>
                    </button>
                )}
            </div>
        </div>
    );
}

window.MatchingGame = MatchingGame;
