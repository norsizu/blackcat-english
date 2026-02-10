// utils/audioUnlock.js (最终智能解锁 + 预加载缓存版)

// ✨ 1. 在文件顶部引入我们创建的预加载服务
import AudioPreloader from './audioPreloader.js';

class AudioService {
  constructor() {
    this.isUnlocked = false;
    this.audioContext = null;
    this.unlockPromise = null;

    this.unlockAudio = this.unlockAudio.bind(this);
    this._setupUnlockListener();
  }

  /**
   * ✨ --- 这是被修改以支持预加载的核心函数 --- ✨
   * @param {string} filePath - 要播放的音频文件的完整路径
   * @returns {Promise<void>}
   */
  async playCharacterSound(filePath) {
    // 步骤 A: 保持原有的音频解锁等待逻辑，这是必须的
    if (!this.isUnlocked) {
      console.log("音频尚未解锁，正在等待用户首次交互以解锁...");
      try {
        await Promise.race([
          this.unlockPromise,
          new Promise((_, reject) => setTimeout(() => reject(new Error("音频解锁超时")), 5000))
        ]);
        console.log("音频已解锁，继续执行播放。");
      } catch (error) {
        console.error("等待音频解锁时出错或超时:", error);
      }
    }

    // 步骤 B: 返回一个新的 Promise 来处理实际的播放
    return new Promise((resolve, reject) => {
      if (!filePath) {
        const errorMsg = "播放音频失败：未提供文件路径。";
        console.error(errorMsg);
        return reject(new Error(errorMsg));
      }

      // 步骤 C: 优先从预加载缓存中获取音频 Blob
      const cachedBlob = AudioPreloader.getAudioBlob(filePath);
      let objectUrl = null;
      let audio;

      if (cachedBlob) {
        // 如果缓存命中，创建一个临时的 Object URL 来播放 Blob 数据
        console.log(`AudioService: 从缓存播放: ${filePath}`);
        objectUrl = URL.createObjectURL(cachedBlob);
        audio = new Audio(objectUrl);
      } else {
        // 如果缓存未命中（作为备用方案），仍然从原始路径加载
        console.warn(`AudioService: 缓存未命中，直接从网络加载: ${filePath}`);
        audio = new Audio(filePath);
      }

      audio.onended = () => {
        // 【重要】播放结束后，释放 Object URL 以避免内存泄漏
        if (objectUrl) {
          URL.revokeObjectURL(objectUrl);
        }
        resolve();
      };

      audio.onerror = (e) => {
        if (objectUrl) {
          URL.revokeObjectURL(objectUrl);
        }
        console.error(`播放音频文件 '${filePath}' 失败:`, e);
        reject(e);
      };

      audio.play().catch(error => {
        console.error(`调用 play() 方法失败 for '${filePath}':`, error);
        reject(error);
      });
    });
  }

  // --- 音频解锁逻辑 (保持不变) ---
  _setupUnlockListener() {
    this.unlockPromise = new Promise(resolve => {
      const unlockHandler = () => {
        this.unlockAudio().then(() => {
          resolve();
        });
      };
      document.addEventListener('click', unlockHandler, { once: true, capture: true });
      document.addEventListener('touchend', unlockHandler, { once: true, capture: true });
    });
  }

  unlockAudio() {
    return new Promise((resolve) => {
      if (this.isUnlocked) return resolve();
      try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!this.audioContext) this.audioContext = new AudioContext();

        if (this.audioContext.state === 'suspended') {
          this.audioContext.resume().then(() => {
            this.playSilentSound().then(() => {
              this.isUnlocked = true;
              console.log('音频上下文已通过 resume 和无声播放成功解锁！');
              resolve();
            });
          });
        } else {
          this.playSilentSound().then(() => {
            this.isUnlocked = true;
            console.log('音频上下文已通过无声播放成功解锁！');
            resolve();
          });
        }
      } catch (error) {
        console.error('音频上下文初始化或解锁失败:', error);
        resolve();
      }
    });
  }

  playSilentSound() {
    return new Promise(resolve => {
      const buffer = this.audioContext.createBuffer(1, 1, 22050);
      const source = this.audioContext.createBufferSource();
      source.buffer = buffer;
      source.connect(this.audioContext.destination);
      source.start(0);
      source.onended = resolve;
    });
  }

  // --- 程序生成的音效 (保持不变) ---
  playSuccessSound() {
    if (!this.isUnlocked || !this.audioContext) return;
    try {
      const oscillator = this.audioContext.createOscillator();
      const gainNode = this.audioContext.createGain();
      oscillator.connect(gainNode);
      gainNode.connect(this.audioContext.destination);
      oscillator.frequency.setValueAtTime(523.25, this.audioContext.currentTime);
      oscillator.frequency.setValueAtTime(659.25, this.audioContext.currentTime + 0.1);
      oscillator.frequency.setValueAtTime(783.99, this.audioContext.currentTime + 0.2);
      gainNode.gain.setValueAtTime(0.3, this.audioContext.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + 0.5);
      oscillator.start(this.audioContext.currentTime);
      oscillator.stop(this.audioContext.currentTime + 0.5);
    } catch (error) { console.warn('成功音效播放失败:', error); }
  }

  playErrorSound() {
    if (!this.isUnlocked || !this.audioContext) return;
    try {
      const oscillator = this.audioContext.createOscillator();
      const gainNode = this.audioContext.createGain();
      oscillator.connect(gainNode);
      gainNode.connect(this.audioContext.destination);
      oscillator.frequency.setValueAtTime(220, this.audioContext.currentTime);
      oscillator.frequency.setValueAtTime(196, this.audioContext.currentTime + 0.15);
      gainNode.gain.setValueAtTime(0.3, this.audioContext.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + 0.3);
      oscillator.start(this.audioContext.currentTime);
      oscillator.stop(this.audioContext.currentTime + 0.3);
    } catch (error) { console.warn('错误音效播放失败:', error); }
  }

  playCompletionSound(taskType = 'checkin', options = {}) {
    const { badgeUnlocked = false, unitCompleted = false } = options;

    let audioFile;
    if (badgeUnlocked) {
      audioFile = 'audio/unlock_badge.mp3';
    } else if (unitCompleted) {
      audioFile = 'audio/complete_unit.mp3';
    } else {
      const taskAudioMap = {
        'checkin': 'audio/complete_checkin.mp3',
        'dialogue': 'audio/complete_dialogue.mp3',
        'review': 'audio/complete_review.mp3',
        'exam': 'audio/complete_exam.mp3',
        'reading': 'audio/complete_reading.mp3',
        'plan': 'audio/complete_plan.mp3'
      };
      audioFile = taskAudioMap[taskType] || 'audio/complete_checkin.mp3';
    }

    this.playCharacterSound(audioFile);
  }
}

// ✨ 2. 创建并导出服务实例，使其成为一个可以在其他文件中导入的模块
const audioService = new AudioService();
export default audioService;