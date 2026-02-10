// build.js - esbuild 构建脚本
// 将所有 JSX 文件预编译为单个 bundle

const esbuild = require('esbuild');
const fs = require('fs');
const path = require('path');

// 需要编译的文件列表 (按依赖顺序)
const jsxFiles = [
    // Services
    'utils/mockDataService.js',
    'utils/audioService.js',
    'services/progressService.js',
    'services/speechService.js',
    'services/speechRecognitionService.js',
    // Components
    'components/WordCard.js',
    'components/WordCardWithRecording.js',
    'components/SpellingGame.js',
    'components/SentenceBuilder.js',
    'components/ListeningQuiz.js',
    'components/DialoguePractice.js',
    'components/BadgeGallery.js',
    'components/CategoryResetGroup.js',
    'components/SettingsPage.js',
    'components/MatchingGame.js',
    'components/StrictListeningQuiz.js',
    'components/StrictSpellingQuiz.js',
    'components/HistoryCard.js',
    'components/TestLab.js',
    'components/CustomPlanManager.js',
    'components/BatchCheckIn.js',
    'components/DailyProgressCard.js',
    'components/CompletionCelebration.js',
    'components/GalleryPage.js',
    // Main app
    'app.js'
];

// 创建入口文件，导入所有模块
const entryContent = jsxFiles.map(file => {
    const content = fs.readFileSync(file, 'utf-8');
    return `// === ${file} ===\n${content}\n`;
}).join('\n');

// 写入临时入口文件
fs.writeFileSync('_entry.jsx', entryContent);

// 使用 esbuild 编译
esbuild.build({
    entryPoints: ['_entry.jsx'],
    bundle: false,
    outfile: 'dist/app.bundle.js',
    format: 'iife',
    jsx: 'transform',
    jsxFactory: 'React.createElement',
    jsxFragment: 'React.Fragment',
    target: 'es2018',
    minify: false,
    sourcemap: false,
    define: {
        'process.env.NODE_ENV': '"production"'
    }
}).then(() => {
    console.log('✅ 编译成功! 输出到 dist/app.bundle.js');
    // 删除临时文件
    fs.unlinkSync('_entry.jsx');

    // 显示文件大小
    const stats = fs.statSync('dist/app.bundle.js');
    console.log(`📦 文件大小: ${(stats.size / 1024).toFixed(2)} KB`);
}).catch((err) => {
    console.error('❌ 编译失败:', err);
    process.exit(1);
});
