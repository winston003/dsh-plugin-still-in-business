// Layer 5 (Voice): BYO-key LLM 水管——全游戏唯一 LLM 调用口（宪法：嗓子是插件，不是器官）。
// =====================================================================
// 无钥匙时游戏照旧；配置只存 localStorage，零后端、零遥测。
// 硬约定：本模块不产生任何数字入账本；每局调用数/返回字符硬顶（FWX 记账、随复盘单导出）；
//         失败直接抛错，调用方自行降级到确定性路径，不重试第二次。
// =====================================================================
const FW_VOICE = (() => {
  const KEY = 'fw-voice-cfg';
  // 每局硬顶：验尸官一次 1 调用（BYO key 成本玩家自担，FWX.voice 记账随复盘单导出仍透明）。
  const CAP = { calls: 30, chars: 60000 };

  const cfg = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null') || null; } catch (e) { return null; } };
  const saveCfg = c => { try { localStorage.setItem(KEY, JSON.stringify(c || {})); } catch (e) { /* 私隐模式等：静默 */ } };
  const available = () => {
    const c = cfg();
    // base+key = BYO 直连；纯单机没有宿主代理口，缺一不可。
    return !!(c && c.base && c.key && c.model);
  };

  // 每局预算记账（FWX 运行时状态，不入档）
  const budget = () => { FWX.voice ||= { calls: 0, chars: 0 }; return FWX.voice; };

  async function chat(messages, { maxTokens = 4000, json = false, timeoutMs = 0 } = {}) {
    // 4000：思考型模型（GLM 系列）的思考 token 也计入 max_tokens——GLM-5.3-flash 实测思考吃 200–800 token，
    // 预算太小会被思考吃光导致空回复。
    const c = cfg();
    if (!available()) throw new Error('voice: not configured');
    const b = budget();
    if (b.calls >= CAP.calls) throw new Error('voice: call cap reached');
    b.calls++;
    const ctrl = timeoutMs > 0 && typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    const payload = JSON.stringify({
      model: c.model, messages, max_tokens: maxTokens, temperature: 0.4,
      ...(json ? { response_format: { type: 'json_object' } } : {}),
    });
    let res;
    try {
      res = await fetch(String(c.base).replace(/\/+$/, '') + '/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + c.key },
        body: payload,
        ...(ctrl ? { signal: ctrl.signal } : {}),
      });
    } finally { if (timer) clearTimeout(timer); }
    if (!res.ok) throw new Error('voice: HTTP ' + res.status);
    const data = await res.json();
    const msg = data && data.choices && data.choices[0] && data.choices[0].message || {};
    const txt = msg.content || '';
    b.chars += String(txt).length;
    if (b.chars > CAP.chars) throw new Error('voice: char cap reached');
    return String(txt);
  }

  return { available, cfg, saveCfg, chat, CAP };
})();
