// components/ListeningQuiz.js - 听力选择题

function ListeningQuiz({ word, translation, options, audioPath, mode = 'word-to-chinese', onCorrect, onError }) {
    const [selected, setSelected] = React.useState(null);
    const [status, setStatus] = React.useState('waiting'); // waiting, correct, wrong
    const [isPlaying, setIsPlaying] = React.useState(false);

    React.useEffect(() => {
        setSelected(null);
        setStatus('waiting');
        // 自动播放一次
        handlePlayAudio();
    }, [word, audioPath]);

    const handlePlayAudio = async () => {
        if (isPlaying) return;
        setIsPlaying(true);
        try {
            await window.AudioService.play(audioPath);
        } catch (e) {
            console.error('播放失败', e);
        } finally {
            setIsPlaying(false);
        }
    };

    const handleSelect = (option) => {
        if (status !== 'waiting') return;
        setSelected(option);

        const isCorrect = mode === 'word-to-chinese'
            ? option === translation
            : option === word;

        if (isCorrect) {
            setStatus('correct');
            setTimeout(() => onCorrect(), 800);
        } else {
            setStatus('wrong');
            onError();
            setTimeout(() => {
                setSelected(null);
                setStatus('waiting');
            }, 1000);
        }
    };

    const getOptionStyle = (option) => {
        if (status === 'waiting') {
            return selected === option
                ? 'border-[var(--primary-color)] bg-indigo-50'
                : 'border-[var(--border)] hover:border-[var(--primary-color)]';
        }

        const correctAnswer = mode === 'word-to-chinese' ? translation : word;
        if (option === correctAnswer) {
            return 'border-green-500 bg-green-50';
        }
        if (option === selected && status === 'wrong') {
            return 'border-red-500 bg-red-50';
        }
        return 'border-[var(--border)] opacity-50';
    };

    return (
        <div className="flex flex-col items-center w-full max-w-lg mx-auto p-6">
            {/* 题目区域 */}
            <div className="bg-[var(--surface)] rounded-xl p-8 w-full text-center mb-8 shadow-lg">
                {mode === 'word-to-chinese' ? (
                    <>
                        <p className="text-sm text-[var(--text-secondary)] mb-4">听发音，选择正确的中文意思</p>
                        <div
                            onClick={handlePlayAudio}
                            className="w-24 h-24 rounded-full bg-[var(--primary-color)] flex items-center justify-center mx-auto cursor-pointer hover:scale-105 transition-transform"
                        >
                            <i className={`fa-solid fa-volume-high text-4xl text-white ${isPlaying ? 'animate-pulse' : ''}`}></i>
                        </div>
                        <p className="mt-4 text-sm text-[var(--text-secondary)]">点击播放</p>
                    </>
                ) : (
                    <>
                        <p className="text-sm text-[var(--text-secondary)] mb-4">看中文，选择正确的发音</p>
                        <h2 className="text-3xl font-bold text-[var(--text-primary)]">{translation}</h2>
                    </>
                )}
            </div>

            {/* 选项 */}
            <div className="w-full grid grid-cols-2 gap-4">
                {options.map((option, index) => (
                    <button
                        key={index}
                        onClick={() => handleSelect(option)}
                        disabled={status !== 'waiting'}
                        className={`p-4 rounded-xl border-2 text-lg font-medium transition-all ${getOptionStyle(option)} disabled:cursor-default`}
                    >
                        {mode === 'chinese-to-word' ? (
                            <div className="flex items-center justify-center space-x-2">
                                <i className="fa-solid fa-volume-high text-xl"></i>
                                <span>{option}</span>
                            </div>
                        ) : (
                            option
                        )}
                    </button>
                ))}
            </div>

            {/* 状态提示 */}
            {status === 'correct' && (
                <p className="mt-6 text-green-500 text-xl font-medium">🎉 正确!</p>
            )}
            {status === 'wrong' && (
                <p className="mt-6 text-red-500">再试一次!</p>
            )}
        </div>
    );
}

window.ListeningQuiz = ListeningQuiz;
