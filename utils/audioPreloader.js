// utils/audioPreloader.js (全局变量版 - 解决 import/export 报错问题)

// ✨ 不再使用 const 和 export，而是直接将对象挂载到全局 window 对象上
window.AudioPreloader = {
  // 使用 Map 作为缓存，键是音频URL，值是音频的 Blob 数据
  cache: new Map(),

  /**
   * 预加载一组音频文件
   * @param {string[]} urls - 需要预加载的音频文件路径数组
   */
  async preloadAudios(urls) {
    console.log("准备预加载以下音频:", urls);
    const promises = urls.map(url => {
      // 如果缓存中已存在，则跳过，返回一个已解决的 Promise
      if (this.cache.has(url)) {
        return Promise.resolve();
      }
      
      // 使用 fetch 下载音频文件
      return fetch(url)
        .then(response => {
          if (!response.ok) {
            throw new Error(`加载音频失败: ${url} (状态: ${response.status})`);
          }
          return response.blob(); // 将响应体转换为 Blob 对象
        })
        .then(blob => {
          // 将加载好的 Blob 数据存入缓存
          this.cache.set(url, blob);
          console.log(`音频已成功加载并缓存: ${url}`);
        })
        .catch(error => {
          // 如果加载失败，只打印错误，不中断其他文件的加载
          console.error(error.message);
        });
    });

    // 等待所有加载任务完成（无论成功或失败）
    await Promise.all(promises);
    console.log("所有请求的音频预加载任务已完成。");
  },

  /**
   * 从缓存中获取已加载的音频 Blob
   * @param {string} url - 音频文件的路径
   * @returns {Blob | undefined} - 返回缓存中的 Blob 或 undefined
   */
  getAudioBlob(url) {
    return this.cache.get(url);
  }
};

// ✨ 注意：文件末尾不再有 export default