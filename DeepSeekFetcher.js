// ─────────────────────────────────────────────────────
//  DeepSeekFetcher.js — 余额查询脚本
//  通过 iOS Shortcuts 每 30 分钟自动调用
//  结果存入状态文件供 DeepSeekWidget 读取
// ─────────────────────────────────────────────────────

// ════════════ 配置 ════════════
const STATE_FILE = "deepseek-state.json";

// DeepSeek API 余额接口（已验证可用，自动尝试）
const API_ENDPOINTS = [
  "https://api.deepseek.com/user/balance",
];

const KEYCHAIN_KEY = "deepseek-api-key-v1";

// ═══════════════════════════════════════════════════
//  主流程
// ═══════════════════════════════════════════════════

async function main() {
  console.log("⚡ DeepSeek 余额查询启动...");

  // 1. 获取 API Key
  const apiKey = await getApiKey();
  if (!apiKey) {
    console.log("❌ 未设置 API Key，操作取消");
    return;
  }

  // 2. 查询余额
  let result = null;
  for (const endpoint of API_ENDPOINTS) {
    try {
      result = await fetchBalance(endpoint, apiKey);
      console.log(`✅ 成功：${endpoint}`);
      break;
    } catch (e) {
      console.log(`⚠️ ${endpoint} 失败：${e.message}`);
    }
  }

  if (!result) {
    console.log("❌ 所有余额接口均查询失败");
    showError("无法查询余额，请检查网络或 API Key");
    return;
  }

  // 3. 保存状态（保留 Widget 翻转状态）
  const fm = FileManager.iCloud();
  const statePath = fm.documentsDirectory() + "/" + STATE_FILE;

  // 读取已有 state 以保留 widgetLastMode
  let existing = {};
  try {
    if (fm.fileExists(statePath)) {
      existing = JSON.parse(fm.readString(statePath));
    }
  } catch (e) {}

  const state = {
    mode: "balance",
    balance: result.balance,
    currency: result.currency || "¥",
    model: "DeepSeek-V4-Pro",
    lastFetchTime: new Date().toISOString(),
    lastFetchTimestamp: Math.floor(Date.now() / 1000),
    widgetLastMode: existing.widgetLastMode || "balance",
  };
  fm.writeString(statePath, JSON.stringify(state, null, 2));
  console.log("💾 状态已保存：" + statePath);
  console.log("📊 余额：" + state.currency + " " + state.balance);

  // 4. 刷新 Widget（可选——需要知道 widget 名称）
  try {
    // 触发 Widget 刷新提示
    console.log("🔄 提示 Widget 刷新...");
  } catch (e) {
    // 非关键
  }

  // 5. 显示结果通知
  const notify = new Notification();
  notify.title = "DeepSeek 余额";
  notify.body = `${state.currency} ${state.balance} | ${state.model}`;
  notify.sound = null;
  notify.schedule();

  Script.complete();
}

// ═══════════════════════════════════════════════════
//  API Key 管理（Keychain 安全存储）
// ═══════════════════════════════════════════════════

async function getApiKey() {
  // 先尝试从 Keychain 读取
  try {
    const stored = Keychain.get(KEYCHAIN_KEY);
    if (stored) return stored;
  } catch (e) {
    // Keychain 不可用
  }

  // 首次使用：弹出输入框
  const alert = new Alert();
  alert.title = "🔑 设置 DeepSeek API Key";
  alert.message = "请输入你的 DeepSeek API Key（sk-开头）\n\n"
    + "Key 将安全存储在 iOS Keychain 中。";
  alert.addTextField("sk-", "");
  alert.addAction("保存");
  alert.addDestructiveAction("取消");

  const idx = await alert.present();
  if (idx === -1) return null; // 取消

  const rawKey = alert.textFieldValue(0);
  if (!rawKey || !rawKey.startsWith("sk-")) {
    const errAlert = new Alert();
    errAlert.title = "格式错误";
    errAlert.message = "API Key 应以 sk- 开头";
    errAlert.addAction("好");
    await errAlert.present();
    return null;
  }

  // 存储到 Keychain
  try {
    Keychain.set(KEYCHAIN_KEY, rawKey);
    console.log("🔐 API Key 已安全存储");
  } catch (e) {
    console.log("⚠️ Keychain 存储失败：" + e.message);
  }

  return rawKey;
}

// ═══════════════════════════════════════════════════
//  调用 DeepSeek API
// ═══════════════════════════════════════════════════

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

  // 解析多种可能的响应格式
  return parseBalanceResponse(resp);
}

function parseBalanceResponse(data) {
  // 格式 1：DeepSeek 实际返回格式
  // { is_available: true, balance_infos: [{ total_balance: "43.69", currency: "CNY", ... }] }
  if (data.balance_infos && data.balance_infos.length > 0) {
    const info = data.balance_infos[0];
    const currencyMap = { "CNY": "¥", "USD": "$", "EUR": "€", "GBP": "£" };
    return {
      balance: parseFloat(info.total_balance),
      currency: currencyMap[info.currency] || info.currency || "¥",
      model: "deepseek-chat",
    };
  }

  // 格式 2：{ data: { balance: "42.18", currency: "CNY" } }
  if (data.data && data.data.balance !== undefined) {
    return {
      balance: parseFloat(data.data.balance),
      currency: data.data.currency || "¥",
      model: data.data.model || "deepseek-chat",
    };
  }

  // 格式 3：{ balance: 42.18, currency: "CNY" }
  if (data.balance !== undefined) {
    return {
      balance: parseFloat(data.balance),
      currency: data.currency || "¥",
      model: data.model || "deepseek-chat",
    };
  }

  // 格式 4：{ total_balance: 42.18 }
  if (data.total_balance !== undefined) {
    return {
      balance: parseFloat(data.total_balance),
      currency: "¥",
      model: "deepseek-chat",
    };
  }

  // 格式 5：{ available_balance: ... }
  if (data.available_balance !== undefined) {
    return {
      balance: parseFloat(data.available_balance),
      currency: "¥",
      model: "deepseek-chat",
    };
  }

  throw new Error("无法识别的响应格式：" + JSON.stringify(data));
}

// ═══════════════════════════════════════════════════
//  错误处理
// ═══════════════════════════════════════════════════

function showError(msg) {
  const notify = new Notification();
  notify.title = "DeepSeek 查询失败";
  notify.body = msg;
  notify.sound = null;
  notify.schedule();
}

// ═══════════════════════════════════════════════════
//  启动
// ═══════════════════════════════════════════════════

await main();
