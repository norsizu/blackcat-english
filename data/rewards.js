// data/rewards.js - 奖励系统数据配置

window.REWARD_SERIES = [
    {
        id: 'hei',
        name: '罗小黑 (Luo Xiaohei)',
        description: '萌萌的小黑系列',
        folder: 'gallery/hei',
        total: 48, // 01.jpg - 48.jpg
        format: 'jpg',
        preview: 'gallery/hei/01.jpg',
        unlockType: 'random' // 随机解锁
    }
    // 用户可在此添加更多奖励系列
    // 每个系列需要一个 id, name, folder, total, format
    // 图片按数字命名: 01.jpg, 02.jpg... 
];

// 获取图片路径 helper
// 支持两种 imageId 格式:
// 1. 带扩展名: "01.jpg", "24.png" -> 直接使用
// 2. 不带扩展名: "01", "24" -> 添加系列配置的扩展名
window.getRewardUrl = (seriesId, imageId) => {
    const series = window.REWARD_SERIES.find(s => s.id === seriesId);
    const folder = series ? series.folder : `gallery/${seriesId}`;
    const format = series ? series.format : 'jpg';

    // 检查 imageId 是否已经包含扩展名
    if (/\.(jpg|jpeg|png|gif|webp)$/i.test(imageId)) {
        return `${folder}/${imageId}`;
    }
    return `${folder}/${imageId}.${format}`;
};

// 获取音频配置
window.REWARD_AUDIO = {
    unlock: 'audio/complete_checkin.mp3', // 解锁时播放
    gallery_bgm: '' // 画廊背景音乐(可选)
};
