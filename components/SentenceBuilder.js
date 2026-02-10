// components/SentenceBuilder.js - 句子排序游戏

function SentenceBuilder({ sentence, translation, onCorrect, onError, onSkip, errorCount = 0, maxErrors = 3 }) {
    const [words, setWords] = React.useState([]);
    const [selected, setSelected] = React.useState([]);
    const [status, setStatus] = React.useState('building'); // building, showResult
    const [isCorrect, setIsCorrect] = React.useState(false);
    const [shake, setShake] = React.useState(false);

    // 初始化打乱的单词
    React.useEffect(() => {
        resetWords();
    }, [sentence]);

    const resetWords = () => {
        const wordList = sentence.split(/\s+/).map((w, i) => ({
            id: i,
            text: w,
            originalIndex: i
        }));
        const shuffled = [...wordList].sort(() => Math.random() - 0.5);
        setWords(shuffled);
        setSelected([]);
        setStatus('building');
        setIsCorrect(false);
    };

    // 点击单词添加到答案
    const handleWordClick = (word) => {
        if (status !== 'building') return;
        setWords(words.filter(w => w.id !== word.id));
        setSelected([...selected, word]);
    };

    // 点击已选单词移除
    const handleRemoveWord = (word) => {
        if (status !== 'building') return;
        setSelected(selected.filter(w => w.id !== word.id));
        setWords([...words, word]);
    };

    // 检查答案 - 只显示结果
    const checkAnswer = () => {
        const answer = selected.map(w => w.text).join(' ');
        const correct = sentence;
        const wasCorrect = answer === correct;

        setIsCorrect(wasCorrect);
        setStatus('showResult');

        if (!wasCorrect) {
            setShake(true);
            setTimeout(() => setShake(false), 500);
        }
    };

    // 点击继续
    const handleContinue = () => {
        if (isCorrect) {
            onCorrect();
        } else {
            if (errorCount + 1 >= maxErrors) {
                onSkip();
            } else {
                onError();
                resetWords();
            }
        }
    };

    return (
        <div className="flex flex-col items-center w-full max-w-2xl mx-auto p-6">
            {/* 错误计数 */}
            <div className="flex items-center space-x-2 mb-4">
                <span className="text-[var(--text-secondary)] text-sm">尝试次数:</span>
                {Array.from({ length: maxErrors }, (_, i) => (
                    <div
                        key={i}
                        className={`w-3 h-3 rounded-full ${i < errorCount ? 'bg-red-400' : 'bg-[var(--border)]'}`}
                    />
                ))}
            </div>

            {/* 中文翻译 */}
            <div className="bg-[var(--surface)] rounded-xl p-6 w-full text-center mb-6 shadow-lg">
                <p className="text-sm text-[var(--text-secondary)] mb-2">请将单词排列成正确的句子</p>
                <h2 className="text-xl font-medium text-[var(--text-primary)]">{translation}</h2>
            </div>

            {/* 答案区域 - 固定高度防止行跳动 */}
            <div
                className={`w-full h-[100px] bg-[var(--surface)] border-2 rounded-xl p-3 mb-4 flex flex-wrap gap-2 items-start content-start overflow-y-auto ${status === 'showResult' && isCorrect ? 'border-green-500 bg-green-50' :
                    status === 'showResult' && !isCorrect ? 'border-red-500 bg-red-50' :
                        'border-dashed border-[var(--border)]'
                    } ${shake ? 'animate-shake' : ''}`}
            >
                {selected.length === 0 ? (
                    <span className="text-[var(--text-secondary)] opacity-50">点击下方单词组成句子...</span>
                ) : (
                    selected.map((word) => (
                        <button
                            key={word.id}
                            onClick={() => handleRemoveWord(word)}
                            disabled={status !== 'building'}
                            className="px-4 py-2 bg-[var(--primary-color)] text-white rounded-lg font-medium hover:bg-[var(--primary-dark)] transition-all disabled:opacity-50"
                        >
                            {word.text}
                        </button>
                    ))
                )}
            </div>

            {/* 可选单词 - 固定高度防止行跳动 */}
            <div className="w-full h-[100px] flex flex-wrap gap-2 justify-center items-start content-start overflow-y-auto mb-4">
                {words.map(word => (
                    <button
                        key={word.id}
                        onClick={() => handleWordClick(word)}
                        disabled={status !== 'building'}
                        className="px-4 py-2 bg-[var(--surface)] border border-[var(--border)] rounded-lg font-medium hover:bg-[var(--border)] hover:border-[var(--primary-color)] transition-all disabled:opacity-30"
                    >
                        {word.text}
                    </button>
                ))}
            </div>

            {/* 结果显示 */}
            {status === 'showResult' && (
                <div className="text-center mb-4">
                    {isCorrect ? (
                        <p className="text-green-500 text-xl font-medium">🎉 正确!</p>
                    ) : (
                        <p className="text-red-500">
                            {errorCount + 1 >= maxErrors ? (
                                <span>正确答案: <strong>{sentence}</strong></span>
                            ) : (
                                '顺序不对，再试一次!'
                            )}
                        </p>
                    )}
                </div>
            )}

            {/* 按钮区域 */}
            {status === 'building' ? (
                <button
                    onClick={checkAnswer}
                    disabled={selected.length === 0}
                    className="w-full btn-primary py-4 text-lg disabled:opacity-50"
                >
                    检查答案
                </button>
            ) : (
                <button
                    onClick={handleContinue}
                    className={`w-full py-4 text-lg font-medium rounded-lg transition-all ${isCorrect
                        ? 'bg-green-500 text-white hover:bg-green-600'
                        : errorCount + 1 >= maxErrors
                            ? 'bg-orange-500 text-white hover:bg-orange-600'
                            : 'bg-red-500 text-white hover:bg-red-600'
                        }`}
                >
                    {isCorrect ? '下一题 →' : errorCount + 1 >= maxErrors ? '继续 →' : '再试一次'}
                </button>
            )}

            {/* 重置按钮 */}
            {selected.length > 0 && status === 'building' && (
                <button
                    onClick={resetWords}
                    className="mt-4 text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-sm"
                >
                    重新开始
                </button>
            )}

            <style jsx>{`
        @keyframes shake {
          0%, 100% { transform: translateX(0); }
          25% { transform: translateX(-8px); }
          75% { transform: translateX(8px); }
        }
        .animate-shake {
          animation: shake 0.3s ease-in-out;
        }
      `}</style>
        </div>
    );
}

window.SentenceBuilder = SentenceBuilder;
