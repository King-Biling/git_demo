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
  const questions = {
    day: '请结合这一天的主线、预计安排、可比的个人参考和记录，指出最值得关注的一件事与一个下一天可尝试的小行动。当天还没结束时，不要把未完成当成失败；不要将当前参考容量当成历史事实。',
    week: '请结合每日节奏、完成情况与领域分配，指出本周一个有数据依据的观察和一个下周可尝试的小调整。区分缺记录和零；仅凭一周不要推断星期规律。',
    month: '请结合自然周的有时长完成日中位数、样本数、领域分配及可比周期，分析值得关注的变化和下一月一个具体行动。不要把不完整周或少量样本解释为稳定趋势。',
    year: '请结合每月有时长完成日中位数、样本数与领域分配，概括有记录支持的长期变化和下一年一个可执行方向。记录不足时不要声称存在季节性或长期趋势。',
    range: '请结合所选时间段的完成情况、领域分配、相同天数的前段比较和记录，提出一个有依据的观察及一个具体行动。区分未记录与零，不把相关性当作因果。',
    history: '请结合历史阶段统计、领域分布和跨时间抽取的回顾，识别有证据支持的变化或反复出现的主题，引用具体时间和记录依据，并给出一个可尝试的小行动。注意摘要只是抽样，不代表全部原文；缺记录不代表零，不将相关性当因果，样本少时不要声称存在长期趋势。'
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
  function render() {
    const currentView = current();
    if (!currentView) return;
    const { panel, context, key } = currentView;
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
      ai = await M.aiConfig.ensure();
      if (current()?.key !== key) { schedule(0); return; }
      if (running || isDemo() || (!force && paused)) return;
      if (!ai) {
        entries.set(key, { input, at: Date.now(), error: M.aiConfig.state.error || '先在设置里填入你自己的 API Key，启用自动分析。', aiMissing: true });
        render();
        return;
      }
    }
    const controller = new AbortController();
    const sent = { key, controller, input, at: Date.now() };
    running = sent;
    entries.set(key, { ...(entry || {}), input, at: sent.at, error: '', aiMissing: false });
    trimEntries();
    render();
    const timeout = setTimeout(() => controller.abort(), 90000);
    try {
      const payload = { model: ai?.model, input, question: `${questions[panel.dataset.reviewType]}请控制在三条简短内容内，分别写清观察的依据、可以尝试的行动和必要的数据局限；不要把未记录当作零。`, history: [] };
      const response = M.cloud && M.cloud.useRemoteReview() ? await M.cloud.reviewRequest(payload, controller.signal) : await fetch('/api/review-ai', {
        method: 'POST', credentials: 'same-origin', cache: 'no-store', signal: controller.signal,
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
      });
      const result = await response.json();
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
      if (!paused) schedule(30000);
    }
  });
  window.addEventListener?.('online', () => { if (!paused && current()) schedule(500); });
  M.onReviewRendered = onRendered;
  if (M.state && M.state.route) onRendered(M.state.route);
})();
