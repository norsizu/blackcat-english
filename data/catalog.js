// data/catalog.js - 课程系列目录定义
// 定义大类也就是"Series"的元数据 (封面、描述、颜色等)

window.COURSE_CATALOG = [
    {
        id: 'exam_points',
        name: '核心考点',
        dataKey: '考点', // 对应 vocabularyByCategory 中的 key
        cover: 'assets/covers/exam_points.jpg', // 3:4 封面图路径
        // 如果图片加载失败或没有图片，使用以下渐变色作为封面
        gradient: 'from-[#FF9F43] to-[#FF6B6B]',
        description: '中考英语核心语法与词汇考点全系列',
        tags: ['语法', '中考', '必修']
    },
    {
        id: 'high_frequency',
        name: '高频词汇',
        dataKey: '高频词汇',
        cover: null,
        gradient: 'from-[#1DD1A1] to-[#10AC84]',
        description: '阅读理解与听力高频词汇突击',
        tags: ['词汇', '提升']
    },
    {
        id: 'primary_required',
        name: '小学必背单词',
        dataKey: '小学必背单词',
        cover: null,
        gradient: 'from-[#60A5FA] to-[#2563EB]',
        description: '小学阶段高频必背词与例句',
        tags: ['小学', '必背']
    }
];
