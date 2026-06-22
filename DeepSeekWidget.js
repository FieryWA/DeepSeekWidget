// ─────────────────────────────────────────────────────
//  DeepSeekWidget.js — 赛博朋克余额小组件
//  • App 内运行：查 API → 通知 → 预览余额
//  • 桌面 Widget：每次刷新 图片 ↔ 余额 翻转
//  • Shortcuts 自动化：每 30 分钟运行 DeepSeekFetcher
// ─────────────────────────────────────────────────────

// ════════════ 配置 ════════════
const STATE_FILE       = "deepseek-state.json";
const IMAGE_FILE       = "deepseek_cyberpunk_whale.png";
const TOGGLE_SECONDS   = 30;    // Widget 刷新请求间隔（秒）
const BALANCE_TTL      = 1800;  // 余额数据有效期（秒）

// ── 赛博朋克色板 ──
const C_BG_DEEP         = "#0A0E17";
const C_BG_MID          = "#1B2A4A";
const C_NEON_CYAN       = "#00F0FF";
const C_NEON_PURPLE     = "#B026FF";
const C_NEON_GREEN      = "#00ff41";
const C_WHITE           = "#FFFFFF";
const C_DIM_CYAN        = "#0088AA";
const C_BORDER_DIM      = "#1E3A5F";

// ── API 配置 ──
const API_ENDPOINTS = ["https://api.deepseek.com/user/balance"];
const KEYCHAIN_KEY  = "deepseek-api-key-v1";

// ═══════════════════════════════════════════════════
//  主入口
// ═══════════════════════════════════════════════════

async function main() {
  const widget = new ListWidget();
  const fm = FileManager.iCloud();
  const inApp = !config.runsInWidget;
  let state = loadState(fm);
  const now = Date.now() / 1000;

  // ── App 内运行：查 API + 通知 + 显示余额 ──
  if (inApp) {
    console.log("📱 App 内运行 — 查询余额中...");
    state = await fetchAndUpdateState(fm);
    if (state && state.balance !== undefined) {
      showNotification(state);
    }
    renderBalanceMode(widget, state);
  }
  // ── 桌面 Widget：翻转模式 ──
  else {
    const showBalance = shouldFlipToBalance(state, now);
    if (showBalance) {
      renderBalanceMode(widget, state);
    } else {
      renderImageMode(widget, fm);
    }
    // 记录本次显示的模式，供下次翻转
    saveWidgetLastMode(fm, showBalance ? "balance" : "image");
  }

  // 请求下次刷新
  widget.refreshAfterDate = new Date(Date.now() + TOGGLE_SECONDS * 1000);

  Script.setWidget(widget);
  Script.complete();
}

// ═══════════════════════════════════════════════════
//  翻转逻辑（桌面 Widget）
// ═══════════════════════════════════════════════════

function shouldFlipToBalance(state, now) {
  if (!hasFreshBalance(state, now)) return false;
  // 每次刷新翻转：上次显示 image → 这次显示 balance；反之亦然
  const lastMode = (state && state.widgetLastMode) || "balance";
  return lastMode !== "balance";
}

function saveWidgetLastMode(fm, mode) {
  try {
    const statePath = fm.documentsDirectory() + "/" + STATE_FILE;
    let state = {};
    if (fm.fileExists(statePath)) {
      state = JSON.parse(fm.readString(statePath));
    }
    state.widgetLastMode = mode;
    fm.writeString(statePath, JSON.stringify(state));
  } catch (e) {
    console.log("⚠️ 保存 widgetLastMode 失败：" + e.message);
  }
}

// ═══════════════════════════════════════════════════
//  App 内：查 API → 保存 → 返回最新 state
// ═══════════════════════════════════════════════════

async function fetchAndUpdateState(fm) {
  const apiKey = await getApiKey();
  if (!apiKey) {
    console.log("❌ 未设置 API Key");
    return loadState(fm);
  }

  let result = null;
  for (const endpoint of API_ENDPOINTS) {
    try {
      result = await fetchBalance(endpoint, apiKey);
      console.log(`✅ API 成功：${endpoint}`);
      break;
    } catch (e) {
      console.log(`⚠️ ${endpoint} 失败：${e.message}`);
    }
  }

  if (!result) {
    console.log("❌ API 查询失败，使用缓存数据");
    return loadState(fm);
  }

  // 保留已有的 widgetLastMode
  const existing = loadState(fm);
  const state = {
    mode: "balance",
    balance: result.balance,
    currency: result.currency || "¥",
    model: "DeepSeek-V4-Pro",
    lastFetchTime: new Date().toISOString(),
    lastFetchTimestamp: Math.floor(Date.now() / 1000),
    widgetLastMode: (existing && existing.widgetLastMode) || "balance",
  };

  const statePath = fm.documentsDirectory() + "/" + STATE_FILE;
  fm.writeString(statePath, JSON.stringify(state, null, 2));
  console.log("💾 状态已保存：" + statePath);
  console.log("📊 余额：" + state.currency + " " + state.balance);

  return state;
}

// ═══════════════════════════════════════════════════
//  通知
// ═══════════════════════════════════════════════════

function showNotification(state) {
  const notify = new Notification();
  notify.title = "DeepSeek 余额";
  notify.body = `${state.currency || "¥"} ${state.balance} | ${state.model || "DeepSeek-V4-Pro"}`;
  notify.sound = null;
  notify.schedule();
  console.log("🔔 通知已发送");
}

// ═══════════════════════════════════════════════════
//  状态管理
// ═══════════════════════════════════════════════════

function loadState(fm) {
  try {
    const statePath = fm.documentsDirectory() + "/" + STATE_FILE;
    if (!fm.fileExists(statePath)) return null;
    return JSON.parse(fm.readString(statePath));
  } catch (e) {
    return null;
  }
}

function hasFreshBalance(state, now) {
  if (!state || !state.balance) return false;
  const ts = state.lastFetchTimestamp || 0;
  return (now - ts) < BALANCE_TTL;
}

// ═══════════════════════════════════════════════════
//  模式 1：显示鲸鱼图片
// ═══════════════════════════════════════════════════

function renderImageMode(widget, fm) {
  widget.setPadding(0, 0, 0, 0);
  widget.backgroundColor = new Color(C_BG_DEEP);

  const imgPath = fm.documentsDirectory() + "/" + IMAGE_FILE;
  if (fm.fileExists(imgPath)) {
    widget.backgroundImage = fm.readImage(imgPath);
  } else {
    widget.addSpacer();
    const placeholder = widget.addText("🐋");
    placeholder.font = Font.systemFont(60);
    placeholder.centerAlignText();
    widget.addSpacer();
    const tip = widget.addText("请将 deepseek_cyberpunk_whale.png\n放入 Scriptable 文件夹");
    tip.font = Font.systemFont(8);
    tip.textColor = new Color(C_DIM_CYAN);
    tip.centerAlignText();
  }

  widget.addSpacer();
  const footerStack = widget.addStack();
  footerStack.layoutHorizontally();
  footerStack.centerAlignContent();
  footerStack.addSpacer();
  const hint = footerStack.addText("◈ DEEPSEEK ◈");
  hint.font = Font.boldSystemFont(7);
  hint.textColor = new Color(C_NEON_CYAN, 0.7);
  hint.shadowColor = new Color(C_BG_DEEP, 0.8);
  hint.shadowRadius = 2;
  hint.shadowOffset = new Point(0, 0);
  footerStack.addSpacer();
}

// ═══════════════════════════════════════════════════
//  模式 2：显示余额（赛博朋克风格）
// ═══════════════════════════════════════════════════

function renderBalanceMode(widget, state) {
  widget.setPadding(0, 8, 0, 8);
  widget.backgroundColor = new Color(C_BG_DEEP);

  // ── 顶部装饰线 ──
  const topLine = widget.addText("━".repeat(18));
  topLine.font = Font.systemFont(5);
  topLine.textColor = new Color(C_NEON_CYAN, 0.3);
  topLine.centerAlignText();
  topLine.minimumScaleFactor = 0.1;

  widget.addSpacer(4);

  // ── 标题 ──
  const title = widget.addText("⚡ DEEPSEEK");
  title.font = Font.boldSystemFont(9);
  title.textColor = new Color(C_NEON_CYAN);
  title.centerAlignText();
  title.shadowColor = new Color(C_NEON_CYAN, 0.5);
  title.shadowRadius = 3;
  title.shadowOffset = new Point(0, 0);

  widget.addSpacer(4);

  // ── 居中包裹器 ──
  const hWrapper = widget.addStack();
  hWrapper.layoutHorizontally();
  hWrapper.addSpacer();

  // ── 霓虹边框卡片 ──
  const cardStack = hWrapper.addStack();
  cardStack.layoutVertically();
  cardStack.centerAlignContent();
  cardStack.setPadding(10, 14, 10, 14);
  cardStack.cornerRadius = 6;
  cardStack.borderWidth = 1;
  cardStack.borderColor = new Color(C_NEON_CYAN, 0.5);
  cardStack.backgroundColor = new Color("#0D1525");

  const balLabel = cardStack.addText("余  额");
  balLabel.font = Font.systemFont(7);
  balLabel.textColor = new Color(C_NEON_CYAN, 0.7);
  balLabel.centerAlignText();

  cardStack.addSpacer(2);

  const amount = cardStack.addText(formatBalance(state));
  amount.font = Font.boldSystemFont(22);
  amount.textColor = new Color(C_WHITE);
  amount.centerAlignText();
  amount.shadowColor = new Color(C_NEON_PURPLE, 0.6);
  amount.shadowRadius = 6;
  amount.shadowOffset = new Point(0, 0);

  hWrapper.addSpacer();

  widget.addSpacer(4);

  // ── 底部分隔线 ──
  const sepStack = widget.addStack();
  sepStack.layoutHorizontally();
  sepStack.centerAlignContent();
  sepStack.addSpacer();
  const sepLeft = sepStack.addText("╾");
  sepLeft.font = Font.systemFont(6);
  sepLeft.textColor = new Color(C_NEON_PURPLE, 0.5);
  sepStack.addSpacer(4);
  const sepDot = sepStack.addText("◈");
  sepDot.font = Font.systemFont(6);
  sepDot.textColor = new Color(C_NEON_CYAN, 0.6);
  sepStack.addSpacer(4);
  const sepRight = sepStack.addText("╼");
  sepRight.font = Font.systemFont(6);
  sepRight.textColor = new Color(C_NEON_PURPLE, 0.5);
  sepStack.addSpacer();

  widget.addSpacer(3);

  // ── 模型名称 ──
  const modelName = (state && state.model) || "DeepSeek-V4-Pro";
  const model = widget.addText("🤖 " + modelName);
  model.font = Font.systemFont(7);
  model.textColor = new Color(C_NEON_GREEN, 0.8);
  model.centerAlignText();
  model.shadowColor = new Color(C_NEON_GREEN, 0.3);
  model.shadowRadius = 2;
  model.shadowOffset = new Point(0, 0);

  widget.addSpacer(2);

  // ── 上次查询时间 ──
  const timeStr = (state && state.lastFetchTime)
    ? formatTime(state.lastFetchTime)
    : "---";
  const timeText = widget.addText("🕐 " + timeStr);
  timeText.font = Font.systemFont(6);
  timeText.textColor = new Color(C_DIM_CYAN, 0.8);
  timeText.centerAlignText();

  widget.addSpacer(4);

  // 底部装饰线
  const bottomLine = widget.addText("━".repeat(18));
  bottomLine.font = Font.systemFont(5);
  bottomLine.textColor = new Color(C_NEON_CYAN, 0.15);
  bottomLine.centerAlignText();
  bottomLine.minimumScaleFactor = 0.1;

  addScanlineIndicator(widget);
}

// ═══════════════════════════════════════════════════
//  扫描线指示器
// ═══════════════════════════════════════════════════

function addScanlineIndicator(widget) {
  widget.addSpacer(1);
  const indicator = widget.addText("◈ ◈ ◈");
  indicator.font = Font.systemFont(5);
  const phase = Math.floor(Date.now() / 1000) % 3;
  indicator.textColor = new Color(C_NEON_CYAN, 0.3);
  indicator.centerAlignText();
}

// ═══════════════════════════════════════════════════
//  格式化工具
// ═══════════════════════════════════════════════════

function formatBalance(state) {
  if (!state) return "---";
  const currency = state.currency || "¥";
  const amount = state.balance;
  if (amount === undefined || amount === null) return "---";
  const num = Number(amount);
  if (isNaN(num)) return String(amount);
  return currency + " " + num.toFixed(2);
}

function formatTime(isoStr) {
  try {
    const d = new Date(isoStr);
    const pad = n => String(n).padStart(2, "0");
    return `${pad(d.getMonth()+1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  } catch (e) {
    return isoStr;
  }
}

// ═══════════════════════════════════════════════════
//  API 调用（App 内运行时使用）
// ═══════════════════════════════════════════════════

async function getApiKey() {
  try {
    const stored = Keychain.get(KEYCHAIN_KEY);
    if (stored) return stored;
  } catch (e) {}

  const alert = new Alert();
  alert.title = "🔑 设置 DeepSeek API Key";
  alert.message = "请输入你的 DeepSeek API Key（sk-开头）\n\nKey 将安全存储在 iOS Keychain 中。";
  alert.addTextField("sk-", "");
  alert.addAction("保存");
  alert.addDestructiveAction("取消");

  const idx = await alert.present();
  if (idx === -1 || idx === undefined) return null;

  const rawKey = alert.textFieldValue(0);
  if (!rawKey || !rawKey.startsWith("sk-")) {
    const errAlert = new Alert();
    errAlert.title = "格式错误";
    errAlert.message = "API Key 应以 sk- 开头";
    errAlert.addAction("好");
    await errAlert.present();
    return null;
  }

  try { Keychain.set(KEYCHAIN_KEY, rawKey); } catch (e) {}
  return rawKey;
}

async function fetchBalance(endpoint, apiKey) {
  const req = new Request(endpoint);
  req.method = "GET";
  req.headers = {
    "Authorization": "Bearer " + apiKey,
    "Accept": "application/json",
  };
  req.timeoutInterval = 15;

  const resp = await req.loadJSON();
  console.log("📥 API 响应：" + JSON.stringify(resp).substring(0, 200));
  return parseBalanceResponse(resp);
}

function parseBalanceResponse(data) {
  if (data.balance_infos && data.balance_infos.length > 0) {
    const info = data.balance_infos[0];
    const currencyMap = { "CNY": "¥", "USD": "$", "EUR": "€", "GBP": "£" };
    return {
      balance: parseFloat(info.total_balance),
      currency: currencyMap[info.currency] || info.currency || "¥",
    };
  }
  if (data.data && data.data.balance !== undefined) {
    return {
      balance: parseFloat(data.data.balance),
      currency: data.data.currency || "¥",
    };
  }
  if (data.balance !== undefined) {
    return {
      balance: parseFloat(data.balance),
      currency: data.currency || "¥",
    };
  }
  if (data.total_balance !== undefined) {
    return {
      balance: parseFloat(data.total_balance),
      currency: "¥",
    };
  }
  if (data.available_balance !== undefined) {
    return {
      balance: parseFloat(data.available_balance),
      currency: "¥",
    };
  }
  throw new Error("无法识别的响应格式：" + JSON.stringify(data));
}

// ═══════════════════════════════════════════════════
//  启动
// ═══════════════════════════════════════════════════

await main();
