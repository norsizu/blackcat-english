// components/SpellingGame.js - 拼写测试游戏

function SpellingGame({ word, translation, onCorrect, onError, onSkip, errorCount = 0, maxErrors = 3 }) {
    const [input, setInput] = React.useState('');
    const [status, setStatus] = React.useState('waiting'); // waiting, showResult, nextReady
    const [isCorrect, setIsCorrect] = React.useState(false);
    const [shake, setShake] = React.useState(false);
    const inputRef = React.useRef(null);
    const KEYBOARD_ROWS = ['qwertyuiop', 'asdfghjkl', "zxcvbnm'"];
    const useVirtualKeyboard = React.useMemo(() => {
        const ua = navigator.userAgent || '';
        const isIOS = /iPad|iPhone|iPod/.test(ua);
        const isTouchMac = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
        return isIOS || isTouchMac;
    }, []);

    React.useEffect(() => {
        setInput('');
        setStatus('waiting');
        setIsCorrect(false);
        if (inputRef.current) inputRef.current.focus();
    }, [word]);

    const appendChar = (char) => {
        if (status !== 'waiting') return;
        setInput(prev => (prev + char).slice(0, Math.max(word.length + 8, 16)));
    };

    const handleBackspace = () => {
        if (status !== 'waiting') return;
        setInput(prev => prev.slice(0, -1));
    };

    const handleClear = () => {
        if (status !== 'waiting') return;
        setInput('');
    };

    // 点击确认答案 - 只显示结果
    const handleCheckAnswer = (e) => {
        e.preventDefault();
        if (status !== 'waiting' || !input.trim()) return;

        const answer = input.trim().toLowerCase();
        const correct = word.toLowerCase();
        const wasCorrect = answer === correct;

        setIsCorrect(wasCorrect);
        setStatus('showResult');

        if (!wasCorrect) {
            setShake(true);
            setTimeout(() => setShake(false), 500);
        }
    };

    // 点击继续 - 触发回调进入下一步
    const handleContinue = () => {
        if (isCorrect) {
            onCorrect();
        } else {
            if (errorCount + 1 >= maxErrors) {
                onSkip();
            } else {
                onError();
                // 重置让用户再试
                setInput('');
                setStatus('waiting');
                setIsCorrect(false);
                if (inputRef.current) inputRef.current.focus();
            }
        }
    };

    const getStatusColor = () => {
        if (status === 'showResult' && isCorrect) return 'border-green-500 bg-green-50';
        if (status === 'showResult' && !isCorrect) return 'border-red-500 bg-red-50';
        return 'border-[var(--border)]';
    };

    return (
        <div className="flex flex-col items-center w-full max-w-md mx-auto p-6">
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

            {/* 题目 */}
            <div className="bg-[var(--surface)] rounded-xl p-8 w-full text-center mb-6 shadow-lg">
                <p className="text-sm text-[var(--text-secondary)] mb-2">请拼写这个单词</p>
                <h2 className="text-3xl font-bold text-[var(--text-primary)]">{translation}</h2>
            </div>

            {/* 输入表单 */}
            <form onSubmit={handleCheckAnswer} className="w-full">
                <div className={`relative ${shake ? 'animate-shake' : ''}`}>
                    <input
                        ref={inputRef}
                        type="text"
                        value={input}
                        readOnly={useVirtualKeyboard}
                        onChange={(e) => {
                            if (!useVirtualKeyboard) setInput(e.target.value);
                        }}
                        disabled={status !== 'waiting'}
                        placeholder="输入英文单词..."
                        className={`w-full text-center text-2xl py-4 px-6 rounded-xl border-2 transition-all focus:outline-none focus:ring-2 focus:ring-[var(--primary-color)] ${getStatusColor()}`}
                        autoComplete="off"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck="false"
                        inputMode={useVirtualKeyboard ? 'none' : 'text'}
                        onPaste={(e) => {
                            if (useVirtualKeyboard) e.preventDefault();
                        }}
                    />

                    {/* 状态图标 */}
                    {status === 'showResult' && (
                        <div className={`absolute right-4 top-1/2 -translate-y-1/2 text-2xl ${isCorrect ? 'text-green-500' : 'text-red-500'}`}>
                            <i className={isCorrect ? 'fa-solid fa-circle-check' : 'fa-solid fa-circle-xmark'}></i>
                        </div>
                    )}
                </div>

                {status === 'waiting' && useVirtualKeyboard && (
                    <div className="space-y-1.5 mt-4 p-2.5 rounded-2xl bg-[#F4F7FF] border-2 border-[#E3E9FF]">
                        <p className="text-[10px] text-center font-black text-[#7A86B8] uppercase tracking-widest">Virtual Keyboard</p>
                        {KEYBOARD_ROWS.map((row) => (
                            <div key={row} className="flex justify-center gap-1.5">
                                {row.split('').map((char) => (
                                    <button
                                        key={char}
                                        type="button"
                                        onClick={() => appendChar(char)}
                                        className="w-9 h-10 rounded-lg bg-white border-2 border-[#DCE3FF] font-bold text-[15px] text-[var(--text-primary)] active:scale-95 transition-transform"
                                    >
                                        {char === "'" ? '’' : char.toUpperCase()}
                                    </button>
                                ))}
                            </div>
                        ))}
                        <div className="grid grid-cols-3 gap-1.5">
                            <button
                                type="button"
                                onClick={() => appendChar(' ')}
                                className="py-2 rounded-lg bg-white border-2 border-[#DCE3FF] font-bold text-[var(--text-primary)] active:scale-95 transition-transform"
                            >
                                空格
                            </button>
                            <button
                                type="button"
                                onClick={handleBackspace}
                                className="py-2 rounded-lg bg-red-50 border border-red-200 font-bold text-red-500 active:scale-95 transition-transform"
                            >
                                <i className="fa-solid fa-delete-left mr-1"></i>删除
                            </button>
                            <button
                                type="button"
                                onClick={handleClear}
                                className="py-2 rounded-lg bg-[var(--surface)] border border-[var(--border)] font-bold text-[var(--text-secondary)] active:scale-95 transition-transform"
                            >
                                清空
                            </button>
                        </div>
                    </div>
                )}

                {/* 结果显示区域 */}
                {status === 'showResult' && (
                    <div className="mt-4 text-center">
                        {isCorrect ? (
                            <p className="text-green-500 text-xl font-medium">🎉 正确!</p>
                        ) : (
                            <div>
                                <p className="text-red-500">
                                    {errorCount + 1 >= maxErrors ? (
                                        <span>正确答案是: <strong className="text-xl">{word}</strong></span>
                                    ) : (
                                        '答错了，再试一次!'
                                    )}
                                </p>
                            </div>
                        )}
                    </div>
                )}

                {/* 按钮区域 */}
                {status === 'waiting' ? (
                    <button
                        type="submit"
                        disabled={!input.trim()}
                        className="w-full mt-6 btn-primary py-4 text-lg disabled:opacity-50"
                    >
                        确认答案
                    </button>
                ) : (
                    <button
                        type="button"
                        onClick={handleContinue}
                        className={`w-full mt-6 py-4 text-lg font-medium rounded-lg transition-all ${isCorrect
                                ? 'bg-green-500 text-white hover:bg-green-600'
                                : errorCount + 1 >= maxErrors
                                    ? 'bg-orange-500 text-white hover:bg-orange-600'
                                    : 'bg-red-500 text-white hover:bg-red-600'
                            }`}
                    >
                        {isCorrect ? '下一题 →' : errorCount + 1 >= maxErrors ? '继续 →' : '再试一次'}
                    </button>
                )}
            </form>

            {/* 跳过按钮 */}
            {errorCount > 0 && status === 'waiting' && (
                <button
                    onClick={onSkip}
                    className="mt-4 text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-sm"
                >
                    跳过这题 →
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

window.SpellingGame = SpellingGame;
