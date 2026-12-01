(function () {
  'use strict';
  const conversations = new WeakMap();
  const editedContexts = new WeakSet();
  let refreshTimer = null;

  function refreshContext(panel, force = false) {
    const field = panel && panel.querySelector('[data-ai-context]');
    if (!field || !window.M || !window.M.state || window.M.state.route.name !== 'review') return;
    const template = document.createElement('template');
    template.innerHTML = window.M.views.review(window.M.state.route);
    const latest = template.content.querySelector('[data-ai-context]');
    const latestAuto = template.content.querySelector('[data-auto-review]');
    const auto = document.querySelector('[data-auto-review]');
    if (auto && latestAuto && latestAuto.dataset) auto.dataset.autoEligible = latestAuto.dataset.autoEligible;
    if (editedContexts.has(field) && !force) {
      panel.querySelector('[data-ai-result]').textContent = '参考记录已手动编辑；新填写的回顾不会自动加入，可在参考记录中选择“恢复最新记录”。';
      return;
    }
    if (!latest) return;
    field.value = latest.value;
    editedContexts.delete(field);
    if (force) panel.querySelector('[data-ai-result]').textContent = '已更新为当前回顾记录。';
  }

  document.addEventListener('input', (event) => {
    const target = event.target;
    if (!target || typeof target.matches !== 'function') return;
    if (target.matches('[data-ai-context]')) { editedContexts.add(target); return; }
    if (!target.matches('[data-review-field], [data-review-day-note], [data-week-note]')) return;
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => { refreshTimer = null; refreshContext(document.querySelector('.review-ai')); }, 350);
  });

  function addMessage(thread, role, text) {
    const item = document.createElement('div');
    item.className = `review-message is-${role}`;
    const label = document.createElement('span');
    label.textContent = role === 'user' ? '你' : '回顾伙伴';
    const content = document.createElement('div');
    content.className = 'review-message-body ai-prose';
    if (role === 'assistant' && window.M && window.M.renderMarkdown) content.innerHTML = window.M.renderMarkdown(text);
    else content.textContent = text;
    item.append(label, content);
    thread.append(item);
    thread.scrollTop = thread.scrollHeight;
  }

  document.addEventListener('click', async (event) => {
    const refresh = event.target.closest && event.target.closest('[data-ai-refresh]');
    if (refresh) { refreshContext(refresh.closest('.review-ai'), true); return; }
    const button = event.target.closest && event.target.closest('[data-ai-generate]');
    if (!button || button.disabled) return;
    const panel = button.closest('.review-ai');
    if (window.M.state.demo) {
      const demoStatus = panel.querySelector('[data-ai-result]');
      if (demoStatus) demoStatus.textContent = '示例模式不会发送 AI 请求。退出示例后即可使用。';
      return;
    }
    if (refreshTimer !== null) { clearTimeout(refreshTimer); refreshTimer = null; refreshContext(panel); }
    let model = (panel.querySelector('[data-ai-model]') || {}).value || '';
    if (window.M && window.M.aiConfig) {
      const scope = window.M.aiConfig.syncScope();
      const config = await window.M.aiConfig.ensure();
      if (scope !== window.M.aiConfig.syncScope() || panel.isConnected === false) return;
      if (!config) {
        panel.querySelector('[data-ai-result]').textContent = window.M.aiConfig.state.error || '请先在设置里填入你自己的 API Key，启用回顾伙伴。';
        return;
      }
      model = config.model;
    }
    model = String(model || '').trim();
    const context = panel.querySelector('[data-ai-context]').value.trim();
    const field = panel.querySelector('[data-ai-question]');
    const question = field.value.trim() || '请结合我的记录，帮我看看这段时间有哪些值得关注的地方，以及可以尝试的一小步。';
    const thread = panel.querySelector('[data-ai-thread]');
    const status = panel.querySelector('[data-ai-result]');
    if (!context || !model || context.length > 24000 || question.length > 2000) {
      status.textContent = '记录或问题太长了，请稍作精简后再试。';
      return;
    }
    const history = (conversations.get(panel) || []).slice(-8);
    button.disabled = true;
    field.disabled = true;
    status.textContent = '我正在想，稍等一下…';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 90000);
    try {
      const payload = { model, input: context, question, history };
      const response = window.M.cloud && window.M.cloud.useRemoteReview() ? await window.M.cloud.reviewRequest(payload, controller.signal) : await fetch('/api/review-ai', {
        method: 'POST', credentials: 'same-origin', cache: 'no-store', signal: controller.signal,
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
      });
      const data = await response.json();
      if (!response.ok || !data.ok) {
        status.textContent = data.error || '这次没有连接上，请稍后再试。';
        return;
      }
      const answer = data.text || '我暂时没想好怎么回答，可以换个方式问我吗？';
      addMessage(thread, 'user', question);
      addMessage(thread, 'assistant', answer + (data.incomplete ? '\n\n（回答未完整生成，可以再问我一次。）' : ''));
      conversations.set(panel, [...history, { role: 'user', content: question }, { role: 'assistant', content: answer.slice(0, 2500) }]);
      field.value = '';
      status.textContent = '';
    } catch (error) {
      status.textContent = error && error.name === 'AbortError' ? '这次等得有点久，请检查网络后再试。' : '暂时无法连接，请检查网络后重试。';
    } finally {
      clearTimeout(timer);
      button.disabled = false;
      field.disabled = false;
    }
  });
})();
