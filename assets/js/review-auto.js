(function () {
  'use strict';
  const M = window.M;
  const entries = new Map();
  const MIN_INTERVAL = 5 * 60 * 1000;
  const isDemo = () => Boolean(M.state && M.state.demo);
  const PAUSE_KEY = 'morrow.reviewAutoPaused';
  let paused = false;
  let timer = null;
  let running = null;
  try { paused = localStorage.getItem(PAUSE_KEY) === '1'; } catch { /* session-only preference */ }
  // These are intents, not templates. They ask the partner to do the thinking:
  // find the one thing that actually stands out, say why, and admit the gaps.
  const questions = {
    day: '读这一天的主线和小结。能从用户写下的事情开始，就别用完成率开场。看见一件真正花了心思的事，或一处值得留白的地方。今天还未结束时别给整天下结论。',
    week: '比较这一周每天有记录的节奏，挑一处有依据的反差，看看安排、实际计时和文字有没有讲出不同的故事。一周不足以证明星期规律。',
    month: '按自然周看计时、完成日中位数和样本量。用有代表性的两段说明变化，部分周和少量记录不足以推断趋势。',
    year: '比较每个月的样本量、领域和文字。沿着一件用户在意的事讲出起点和近况，找不到连续证据就只谈有记录的片段。不要根据一年推断季节性。',
    range: '只比较所选时间段和等长前段的可比日期，先核实两边覆盖情况。说出一个可靠差异或说明为什么暂时难以比较。',
    history: '核对跨时间抽取的回顾和分阶段汇总。若一件事在不同日期出现，用两处真实日期和短原话说明它有什么变化，找不到依据就只谈一个片段。抽样不能用来推断频率。'
  };

  function current() {
    const panel = document.querySelector('[data-auto-review]');
    const context = document.querySelector('[data-ai-context]');
    const scope = M.aiConfig?.syncScope() || 'local';
    const config = M.aiConfig?.current();
    return panel && context ? { panel, context, key: JSON.stringify([scope, config?.provider, config?.model, panel.dataset.reviewType, panel.dataset.reviewStart]) } : null;
  }
  function setText(node, selector, text) {
    const target = node.querySelector(selector);
    if (target) target.textContent = text;
  }
  // The analysis is written in Markdown; a status line is plain text. Rendering
  // both through the same helper keeps the two consistent.
  function setOutput(node, text) {
    const target = node.querySelector('[data-auto-output]');
    if (!target) return;
    if (M.renderMarkdown) target.innerHTML = M.renderMarkdown(text);
    else target.textContent = String(text == null ? '' : text);
  }
  M.latestObservation = function(input) {
    const view = current(), entry = view && entries.get(view.key);
    return !isDemo() && view && view.panel.dataset.autoEligible === 'true' && entry?.input === input && !entry.incomplete && !entry.error && !running ? entry.text || '' : '';
  };
  function render() {
    const currentView = current();
    if (!currentView) return;
    const { panel, context, key } = currentView;
    const peek = document.querySelector('[data-partner-peek]');
    if (peek) {
      const latest = M.latestObservation(context.value.trim());
      const text = latest.replace(/[*#_`>]/g,'').trim();
      peek.hidden = !text;
      setText(peek,'span',text.length>112 ? text.slice(0,112)+'…' : text);
    }
    if (isDemo()) {
      setOutput(panel, '示例模式不会发起 AI 请求。');
      setText(panel, '[data-auto-status]', '');
      return;
    }
    const entry = entries.get(key);
    setText(panel, '[data-auto-toggle]', paused ? '开启自动分析' : '暂停自动分析');
    const button = panel.querySelector('[data-auto-refresh]');
    if (button) button.disabled = Boolean(running) || panel.dataset.autoEligible !== 'true';
    if (panel.dataset.autoEligible !== 'true') {
      setOutput(panel, '有记录后，我会在这里主动帮你回顾。');
      setText(panel, '[data-auto-status]', '');
    } else if (running && running.key === key) {
      setOutput(panel, entry && entry.text ? entry.text : '我正在结合记录整理这一周期的观察…');
      setText(panel, '[data-auto-status]', '正在分析');
    } else if (running) {
      setOutput(panel, entry && entry.text ? entry.text : '正在完成另一周期的分析，稍后会继续。');
      setText(panel, '[data-auto-status]', '等待分析');
    } else if (entry && entry.text) {
      setOutput(panel, entry.text);
      setText(panel, '[data-auto-status]', entry.input === context.value.trim() ? (entry.incomplete ? '回答未完整生成，可重新分析' : '已根据记录生成') : '记录已更新，当前分析可能不再反映最新内容');
    } else if (entry && entry.error) {
      setOutput(panel, entry.error);
      setText(panel, '[data-auto-status]', paused ? '自动分析已暂停' : '可稍后重试');
    } else {
      setOutput(panel, paused ? '自动分析已暂停；也可以选择重新分析。' : '我会结合记录，为你整理值得关注的变化。');
      setText(panel, '[data-auto-status]', '');
    }
  }
  function schedule(delay) {
    clearTimeout(timer);
    timer = setTimeout(() => { timer = null; start(false); }, Math.max(0, delay));
  }
  function trimEntries() {
    while (entries.size > 30) entries.delete(entries.keys().next().value);
  }
  async function start(force) {
    clearTimeout(timer);
    timer = null;
    if (isDemo()) { render(); return; }
    const currentView = current();
    if (!currentView || (!force && paused)) { render(); return; }
    const { panel, context, key } = currentView;
    const input = context.value.trim();
    if (panel.dataset.autoEligible !== 'true' || !input || input.length > 24000 || !questions[panel.dataset.reviewType]) { render(); return; }
    const entry = entries.get(key);
    if (running) {
      if (!force && running.key !== key) schedule(3000);
      render();
      return;
    }
    if (!force && entry?.text && entry.input === input && !entry.error) { render(); return; }
    const wait = entry ? MIN_INTERVAL - (Date.now() - entry.at) : 0;
    if (!force && wait > 0) { render(); schedule(wait); return; }
    let ai = null;
    if (M.aiConfig) {
      try { ai = await M.aiConfig.ensure(); }
      catch {
        entries.set(key, { input, at:Date.now(), error:'暂时连不上，记录仍然保留。可以稍后重新分析。' });
        render(); return;
      }
      const live = current();
      if (live?.key !== key || live.context.value.trim() !== input || live.panel.dataset.autoEligible !== 'true') { if (live) schedule(1000); return; }
      if (running || isDemo() || (!force && paused)) return;
      if (!ai) {
        entries.set(key, { input, at: Date.now(), error: M.aiConfig.state.error || '在设置里连接回顾伙伴后，我就能和你一起看这段记录。', aiMissing: true });
        render();
        return;
      }
    }
    const controller = new AbortController();
    const sent = { key, controller, input, at: Date.now() };
    running = sent;
    entries.set(key, { ...(entry?.input === input ? entry : {}), input, at: sent.at, error: '', aiMissing: false });
    trimEntries();
    render();
    const timeout = setTimeout(() => controller.abort(), 90000);
    try {
      const payload = { model: ai?.model, input, question: `${questions[panel.dataset.reviewType]}像一个熟悉我近况的朋友，用两三句简短的话回答。说一件有记录依据的具体事。仅在合适时给一个小尝试，别把每段经历都变成待办。若我写下了感受，先回应我的原话。不揣测情绪、不说教、不打分，也不要硬夸。样本不够就指出局限，不把未记录当作零。`, history: [] };
      const response = M.cloud && M.cloud.useRemoteReview() ? await M.cloud.reviewRequest(payload, controller.signal) : await fetch('/api/review-ai', {
        method: 'POST', credentials: 'same-origin', cache: 'no-store', signal: controller.signal,
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
      });
      const result = await response.json();
      if (sent.cancelledByPause) return;
      if (!response.ok || !result.ok) throw new Error(result.error || '这次没有连接上，请稍后重试。');
      entries.set(key, { input, at: sent.at, text: result.text || '暂时没有收到可显示的分析。', incomplete: Boolean(result.incomplete) });
    } catch (error) {
      entries.set(key, { input, at: sent.at, error: sent.cancelledByPause ? '自动分析已暂停。' : controller.signal.aborted ? '分析等待超时，请稍后重试。' : (error.message || '暂时无法连接，请稍后重试。') });
    } finally {
      clearTimeout(timeout);
      if (running === sent) running = null;
      render();
      const now = current();
      if (sent.cancelledByPause && !paused) entries.delete(key);
      if (now && !paused) {
        const saved = entries.get(now.key);
        if (sent.cancelledByPause && now.key === key) schedule(300);
        else if (now.key !== key || (saved && saved.input !== now.context.value.trim())) schedule(now.key === key ? MIN_INTERVAL : 1000);
      }
    }
  }
  function onRendered(route) {
    if (timer !== null) { clearTimeout(timer); timer = null; }
    if (!route || route.name !== 'review') return;
    render();
    if (!paused) schedule(1000);
  }
  document.addEventListener('click', (event) => {
    const target = event.target;
    if (!target || typeof target.closest !== 'function') return;
    if (target.closest('[data-auto-toggle]')) {
      paused = !paused;
      try { localStorage.setItem(PAUSE_KEY, paused ? '1' : '0'); } catch { /* session-only preference */ }
      if (paused) { clearTimeout(timer); timer = null; if (running) { running.cancelledByPause = true; running.controller.abort(); } }
      else {
        const view = current();
        if (view && entries.get(view.key)?.error === '自动分析已暂停。') entries.delete(view.key);
        schedule(300);
      }
      render();
    } else if (target.closest('[data-auto-refresh]')) {
      start(true);
    } else if (target.closest('[data-auto-preview]')) {
      const details = document.querySelector('.review-ai');
      const preview = details && details.querySelector('.review-ai-context');
      if (details && preview) { details.open = true; preview.open = true; preview.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    }
  });
  document.addEventListener('input', (event) => {
    const target = event.target;
    if (target && typeof target.matches === 'function' && target.matches('[data-review-field], [data-review-day-note], [data-week-note], [data-ai-context]')) {
      const peek = document.querySelector('[data-partner-peek]');
      if (peek) peek.hidden = true;
      if (!paused) schedule(30000);
    }
  });
  window.addEventListener?.('online', () => { if (!paused && current()) schedule(500); });
  M.onReviewRendered = onRendered;
  if (M.state && M.state.route) onRendered(M.state.route);
})();
