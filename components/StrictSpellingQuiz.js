// components/StrictSpellingQuiz.js
// 模拟考试专用 - 拼写测试 (严格模式: 1次机会，错即死)

function StrictSpellingQuiz({ word, onResult }) {
    const [input, setInput] = React.useState('');
    const [processed, setProcessed] = React.useState(false);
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
        setProcessed(false);
        if (inputRef.current) {
            inputRef.current.focus();
            inputRef.current.value = '';
        }
    }, [word]);

    const appendChar = (char) => {
        if (processed) return;
        setInput(prev => (prev + char).slice(0, Math.max(word.word.length + 8, 16)));
    };

    const handleBackspace = () => {
        if (processed) return;
        setInput(prev => prev.slice(0, -1));
    };

    const handleClear = () => {
        if (processed) return;
        setInput('');
    };

    const handleSubmit = (e) => {
        if (e) e.preventDefault();
        if (processed || !input.trim()) return;

        setProcessed(true);
        const correct = input.trim().toLowerCase() === word.word.toLowerCase();

        // Immediate result
        if (window.AudioService) {
            window.AudioService.play('click');
        }

        setTimeout(() => {
            onResult(correct);
        }, 300);
    };

    const inputLength = Math.max(input.length, (word.word || '').length);
    const inputTextSizeClass = inputLength >= 18
        ? 'text-lg md:text-xl'
        : inputLength >= 14
        ? 'text-xl md:text-2xl'
        : inputLength >= 10
            ? 'text-2xl md:text-3xl'
            : 'text-3xl md:text-4xl';

    return (
        <div className="max-w-xl mx-auto h-full min-h-0 p-1 animate-fade-in flex flex-col overflow-hidden">
            <div className="bento-card border-[#48CAE4]/20 text-center mb-3 transform hover:rotate-1 transition-transform">
                <p className="text-xs font-black text-[#48CAE4] uppercase tracking-widest mb-4">拼写测试（考试模式）</p>
                <h2 className="text-4xl font-black text-[var(--text-main)] drop-shadow-sm">{word.translation}</h2>
            </div>

            <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col gap-3">
                <input
                    ref={inputRef}
                    type="text"
                    value={input}
                    readOnly={useVirtualKeyboard}
                    onChange={(e) => {
                        if (!useVirtualKeyboard) setInput(e.target.value);
                    }}
                    disabled={processed}
                    placeholder="输入英文单词..."
                    className={`w-full text-center font-black py-4 px-5 rounded-2xl border-4 border-[var(--border-soft)] focus:border-[var(--accent-primary)] focus:bg-white outline-none transition-all tracking-wide ${inputTextSizeClass}`}
                    autoComplete="off"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck="false"
                    inputMode={useVirtualKeyboard ? 'none' : 'text'}
                    onPaste={(e) => {
                        if (useVirtualKeyboard) e.preventDefault();
                    }}
                />

                {!processed && useVirtualKeyboard && (
                    <div className="space-y-1.5 p-2.5 rounded-3xl bg-[#F4F7FF] border-2 border-[#E3E9FF] max-h-[230px] overflow-y-auto custom-scrollbar">
                        <p className="text-[10px] text-center font-black text-[#7A86B8] uppercase tracking-widest">Virtual Keyboard</p>
                        {KEYBOARD_ROWS.map((row) => (
                            <div key={row} className="flex justify-center gap-1.5">
                                {row.split('').map((char) => (
                                    <button
                                        key={char}
                                        type="button"
                                        onClick={() => appendChar(char)}
                                        className="w-9 h-10 rounded-xl bg-white border-2 border-[#DCE3FF] font-black text-[15px] text-[var(--text-main)] shadow-sm active:scale-95 transition-transform"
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
                                className="py-2 rounded-xl bg-white border-2 border-[#DCE3FF] font-black text-[var(--text-main)] active:scale-95 transition-transform"
                            >
                                空格
                            </button>
                            <button
                                type="button"
                                onClick={handleBackspace}
                                className="py-2 rounded-xl bg-[#FFF5F5] border-2 border-[#FFD6D6] font-black text-[#FF7675] active:scale-95 transition-transform"
                            >
                                <i className="fa-solid fa-delete-left mr-1"></i>删除
                            </button>
                            <button
                                type="button"
                                onClick={handleClear}
                                className="py-2 rounded-xl bg-[var(--bg-canvas)] border-2 border-[var(--border-soft)] font-black text-[var(--text-muted)] active:scale-95 transition-transform"
                            >
                                清空
                            </button>
                        </div>
                    </div>
                )}

                <div className="mt-auto">
                    <button
                        type="submit"
                        disabled={!input.trim() || processed}
                        className="btn-playful w-full py-4 text-xl"
                    >
                        确认答案
                    </button>
                </div>
            </form>
        </div>
    );
}

window.StrictSpellingQuiz = StrictSpellingQuiz;
