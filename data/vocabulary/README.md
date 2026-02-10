# 词库与音频路径规范（统一规则）

这里是新增词库的唯一操作规范。以后只要按这个规则放 JSON 和音频，前端就能稳定加载。

## 1. 词库入口（唯一入口）

所有可见词库都在 `data/index.js` 的 `TEXTBOOK_SERIES_REGISTRY` 里注册。

新增词库只需：
1. 在 `data/vocabulary/<series>/` 下添加若干 JSON。
2. 把这些 JSON 路径写进 `data/index.js` 对应 `series.units` 列表。

## 2. 词库 JSON 格式

每个 JSON 的结构固定如下：

```json
{
  "subCategory": "小学必背单词 学习用品 (School Supplies)",
  "words": [
    {
      "word": "pen",
      "phonetic": "/pen/",
      "translation": "钢笔",
      "word_audio": "practice/primary_required/words/01-school-supplies-pen.mp3",
      "sentence": "I have a new pen.",
      "sentence_translation": "我有一支新钢笔。",
      "sentence_audio": "practice/primary_required/sentences/01-school-supplies-pen.mp3"
    }
  ]
}
```

## 3. 目录结构（固定）

```
data/vocabulary/
  high_frequency/
    01-level-1.json
    02-level-2.json
    ...
  primary_required/
    01-school-supplies.json
    02-body-parts.json
    ...
```

## 4. 音频路径规则（固定）

音频文件统一放在 `practice/<series>/` 下，并使用“分类前缀+单词”的扁平命名：

```
practice/<series>/words/<categoryPrefix>-<word>.mp3
practice/<series>/sentences/<categoryPrefix>-<word>.mp3
```

例子：
```
practice/high_frequency/words/01-level-1-for.mp3
practice/high_frequency/sentences/01-level-1-for.mp3
practice/primary_required/words/01-school-supplies-pen.mp3
practice/primary_required/sentences/01-school-supplies-pen.mp3
```

其中 `<categoryPrefix>` 就是该 JSON 文件名（不含 `.json`）。

## 5. 新增词库流程（最小操作）

1. 新增 JSON 到 `data/vocabulary/<series>/`
2. 更新 `data/index.js` 中对应 `series.units`
3. 按规则放音频到 `practice/<series>/words` 和 `practice/<series>/sentences`
4. 刷新页面即可看到

