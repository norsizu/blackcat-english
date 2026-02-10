# 动态词库清单说明

> 说明：当前运行时词库加载入口已改为 `data/index.js`（`TEXTBOOK_SERIES_REGISTRY`）。
> `data/manifest/vocabulary-manifest.json` 仅保留作历史/工具参考，不再是前端主入口。
> 统一规范请看：`data/vocabulary/README.md`。

## 1. 清单结构

```json
{
  "version": 1,
  "series": [
    {
      "id": "grade6b",
      "name": "六年级下册",
      "dataKey": "六年级下册",
      "cover": null,
      "gradient": "from-[#FFD166] to-[#F4A261]",
      "description": "六年级下册课本词汇与句型练习",
      "tags": ["课本", "六下"],
      "units": [
        { "source": "./data/vocabulary/textbook/grade6b/unit1.json" }
      ]
    }
  ]
}
```

## 2. 单元词库 JSON 结构

```json
{
  "subCategory": "六年级下册 Unit 1",
  "words": [
    {
      "word": "live",
      "phonetic": "/lɪv/",
      "translation": "居住；生活",
      "word_audio": "practice/textbook/grade6b_unit1/words/live.mp3",
      "sentence": "Ted and his family live in Beijing.",
      "sentence_translation": "Ted 和他的家人住在北京。",
      "sentence_audio": "practice/textbook/grade6b_unit1/sentences/live.mp3"
    }
  ]
}
```

## 3. 新增词库流程（运行时入口）

1. 新建词库文件到 `data/vocabulary/<series>/`。
2. 把新词库路径写进 `data/index.js` 的 `TEXTBOOK_SERIES_REGISTRY[].units`。
3. 按 `data/vocabulary/README.md` 的路径规则放音频。
4. 刷新页面即可自动出现。

## 4. 音频增量生成（避免重复调用 API）

`audio_generation_manifest.json` 是由源数据自动重建出来的缓存文件（不需要手工维护）。
当你更新词库/对话后，先重建全量清单：

```bash
node scripts/rebuild_audio_manifest.js
```

真正给 TTS（例如 Google AI Studio）使用时，改为跑增量队列：

```bash
python3 scripts/build_incremental_audio_queue.py
```

如果你这次要“全量重生”（含已存在音频），使用：

```bash
python3 scripts/build_incremental_audio_queue.py --force-all
```

按词库/系列局部生成（推荐）：

```bash
# 只跑六年级下册
python3 scripts/build_incremental_audio_queue.py --series 六年级下册

# 只跑某一个 unit
python3 scripts/build_incremental_audio_queue.py --unit "六年级下册 Unit 1"

# 只跑某个词库 JSON（最精准，建议你以后主要用这个）
python3 scripts/build_incremental_audio_queue.py --source-file grade6b/unit1.json
```

运行后会输出 3 个文件：

- `data/manifest/audio_generation_pending.json`
  - 仅包含待生成项（`missing_file` / `content_changed`）。
- `data/manifest/audio_tts_tasks_pending.tsv`
  - 仅包含待生成项，适合直接喂给批量语音生成流程。
- `data/manifest/audio_generation_state.json`
  - 本地状态文件，记录每个 `audio_path` 的内容指纹与文件时间戳。

### 推荐工作流

1. 更新词库/对话后，先重新生成全量 manifest（保持完整）。
   `node scripts/rebuild_audio_manifest.js`
2. 执行 `python3 scripts/build_incremental_audio_queue.py --source-file <你的词库路径片段>`。
3. 只对 `audio_tts_tasks_pending.tsv` 中的条目调用 Google AI Studio API。
4. 生成完音频后，再执行一次同样命令。
5. 当 `pending_items = 0`，表示本轮音频已全部补齐且无变更遗漏。

### 机制说明

- 新增条目：如果目标 mp3 不存在，会进入 pending。
- 文本改动：即使 mp3 已存在，内容指纹变化也会进入 pending（防止旧音频）。
- 已生成条目：不会重复进入 pending，避免重复成本。
