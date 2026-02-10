# 小黑猫学英语 (Grace English)

面向儿童英语学习的本地 Web 应用，包含单词打卡、对话练习、模拟考试、错题本、徽章奖励和 ASR 发音评分。

## 1. 内置内容

当前仓库内置内容如下：

1. 高频词汇：219 词（5 个单元）
2. 小学必背单词：657 词（29 个单元）
3. 六年级下册词汇：41 词（6 个单元，课本内容）
4. 六年级下册对话：31 段


## 2. 本地部署（Docker）

### 2.1 环境要求

1. Docker Engine
2. Docker Compose Plugin
3. Node.js 18+

### 2.2 启动步骤

```bash
git clone https://github.com/<YOUR_ORG_OR_NAME>/grace_english.git
cd grace_english
cp .env.example .env
npm install
node build.js
docker compose up -d --build
```

启动前可先做 Compose 配置自检：

```bash
docker compose config -q
```

访问：

1. 应用：`http://localhost:8080`
2. 健康检查：`http://localhost:8080/api/health`

停止：

```bash
docker compose down
```

## 3. ASR 模型下载说明（重要）

### 3.1 自动下载（默认）

默认情况下，ASR 服务会在首次需要识别时按 `WHISPER_MODEL`（默认 `base`）尝试在线下载模型。

如果网络不通或 HuggingFace 访问受限，会出现：

1. `/api/health` 返回 `ready: false`
2. 识别接口提示模型不可用

### 3.2 手动预下载（推荐）

可先下载模型到本地，再让容器直接加载：

```bash
./scripts/download-whisper-model.sh base
```

下载后模型目录：

1. 宿主机：`asr_models/faster-whisper-base`
2. 容器内：`/models/faster-whisper-base`

然后在 `.env` 中设置：

```env
WHISPER_MODEL_PATH=/models/faster-whisper-base
```

重启服务：

```bash
docker compose up -d --build
```

## 4. 关键配置

`.env` 里常用项：

1. `WEB_PORT`：前端端口（默认 `8080`）
2. `WHISPER_MODEL`：模型名（默认 `base`）
3. `WHISPER_MODEL_PATH`：模型路径（设置后优先使用本地模型）
4. `ASR_DEVICE`：`cpu` 或 `cuda`
5. `PROGRESS_DB_PATH`：进度数据库路径（默认 `/models/grace_progress.sqlite3`）

`app-config.js` 里常用项：

1. `ASR_API_URL` 默认 `/api`（同源反代）
2. `PROGRESS_SYNC` 默认开启（同步到后端 `/state/progress`）

## 5. 每日任务机制

### 5.1 完成规则

1. 有可用对话数据时：必须完成“单词打卡 + 对话练习”
2. 没有可用对话数据时：自动降级为“仅单词打卡”

### 5.2 默认对话任务量

默认每天需完成 `3` 段对话，可在家长设置中修改。

### 5.3 测试模式

测试模式只用于快速走流程：

1. 题量缩减
2. 不计入学习统计（单词/对话/打卡/模考等）

## 6. 自定义词库

### 6.1 单元 JSON 格式

```json
{
  "subCategory": "我的词库 Unit 1",
  "words": [
    {
      "word": "apple",
      "phonetic": "/ˈæp.əl/",
      "translation": "苹果",
      "word_audio": "practice/custom/words/unit1-apple.mp3",
      "sentence": "This is an apple.",
      "sentence_translation": "这是一个苹果。",
      "sentence_audio": "practice/custom/sentences/unit1-apple.mp3"
    }
  ]
}
```

### 6.2 文件放置

1. 词库 JSON：`data/vocabulary/<your_series>/...json`
2. 单词音频：`practice/<your_series>/words/...mp3`
3. 例句音频：`practice/<your_series>/sentences/...mp3`

### 6.3 注册入口

编辑 `data/index.js` 的 `TEXTBOOK_SERIES_REGISTRY`，新增你的系列和 `units` 路径。

## 7. 自定义对话（含六上扩展）

如果你要补“六年级上册对话”，建议这样做：

1. 新建目录：`data/dialogues/textbook/grade6a/`
2. 按现有结构创建 `unit1.json` ~ `unit6.json`
3. 把音频放到 `practice/dialogues/grade6a/...mp3`
4. 在 `data/manifest/dialogue-manifest.json` 里新增 `grade6a` 系列与各 unit 的 `source`

对话文件结构可参考：

1. `data/dialogues/textbook/grade6b/unit1.json`

## 8. 自定义画廊（添加与解锁）

### 8.1 添加画廊内容

1. 新建系列目录：`gallery/<series_id>/`
2. 放入图片：按连续编号命名（例如 `01.jpg`, `02.jpg`, `03.jpg`）
3. 编辑 `data/rewards.js`，在 `window.REWARD_SERIES` 新增配置

示例：

```js
{
  id: 'mycat',
  name: '我的画廊',
  description: '自定义奖励系列',
  folder: 'gallery/mycat',
  total: 30,
  format: 'jpg',
  preview: 'gallery/mycat/01.jpg',
  unlockType: 'random'
}
```

注意：

1. `id` 需要唯一
2. `total` 必须与实际图片数量一致
3. 文件编号建议从 `01` 连续到 `total`

### 8.2 如何解锁

在非测试模式下，完成以下任一行为会触发一次随机解锁：

1. 完成一次单词打卡结算
2. 完成一次对话练习结算

解锁规则：

1. 从 `REWARD_SERIES` 里仍有“未解锁图片”的系列中随机选择
2. 每次解锁该系列中的一张未拥有图片
3. 该系列收集满后不再从该系列继续产出

## 9. 数据存储与备份

学习进度会写入两处：

1. 前端：`localStorage`（键：`grace_english_progress`）
2. 后端：SQLite（宿主机文件 `asr_models/grace_progress.sqlite3`）

备份：

```bash
cp asr_models/grace_progress.sqlite3 asr_models/grace_progress.sqlite3.bak.$(date +%Y%m%d_%H%M%S)
```

恢复：

```bash
cp asr_models/grace_progress.sqlite3.bak.YYYYMMDD_HHMMSS asr_models/grace_progress.sqlite3
docker compose restart asr
```

## 10. 常见问题

### 10.1 `health` 里 `ready:false`

说明模型尚未就绪。先看 `docker compose logs -f asr`，确认是正在下载还是下载失败。

### 10.2 启动后评分很慢

首次模型加载和热启动会慢，后续会明显变快。

### 10.3 改了源码页面没变化

需要重新构建前端 bundle：

```bash
node build.js
docker compose up -d --build
```

## 11. 常用排查命令

```bash
docker compose ps
docker compose logs -f asr
docker compose logs -f web
curl -sS http://127.0.0.1:8080/api/health
```

## 12. 许可证

MIT
