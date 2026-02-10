// utils/mockDataService.js (真正完整且已修复的最终版)

// ✨ 1. 关键修复：全局变量名必须是 `DataService`，以便 app.js 和 admin-app.js 能找到它。
window.DataService = {
  // --- 内部辅助函数 ---

  _initStorage() {
    let learningProgress = JSON.parse(localStorage.getItem('learning_progress'));
    if ((!learningProgress || !Array.isArray(learningProgress) || learningProgress.length === 0) && typeof initialLearningProgress !== 'undefined') {
        learningProgress = initialLearningProgress.map((item) => ({
          objectId: `local_${item.word_id}`,
          objectData: item
        }));
        localStorage.setItem('learning_progress', JSON.stringify(learningProgress));
    }
    if (!localStorage.getItem('daily_progress')) {
      localStorage.setItem('daily_progress', JSON.stringify([]));
    }
    if (!localStorage.getItem('user_stats')) {
        localStorage.setItem('user_stats', JSON.stringify({
            learningHistory: {},
            totalTimeMs: 0,
            lastSessionStartTime: null
        }));
    }
  },

  _saveLearningProgress(data) {
    localStorage.setItem('learning_progress', JSON.stringify(data));
  },

  _saveDailyProgress(data) {
    localStorage.setItem('daily_progress', JSON.stringify(data));
  },

  _getStats() {
    return JSON.parse(localStorage.getItem('user_stats')) || {
      learningHistory: {},
      totalTimeMs: 0,
      lastSessionStartTime: null
    };
  },

  _saveStats(stats) {
    localStorage.setItem('user_stats', JSON.stringify(stats));
  },

  // --- 应用核心逻辑函数 (保留所有功能) ---

  startSession() {
    const stats = this._getStats();
    stats.lastSessionStartTime = Date.now();
    this._saveStats(stats);
    console.log("学习会话开始计时。");
  },

  endSessionAndRecordTime() {
    const stats = this._getStats();
    if (stats.lastSessionStartTime) {
      const sessionDuration = Date.now() - stats.lastSessionStartTime;
      stats.totalTimeMs = (stats.totalTimeMs || 0) + sessionDuration;
      stats.lastSessionStartTime = null;
      const today = new Date().toISOString().split('T')[0];
      stats.learningHistory[today] = true;
      this._saveStats(stats);
      console.log(`本次学习时长: ${Math.round(sessionDuration / 1000)} 秒。总时长: ${(stats.totalTimeMs / 3600000).toFixed(1)} 小时。`);
    }
  },

  calculateStats() {
    const stats = this._getStats();
    const history = stats.learningHistory || {};
    const dates = Object.keys(history).sort();
    const learningDays = dates.length;
    let streak = 0;
    if (learningDays > 0) {
        let today = new Date();
        let yesterday = new Date();
        yesterday.setDate(today.getDate() - 1);
        let todayStr = today.toISOString().split('T')[0];
        let yesterdayStr = yesterday.toISOString().split('T')[0];
        let currentDate = null;
        if (history[todayStr]) { currentDate = today; } 
        else if (history[yesterdayStr]) { currentDate = yesterday; }
        if (currentDate) {
            streak = 1;
            let loopDate = new Date(currentDate);
            for (let i = 0; i < learningDays; i++) {
                let prevDay = new Date(loopDate);
                prevDay.setDate(loopDate.getDate() - 1);
                let prevDayStr = prevDay.toISOString().split('T')[0];
                if (history[prevDayStr]) {
                    streak++;
                    loopDate = prevDay;
                } else { break; }
            }
        }
    }
    const totalTimeHours = stats.totalTimeMs > 0 ? (stats.totalTimeMs / (1000 * 60 * 60)).toFixed(1) : 0;
    return {
      learningDays,
      streak,
      totalTime: parseFloat(totalTimeHours),
    };
  },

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
  
  async getGlobalProgress() {
    const { items } = await this.listObjects('learning_progress');
    const progressObject = {};
    items.forEach(item => {
        if(item.objectData && item.objectData.word_id) {
            progressObject[item.objectData.word_id] = {
                word_success_count: item.objectData.word_success_count || 0,
                // ✨ 2. 细微修复：将 `object_data` 修正为 `objectData`
                sentence_success_count: item.objectData.sentence_success_count || 0, 
                mastered: item.objectData.mastered || false
            };
        }
    });
    return progressObject;
  },

  async getDailyProgress() {
    const today = new Date().toDateString();
    const result = await this.listObjects('daily_progress');
    let todayProgress = result.items.find(item => item.objectData.date === today);
    
    // ✨ 3. 优化：动态计算每日目标总数
    let totalWords = 10; // Fallback
    if (typeof window.vocabularyByCategory !== 'undefined') {
        totalWords = Object.values(window.vocabularyByCategory)
            .flat()
            .reduce((acc, subCat) => acc + (subCat.words?.length || 0), 0);
    }

    if (todayProgress) {
      if(todayProgress.objectData.total !== totalWords) {
          todayProgress.objectData.total = totalWords;
          await this.saveDailyProgress(todayProgress.objectData);
      }
      return { ...todayProgress.objectData, objectId: todayProgress.objectId };
    }
    const newProgress = await this.createObject('daily_progress', { date: today, completed: 0, total: totalWords });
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
  
  initializeData() {
    this._initStorage();
    console.log("本地数据服务已初始化。");
  }
};