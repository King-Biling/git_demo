(function () {
  'use strict';
  const conversations = new WeakMap();
  const pending = new WeakMap();
  const preparing = new WeakSet();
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
    const save = event.target.closest?.('[data-partner-save]');
    if (save) {
      const box = save.closest('.partner-intention');
      const input = box.querySelector('[data-partner-intent]');
      const field = document.querySelector('[data-review-field="next"]');
      const status = box.querySelector('[data-partner-saved]');
      const text = input.value.trim();
      if (!text || !field) { status.textContent = text ? '这里没有可写入的下一步。' : '先写下你想试试的事。'; return; }
      const next = field.value ? field.value + '\n' + text : text;
      if (field.maxLength > 0 && next.length > field.maxLength) { status.textContent = '文字太长，请精简后再试。'; return; }
      if (field.value.trim().split('\n').includes(text)) { status.textContent = '这句话已在本期回顾里。'; return; }
      field.value = next;
      field.dispatchEvent(new Event('input', { bubbles:true }));
      input.value = '';
      status.textContent = '已追加到写回顾里的「下一步」。';
      return;
    }
    const prompt = event.target.closest?.('[data-partner-prompt]');
    if (prompt) {
      const field = prompt.closest('.review-ai, .finance-ai')?.querySelector('[data-ai-question], [data-finance-chat] [name="question"]');
      if (!field || field.disabled) return;
      if (!field.value.trim() || field.dataset.suggested === field.value) {
        field.value = prompt.dataset.partnerPrompt;
        field.dataset.suggested = field.value;
      }
      field.focus();
      field.scrollIntoView({block:'center'});
      return;
    }
    const clear = event.target.closest?.('[data-ai-clear]');
    if (clear) {
      const panel = clear.closest('.review-ai');
      if (pending.has(panel) || preparing.has(panel)) return;
      conversations.set(panel, {key:null, turns:[]});
      panel.querySelector('[data-ai-thread]').replaceChildren();
      panel.querySelector('[data-ai-result]').textContent = '本次对话已清空，原来的回顾仍然保留。';
      clear.hidden = true;
      return;
    }
    const stop = event.target.closest?.('[data-ai-stop]');
    if (stop) {
      const request = pending.get(stop.closest('.review-ai'));
      if (request) { request.cancelled = true; request.controller.abort(); }
      return;
    }
    const refresh = event.target.closest && event.target.closest('[data-ai-refresh]');
    if (refresh) { refreshContext(refresh.closest('.review-ai'), true); return; }
    const button = event.target.closest && event.target.closest('[data-ai-generate]');
    if (!button || button.disabled) return;
    const panel = button.closest('.review-ai');
    if (preparing.has(panel) || pending.has(panel)) return;
    const scope = window.M.aiConfig?.syncScope?.() || 'local';
    if (window.M.state.demo) {
      const demoStatus = panel.querySelector('[data-ai-result]');
      if (demoStatus) demoStatus.textContent = '示例模式不会发送 AI 请求。退出示例后即可使用。';
      return;
    }
    if (refreshTimer !== null) { clearTimeout(refreshTimer); refreshTimer = null; refreshContext(panel); }
    let model = (panel.querySelector('[data-ai-model]') || {}).value || '';
    if (window.M && window.M.aiConfig) {
      preparing.add(panel);
      let config;
      try { config = await window.M.aiConfig.ensure(); }
      catch { panel.querySelector('[data-ai-result]').textContent = '连接暂时不可用，问题还在，可以稍后再试。'; return; }
      finally { preparing.delete(panel); }
      if (scope !== window.M.aiConfig.syncScope() || panel.isConnected === false) return;
      if (!config) {
        panel.querySelector('[data-ai-result]').textContent = window.M.aiConfig.state.error || '请先到设置里连接回顾伙伴，问题会保留在这里。';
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
    const key = JSON.stringify([scope, window.M.aiConfig?.current?.()?.provider, model]);
    const previous = conversations.get(panel);
    const history = previous?.key === key ? previous.turns.slice(-8) : [];
    const observation = window.M.latestObservation?.(context);
    if (!history.length && !previous && observation) {
      history.push({role:'user',content:'请简要回顾这段记录。'}, {role:'assistant',content:observation.slice(0,2400)});
    }
    button.disabled = true;
    field.disabled = true;
    status.textContent = '我正在想，稍等一下…';
    const controller = new AbortController();
    const request = {controller, cancelled:false};
    pending.set(panel, request);
    const stopButton = panel.querySelector('[data-ai-stop]');
    if (stopButton) stopButton.hidden = false;
    const timer = setTimeout(() => controller.abort(), 90000);
    try {
      const payload = { model, input: context, question, history };
      const response = window.M.cloud && window.M.cloud.useRemoteReview() ? await window.M.cloud.reviewRequest(payload, controller.signal) : await fetch('/api/review-ai', {
        method: 'POST', credentials: 'same-origin', cache: 'no-store', signal: controller.signal,
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
      });
      const data = await response.json();
      if (panel.isConnected === false || scope !== (window.M.aiConfig?.syncScope?.() || 'local')) return;
      if (controller.signal.aborted) { status.textContent = request.cancelled ? '已停止。问题还在，可以改一改再发。' : '等待超时，请重试。'; return; }
      if (panel.querySelector('[data-ai-context]').value.trim() !== context) { status.textContent = '参考记录已改变。问题还在，可以按新记录再问一次。'; return; }
      if (!response.ok || !data.ok) {
        status.textContent = data.error || '这次没有连接上，请稍后再试。';
        return;
      }
      const answer = data.text || '我暂时没想好怎么回答，可以换个方式问我吗？';
      addMessage(thread, 'user', question);
      addMessage(thread, 'assistant', answer + (data.incomplete ? '\n\n（回答未完整生成，可以再问我一次。）' : ''));
      conversations.set(panel, {key, turns:[...history, { role: 'user', content: question }, { role: 'assistant', content: answer.slice(0, 2500) }].slice(-8)});
      if (!panel.querySelector('[data-ai-clear]') && document.createElement && thread.after) {
        const clear = document.createElement('button');
        clear.type = 'button';
        clear.className = 'text-btn';
        clear.dataset.aiClear = '';
        clear.textContent = '清空本次对话';
        thread.after(clear);
      }
      const clear = panel.querySelector('[data-ai-clear]');
      if (clear) clear.hidden = false;
      field.value = '';
      status.textContent = '';
    } catch (error) {
      status.textContent = request.cancelled ? '已停止。问题还在，可以改一改再发。' : error && error.name === 'AbortError' ? '这次等得有点久，请检查网络后再试。' : '暂时无法连接，请检查网络后重试。';
    } finally {
      clearTimeout(timer);
      pending.delete(panel);
      if (stopButton) stopButton.hidden = true;
      button.disabled = false;
      field.disabled = false;
    }
  });
})();
