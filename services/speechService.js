// services/speechService.js - Manual recording + remote ASR scoring

window.SpeechService = {
    getConfig() {
        return window.APP_CONFIG || {};
    },
    getAsrBaseUrl() {
        const cfg = this.getConfig();
        return (cfg.ASR_API_URL || '/api').trim();
    },

    async playPracticeAudio(path) {
        if (!path) return;
        return new Promise((resolve, reject) => {
            const audio = new Audio(path);
            audio.onended = () => resolve();
            audio.onerror = (err) => reject(err);
            audio.play().catch(reject);
        });
    },

    async startManualRecording() {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            throw new Error('当前设备不支持录音');
        }

        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const recorder = this.createRecorder(stream);

        return {
            stop: async () => {
                const blob = await recorder.stop();
                stream.getTracks().forEach((t) => t.stop());
                return { blob, mimeType: recorder.mimeType || blob.type || 'audio/webm' };
            }
        };
    },

    async assessAudioBlob(targetText, recordingResult) {
        const cfg = this.getConfig();
        const asrUrl = this.getAsrBaseUrl();
        if (!asrUrl) {
            throw new Error('ASR 未配置，请先设置 ASR_API_URL');
        }
        if (!recordingResult || !recordingResult.blob) {
            throw new Error('录音数据为空');
        }

        const form = new FormData();
        form.append('audio', recordingResult.blob, 'recording.webm');
        form.append('target_text', targetText || '');

        const controller = new AbortController();
        const timeout = cfg.ASR_TIMEOUT_MS || 20000;
        const timer = setTimeout(() => controller.abort(), timeout);

        try {
            const response = await fetch(`${asrUrl.replace(/\/$/, '')}/asr/score`, {
                method: 'POST',
                body: form,
                signal: controller.signal
            });
            if (!response.ok) {
                throw new Error('ASR 服务不可用');
            }
            const data = await response.json();

            if (data && data.error) {
                throw new Error(data.message || '识别失败，请重试');
            }

            const stars = typeof data.stars === 'number' ? data.stars : 1;
            const overallScore = Math.max(0, Math.min(100, stars * 20));

            return {
                overallScore,
                recognized: data.recognized || '',
                similarity: data.similarity || 0,
                confidence: data.confidence || -1,
                stars
            };
        } finally {
            clearTimeout(timer);
        }
    },

    createRecorder(stream) {
        const options = {};
        const candidates = [
            'audio/webm;codecs=opus',
            'audio/webm',
            'audio/mp4'
        ];
        let chosen = '';
        for (const c of candidates) {
            if (MediaRecorder.isTypeSupported(c)) {
                chosen = c;
                break;
            }
        }
        if (chosen) options.mimeType = chosen;

        const chunks = [];
        const recorder = new MediaRecorder(stream, options);
        recorder.ondataavailable = (event) => {
            if (event.data && event.data.size > 0) chunks.push(event.data);
        };

        recorder.start();

        return {
            mimeType: chosen,
            stop() {
                return new Promise((resolve, reject) => {
                    recorder.onstop = () => {
                        resolve(new Blob(chunks, { type: chosen || 'audio/webm' }));
                    };
                    recorder.onerror = (e) => reject(e.error || e);
                    recorder.stop();
                });
            }
        };
    }
};
