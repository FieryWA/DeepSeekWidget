# DeepSeek 赛博朋克余额小组件 🐋⚡

基于 iOS Scriptable 的赛博朋克风格 DeepSeek 余额小组件。

- 🖼️ 平时显示赛博朋克鲸鱼图片
- 💰 每 30 秒自动切换显示余额（霓虹风格 UI）
- 🔄 每 30 分钟通过 Shortcuts 自动化查询余额
- 🔐 API Key 存储在 iOS Keychain 中

## 🎨 美术风格

赛博朋克 × 新黑色电影霓虹美学（Cyberpunk / Neo-Noir Neon Art）

| 元素 | 色值 |
|------|------|
| 深蓝紫背景 | `#0A0E17` → `#1B2A4A` |
| 霓虹青 | `#00F0FF` |
| 霓虹紫 | `#B026FF` |
| 霓虹绿 | `#00ff41` |
| 文字 | `#FFFFFF` + 青紫双色光晕 |

## 📦 项目文件

| 文件 | 用途 |
|------|------|
| `DeepSeekWidget.js` | 小组件主脚本，负责 UI 渲染和轮播 |
| `DeepSeekFetcher.js` | 余额查询脚本，供 Shortcuts 调用 |
| `deepseek_cyberpunk_whale.png` | 赛博朋克鲸鱼图片（1024×1024） |

## 🚀 部署步骤

### 第一步：安装 Scriptable

从 App Store 下载 [Scriptable](https://apps.apple.com/app/scriptable/id1405459188)。

### 第二步：放入文件

1. 打开 iOS「文件」App
2. 找到「iCloud Drive」→「Scriptable」
3. 将以下文件放入此文件夹：
   - `DeepSeekWidget.js`
   - `DeepSeekFetcher.js`
   - `deepseek_cyberpunk_whale.png`

### 第三步：设置 API Key

在 Scriptable App 中手动运行一次 `DeepSeekFetcher.js`：

1. 打开 Scriptable App
2. 点击 `DeepSeekFetcher`
3. 在弹出的对话框中输入 DeepSeek API Key（sk- 开头）
4. API Key 会安全存储在 iOS Keychain 中

或者手动在 Scriptable 中运行以下代码设置：

```javascript
Keychain.set("deepseek-api-key-v1", "sk-你的APIKey");
```

### 第四步：创建 Shortcuts 自动化（每 30 分钟）

1. 打开 iOS「快捷指令」App
2. 底部切换到「自动化」标签
3. 点击右上角「+」→「创建个人自动化」
4. 选择「时间」→「每 30 分钟」→ 点「下一步」
5. 点击「添加操作」→ 搜索「Scriptable」→ 选择「Run Script」
6. 在「Script」字段选择 `DeepSeekFetcher`
7. 点「下一步」→ 关闭「运行前询问」→ 点「完成」

> ⚠️ 快捷指令自动化中务必关闭「运行前询问」，否则每次都会弹窗确认。

### 第五步：添加小组件到桌面

1. 长按 iPhone 桌面 → 点左上角「+」
2. 搜索「Scriptable」→ 选择「小尺寸」（方形）
3. 添加后长按小组件 →「编辑小组件」
4. 在「Script」字段选择 `DeepSeekWidget`

## 🔄 工作原理

```
┌─────────────────────────────────────────┐
│            iOS 桌面 Widget              │
│                                         │
│   🐋 图片模式 (30s)                     │
│   ───────────────                       │
│   显示赛博朋克鲸鱼图 + 扫描线            │
│        │                                │
│        │ 30 秒自动切换                   │
│        ▼                                │
│   💰 余额模式 (30s)                      │
│   ───────────────                       │
│   霓虹边框 + 余额大字 + 模型名 + 时间     │
│        │                                │
│        │ 30 秒自动切换                   │
│        ▼                                │
│   🐋 图片模式 ...（循环）                │
│                                         │
│   ─ ─ ─ ─ 后台 ─ ─ ─ ─                 │
│   Shortcuts 每 30 分钟                  │
│   → DeepSeekFetcher                     │
│   → API 查询余额                         │
│   → 写入状态文件                         │
└─────────────────────────────────────────┘
```

## ⚠️ 注意事项

- iOS 控制 Widget 刷新频率，实际 30 秒切换可能不是精确的（误差在 1-2 分钟内）
- Shortcuts 自动化需要 iOS 14+ ，建议 iOS 16+
- DeepSeek API 余额接口可能变更，如查询失败请检查 `API_ENDPOINTS` 数组
- 图片文件需要保留在 Scriptable 文件夹中，Widget 才能读取
- 余额数据超过 30 分钟未更新时，Widget 会只显示图片（避免显示过期数据）

## 🛠️ 调试

在 Scriptable App 中运行 `DeepSeekWidget.js` 查看日志输出，可以检查：
- 状态文件是否正确读取
- 余额数据是否新鲜
- 当前显示模式

## 📝 自定义

| 变量 | 位置 | 默认值 | 说明 |
|------|------|--------|------|
| `TOGGLE_SECONDS` | Widget 脚本顶部 | `30` | 图片/余额切换间隔 |
| `BALANCE_TTL` | Widget 脚本顶部 | `1800` | 余额数据有效期（秒） |
| `API_ENDPOINTS` | Fetcher 脚本 | 见代码 | DeepSeek API 余额端点列表 |
