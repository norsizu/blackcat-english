// components/DailyCheckIn.js - 每日打卡主流程

function DailyCheckIn({ vocabulary, vocabularyId, words, onComplete, onExit }) {
    const [phase, setPhase] = React.useState('wordCard'); // wordCard, listening, spelling, sentence, complete
    const [currentWordIndex, setCurrentWordIndex] = React.useState(0);
    const [readCount, setReadCount] = React.useState(0);
    const [spellingErrors, setSpellingErrors] = React.useState(0);
    const [sentenceErrors, setSentenceErrors] = React.useState(0);
    const [results, setResults] = React.useState({ correct: 0, wrong: 0, skipped: 0 });
    const [startTime] = React.useState(Date.now());

    const settings = window.ProgressService.getSettings();
    const shouldPersistLearningProgress = !settings.debugMode;
    const currentWord = words[currentWordIndex];
    const totalWords = words.length;

    // 进入下一个单词
    const nextWord = () => {
        if (currentWordIndex < words.length - 1) {
            setCurrentWordIndex(currentWordIndex + 1);
            setReadCount(0);
            setSpellingErrors(0);
            setSentenceErrors(0);
            setPhase('wordCard');
        } else {
            // 所有单词完成
            finishCheckIn();
        }
    };

    // 完成打卡
    const finishCheckIn = () => {
        const checkInResult = window.ProgressService.checkIn();
        const duration = Math.floor((Date.now() - startTime) / 1000 / 60); // 分钟

        // 检查时间徽章
        if (duration < 3) {
            window.ProgressService.awardBadge('speed');
        }

        // 检查全对徽章
        if (results.wrong === 0 && results.skipped === 0) {
            window.ProgressService.awardBadge('perfect');
        }

        // 检查时间徽章
        const hour = new Date().getHours();
        if (hour >= 22 || hour < 6) {
            if (hour >= 22) window.ProgressService.awardBadge('night_owl');
            if (hour < 6) window.ProgressService.awardBadge('early_bird');
        }

        // 幸运徽章
        if (Math.random() < 0.01) {
            window.ProgressService.awardBadge('lucky');
        }

        // 首次打卡徽章
        if (checkInResult.streakDays === 1) {
            window.ProgressService.checkBadge('first_checkin');
        }

        setPhase('complete');
    };

    // Phase 1: 单词卡跟读完成
    const handleWordReadComplete = () => {
        setReadCount(readCount + 1);
        if (readCount + 1 >= settings.requiredReads) {
            // 进入听力阶段
            setPhase('listening');
        }
    };

    // Phase 2: 听力测试完成
    const handleListeningCorrect = () => {
        setResults(r => ({ ...r, correct: r.correct + 1 }));
        setPhase('spelling');
    };

    const handleListeningError = () => {
        setResults(r => ({ ...r, wrong: r.wrong + 1 }));
    };

    // Phase 3: 拼写测试
    const handleSpellingCorrect = () => {
        if (shouldPersistLearningProgress) {
            window.ProgressService.recordCorrect(vocabularyId, currentWord.id);
        }
        setResults(r => ({ ...r, correct: r.correct + 1 }));
        setPhase('sentence');
    };

    const handleSpellingError = () => {
        setSpellingErrors(spellingErrors + 1);
        setResults(r => ({ ...r, wrong: r.wrong + 1 }));
    };

    const handleSpellingSkip = () => {
        if (shouldPersistLearningProgress) {
            window.ProgressService.recordError(vocabularyId, currentWord.id, currentWord.word, 'spelling');
        }
        setResults(r => ({ ...r, skipped: r.skipped + 1 }));
        setPhase('sentence');
    };

    // Phase 4: 句子排序
    const handleSentenceCorrect = () => {
        if (shouldPersistLearningProgress) {
            window.ProgressService.recordCorrect(vocabularyId, currentWord.id);
        }
        setResults(r => ({ ...r, correct: r.correct + 1 }));
        nextWord();
    };

    const handleSentenceError = () => {
        setSentenceErrors(sentenceErrors + 1);
        setResults(r => ({ ...r, wrong: r.wrong + 1 }));
    };

    const handleSentenceSkip = () => {
        if (shouldPersistLearningProgress) {
            window.ProgressService.recordError(vocabularyId, currentWord.id, currentWord.word, 'sentence');
        }
        setResults(r => ({ ...r, skipped: r.skipped + 1 }));
        nextWord();
    };

    // 生成听力选项
    const generateListeningOptions = () => {
        const correctAnswer = currentWord.translation;
        const allTranslations = words.map(w => w.translation).filter(t => t !== correctAnswer);
        const shuffled = allTranslations.sort(() => Math.random() - 0.5).slice(0, 3);
        const options = [...shuffled, correctAnswer].sort(() => Math.random() - 0.5);
        return options;
    };

    // 渲染进度条
    const renderProgress = () => (
        <div className="w-full max-w-2xl mx-auto mb-6">
            <div className="flex justify-between text-sm text-[var(--text-secondary)] mb-2">
                <span>单词 {currentWordIndex + 1}/{totalWords}</span>
                <span>{results.correct} 对 / {results.wrong} 错</span>
            </div>
            <div className="h-2 bg-[var(--border)] rounded-full overflow-hidden">
                <div
                    className="h-full bg-[var(--primary-color)] transition-all duration-300"
                    style={{ width: `${((currentWordIndex + 1) / totalWords) * 100}%` }}
                />
            </div>
            <div className="flex justify-center mt-2 space-x-2">
                {['wordCard', 'listening', 'spelling', 'sentence'].map((p, i) => (
                    <div
                        key={p}
                        className={`w-8 h-1 rounded ${phase === p ? 'bg-[var(--primary-color)]' :
                                ['wordCard', 'listening', 'spelling', 'sentence'].indexOf(phase) > i ? 'bg-[var(--success-color)]' : 'bg-[var(--border)]'
                            }`}
                    />
                ))}
            </div>
        </div>
    );

    // 渲染完成页面
    if (phase === 'complete') {
        const stats = window.ProgressService.getStats();
        return (
            <div className="min-h-screen flex flex-col items-center justify-center p-6">
                <div className="text-center">
                    <div className="w-32 h-32 rounded-full bg-gradient-to-br from-green-400 to-emerald-500 flex items-center justify-center mx-auto mb-6">
                        <i className="fa-solid fa-check text-6xl text-white"></i>
                    </div>
                    <h1 className="text-4xl font-bold text-[var(--text-primary)] mb-4">🎉 打卡成功!</h1>
                    <p className="text-xl text-[var(--text-secondary)] mb-8">
                        今天学习了 {totalWords} 个单词
                    </p>

                    <div className="grid grid-cols-3 gap-4 max-w-md mx-auto mb-8">
                        <div className="bg-green-50 rounded-xl p-4 text-center">
                            <p className="text-2xl font-bold text-green-600">{results.correct}</p>
                            <p className="text-sm text-green-700">正确</p>
                        </div>
                        <div className="bg-red-50 rounded-xl p-4 text-center">
                            <p className="text-2xl font-bold text-red-600">{results.wrong}</p>
                            <p className="text-sm text-red-700">错误</p>
                        </div>
                        <div className="bg-orange-50 rounded-xl p-4 text-center">
                            <p className="text-2xl font-bold text-orange-600">{stats.streakDays}</p>
                            <p className="text-sm text-orange-700">连续天数</p>
                        </div>
                    </div>

                    <button onClick={onComplete} className="btn-primary px-12 py-4 text-lg">
                        完成
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[var(--background)] p-6">
            {/* 退出按钮 */}
            <button
                onClick={onExit}
                className="absolute top-4 left-4 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
                <i className="fa-solid fa-xmark text-2xl"></i>
            </button>

            {/* 进度条 */}
            {renderProgress()}

            {/* 阶段内容 */}
            <div className="mt-8">
                {phase === 'wordCard' && (
                    <WordCard
                        wordData={currentWord}
                        readCount={readCount}
                        onReadComplete={handleWordReadComplete}
                        showContinueButton={false}
                        requiredReads={settings.requiredReads}
                    />
                )}

                {phase === 'listening' && (
                    <ListeningQuiz
                        word={currentWord.word}
                        translation={currentWord.translation}
                        audioPath={currentWord.word_audio}
                        options={generateListeningOptions()}
                        mode="word-to-chinese"
                        onCorrect={handleListeningCorrect}
                        onError={handleListeningError}
                    />
                )}

                {phase === 'spelling' && (
                    <SpellingGame
                        word={currentWord.word}
                        translation={currentWord.translation}
                        errorCount={spellingErrors}
                        onCorrect={handleSpellingCorrect}
                        onError={handleSpellingError}
                        onSkip={handleSpellingSkip}
                    />
                )}

                {phase === 'sentence' && currentWord.sentence && (
                    <SentenceBuilder
                        sentence={currentWord.sentence}
                        translation={currentWord.sentence_translation}
                        errorCount={sentenceErrors}
                        onCorrect={handleSentenceCorrect}
                        onError={handleSentenceError}
                        onSkip={handleSentenceSkip}
                    />
                )}

                {/* 如果没有句子，直接进入下一个单词 */}
                {phase === 'sentence' && !currentWord.sentence && (
                    <div className="text-center">
                        <p className="text-[var(--text-secondary)] mb-4">该单词没有例句</p>
                        <button onClick={nextWord} className="btn-primary">
                            继续下一个
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}

window.DailyCheckIn = DailyCheckIn;
