// utils/mockDataService.js (v3.1 增加了学习连贯性)

const DataService = {
  // 内部辅助函数，不直接暴露
  _initStorage() {
    let learningProgress = JSON.parse(localStorage.getItem('learning_progress'));
    if (!learningProgress || !Array.isArray(learningProgress) || learningProgress.length === 0) {
      learningProgress = initialLearningProgress.map((item, index) => ({
        objectId: `local_${item.word_id || index + 1}`,
        objectData: item
      }));
      localStorage.setItem('learning_progress', JSON.stringify(learningProgress));
    }
    let dailyProgress = JSON.parse(localStorage.getItem('daily_progress'));
    if (!dailyProgress || !Array.isArray(dailyProgress)) {
      localStorage.setItem('daily_progress', JSON.stringify([]));
    }
  },

  _saveLearningProgress(data) {
    localStorage.setItem('learning_progress', JSON.stringify(data));
  },

  _saveDailyProgress(data) {
    localStorage.setItem('daily_progress', JSON.stringify(data));
  },

  // 对外暴露的模拟函数
  async listObjects(collectionName) {
    this._initStorage();
    try {
      const items = JSON.parse(localStorage.getItem(collectionName)) || [];
      return { items };
    } catch (e) {
      console.error("解析本地存储失败:", e);
      return { items: [] };
    }
  },

  async updateObject(collectionName, objectId, updates) {
    const { items } = await this.listObjects(collectionName);
    const itemIndex = items.findIndex(item => item.objectId === objectId);
    if (itemIndex > -1) {
      items[itemIndex].objectData = { ...items[itemIndex].objectData, ...updates };
      if (collectionName === 'learning_progress') this._saveLearningProgress(items);
      if (collectionName === 'daily_progress') this._saveDailyProgress(items);
    }
  },

  async createObject(collectionName, data) {
    const { items } = await this.listObjects(collectionName);
    const newId = `local_${Date.now()}`;
    const newItem = { objectId: newId, objectData: data };
    items.push(newItem);
    if (collectionName === 'daily_progress') this._saveDailyProgress(items);
    return newItem;
  },

  async deleteObject(collectionName, objectId) {
    let { items } = await this.listObjects(collectionName);
    items = items.filter(item => item.objectId !== objectId);
    if (collectionName === 'daily_progress') this._saveDailyProgress(items);
  },

  // ✨ 新增辅助函数，用于管理当前学习状态 ✨
  setCurrentLearningWord(objectId) {
    localStorage.setItem('current_learning_word_id', objectId);
  },

  getCurrentLearningWordId() {
    return localStorage.getItem('current_learning_word_id');
  },

  clearCurrentLearningWord() {
    localStorage.removeItem('current_learning_word_id');
  },

  // 项目核心逻辑函数
  async resetDailyCountsIfNeeded() {
    const { items } = await this.listObjects('learning_progress');
    const today = new Date().toDateString();
    let updated = false;
    items.forEach(item => {
      const lastPracticeDateStr = item.objectData.last_practice_date;
      if (lastPracticeDateStr) {
        const lastPracticeDate = new Date(lastPracticeDateStr).toDateString();
        if (lastPracticeDate !== today) {
          if (item.objectData.word_success_count > 0 || item.objectData.sentence_success_count > 0) {
            item.objectData.word_success_count = 0;
            item.objectData.sentence_success_count = 0;
            updated = true;
          }
        }
      }
    });
    if (updated) {
      this._saveLearningProgress(items);
      console.log("新的一天！已重置所有单词的每日练习次数。");
    }
  },

  async markWordPairMastered(objectId) {
    const { items } = await this.listObjects('learning_progress');
    const itemIndex = items.findIndex(item => item.objectId === objectId);
    if (itemIndex > -1) {
      const currentLevel = items[itemIndex].objectData.mastery_level || 0;
      const newLevel = currentLevel + 1;
      let updates = {
        mastery_level: newLevel,
        word_success_count: 0,
        sentence_success_count: 0,
        last_practice_date: new Date().toISOString()
      };
      if (newLevel >= 3) {
        updates.mastered = true;
        console.log(`单词 "${items[itemIndex].objectData.word}" 已彻底掌握!`);
      } else {
        console.log(`单词 "${items[itemIndex].objectData.word}" 完成了第 ${newLevel}/3 轮精通练习。`);
      }
      await this.updateObject('learning_progress', objectId, updates);
    }
  },

  // ✨ 重构：获取下一个学习单词对的逻辑 ✨
  async getNextWordPair() {
    const { items } = await this.listObjects('learning_progress');
    const allPairs = items || [];
    
    // 1. 检查是否有正在学习的单词
    const currentWordId = this.getCurrentLearningWordId();
    if (currentWordId) {
      const currentWord = allPairs.find(item => item.objectId === currentWordId);
      if (currentWord && !currentWord.objectData.mastered) {
        console.log(`继续学习上次的单词: ${currentWord.objectData.word}`);
        return { ...currentWord.objectData, objectId: currentWord.objectId };
      }
    }
    
    // 2. 如果没有，则随机选择一个新词
    this.clearCurrentLearningWord(); // 清理一下可能存在的无效ID
    let unmastered = allPairs.filter(item => !item.objectData.mastered);
    if (unmastered.length === 0) {
      console.log("所有单词已掌握！");
      return null;
    }
    const randomIndex = Math.floor(Math.random() * unmastered.length);
    const selectedItem = unmastered[randomIndex];
    
    // 2.1 记录这个新选的单词为“正在学习”
    this.setCurrentLearningWord(selectedItem.objectId);
    console.log(`开始学习新单词: ${selectedItem.objectData.word}`);
    
    return { ...selectedItem.objectData, objectId: selectedItem.objectId };
  },

  async updateWordSuccess(objectId, currentCount) {
    const newCount = (currentCount || 0) + 1;
    await this.updateObject('learning_progress', objectId, { word_success_count: newCount, last_practice_date: new Date().toISOString() });
    return newCount;
  },

  async updateSentenceSuccess(objectId, currentCount) {
    const newCount = (currentCount || 0) + 1;
    await this.updateObject('learning_progress', objectId, { sentence_success_count: newCount, last_practice_date: new Date().toISOString() });
    return newCount;
  },

  async getDailyProgress() {
    const today = new Date().toDateString();
    const result = await this.listObjects('daily_progress');
    let todayProgress = result.items.find(item => item.objectData.date === today);
    if (todayProgress) {
      return { ...todayProgress.objectData, objectId: todayProgress.objectId };
    }
    const newProgress = await this.createObject('daily_progress', { date: today, completed: 0, total: 10 });
    return { ...newProgress.objectData, objectId: newProgress.objectId };
  },

  async saveDailyProgress(progress) {
    if (progress.objectId) {
      await this.updateObject('daily_progress', progress.objectId, {
        completed: progress.completed,
        total: progress.total,
        date: progress.date
      });
    }
  },
  
  async initializeData() {
    this._initStorage();
    console.log("本地数据服务已初始化。");
  }
};