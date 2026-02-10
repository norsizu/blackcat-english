// data/dialogues/sample.js - 对话数据模板
// 按此格式添加你的对话数据

const sampleDialogue = {
    id: 'grade3_unit5_dialogue1',
    title: '三年级下册 Unit 5 - 对话1',
    category: '三年级下册',
    unit: 'Unit 5',
    roles: [
        { id: 'A', name: 'Amy', avatar: null },
        { id: 'B', name: 'Mike', avatar: null }
    ],
    lines: [
        { role: 'A', text: 'Hello! How are you?', translation: '你好！你好吗？', audio: 'practice/dialogues/line1.mp3' },
        { role: 'B', text: 'I am fine, thank you!', translation: '我很好，谢谢！', audio: 'practice/dialogues/line2.mp3' },
        { role: 'A', text: 'Nice to meet you!', translation: '很高兴认识你！', audio: 'practice/dialogues/line3.mp3' },
        { role: 'B', text: 'Nice to meet you too!', translation: '我也很高兴认识你！', audio: 'practice/dialogues/line4.mp3' }
    ]
};

/**
 * 对话数据格式说明：
 * 
 * id: 唯一标识，建议格式：{年级}_{单元}_{对话编号}
 * title: 显示标题
 * category: 分类（如：三年级下册）
 * unit: 单元名
 * roles: 角色数组
 *   - id: 角色标识（A/B）
 *   - name: 角色名称
 *   - avatar: 头像路径（可选）
 * lines: 对话台词数组
 *   - role: 说话者角色ID
 *   - text: 英文台词
 *   - translation: 中文翻译
 *   - audio: 音频文件路径
 * 
 * 练习规则：
 * - 用户选择扮演A或B角色
 * - 完成当前角色所有台词后，强制切换到另一个角色
 * - 每句台词需跟读3次
 * - A和B角色都完成后，整个对话练习完成
 */

// 导出（如需）
if (typeof window !== 'undefined') {
    window.sampleDialogue = sampleDialogue;
}
