(function () {
  'use strict';

  const M = window.M = window.M || {};
  const providers = Array.isArray(M.AI_PROVIDERS) ? M.AI_PROVIDERS : [];
  const byId = new Map(providers.map((provider) => [provider.id, provider]));
  const defaultProvider = byId.get('deepseek') || providers[0];

  const initial = {
    loaded: false,
    loading: false,
    configured: false,
    provider: defaultProvider.id,
    providerName: defaultProvider.name,
    model: defaultProvider.defaultModel,
    keyHint: '',
    updatedAt: null,
    selected: defaultProvider.id,
    selectedModel: defaultProvider.defaultModel,
    error: '',
    message: '',
    busy: '',
    testState: '',
    testMessage: ''
  };

  const state = { ...initial };
  let loadPromise = null;
  let activeScope = null;
  let generation = 0;
  let loadedAt = 0;

  function provider(id) {
    return byId.get(id) || defaultProvider;
  }

  function isCloud() {
    return Boolean(M.cloud?.useRemoteReview());
  }

  function syncScope() {
    const next = isCloud() ? 'cloud:' + (M.cloud.accountId() || 'guest') : 'local';
    if (next !== activeScope) {
      activeScope = next;
      generation++;
      loadedAt = 0;
      loadPromise = null;
      Object.assign(state, initial);
    }
    return activeScope;
  }

  function stillCurrent(ticket) {
    syncScope();
    return generation === ticket;
  }

  function current() {
    syncScope();
    if (!state.configured) return null;
    const info = provider(state.provider);
    return {
      provider: info.id,
      providerName: info.name,
      model: state.model || info.defaultModel,
      keyHint: state.keyHint
    };
  }

  function applyStatus(payload) {
    const info = provider(payload && payload.provider);
    state.configured = Boolean(payload && payload.configured);
    state.provider = info.id;
    state.providerName = info.name;
    state.model = (payload && payload.model) || info.defaultModel;
    state.keyHint = (payload && payload.keyHint) || '';
    state.updatedAt = (payload && payload.updatedAt) || null;
    state.selected = state.provider;
    state.selectedModel = state.model;
    state.error = '';
    state.loading = false;
    state.loaded = true;
    loadedAt = Date.now();
  }

  function clearStatus() {
    const info = provider(state.provider || defaultProvider.id);
    state.configured = false;
    state.keyHint = '';
    state.updatedAt = null;
    state.model = info.defaultModel;
    state.selectedModel = info.defaultModel;
    state.error = '';
    state.message = '';
    state.testState = '';
    state.testMessage = '';
  }

  async function jsonResponse(response) {
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload || payload.ok === false) {
      const message = payload && payload.error ? payload.error : response.status === 401 ? '登录已失效，请重新登录。' : response.status === 404 ? 'AI 配置接口尚未部署。' : '暂时无法连接 AI 配置服务。';
      const error = new Error(message);
      error.status = response.status;
      throw error;
    }
    return payload;
  }

  async function localRequest(method, body, path = '/api/ai-config') {
    if (location.protocol === 'file:') throw new Error('请先双击 MORROW.bat 启动本地服务，再配置 AI。');
    const response = await fetch(path, {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined
    });
    return jsonResponse(response);
  }

  async function cloudRequest(payload) {
    if (!M.cloud || (typeof M.cloud.aiRequest !== 'function' && typeof M.cloud.reviewRequest !== 'function')) throw new Error('云端连接尚未准备好。');
    const send = M.cloud.aiRequest || M.cloud.reviewRequest;
    const response = await send(payload);
    return jsonResponse(response);
  }

  async function load(force = false) {
    syncScope();
    if (state.busy) return state;
    if (loadPromise) return loadPromise;
    if (state.loaded && !force && Date.now() - loadedAt < 60000) return state;
    const ticket = generation;
    state.loading = true;
    state.error = '';
    loadPromise = (async () => {
      try {
        const response = isCloud()
          ? await cloudRequest({ action: 'get-config' })
          : await localRequest('GET');
        if (stillCurrent(ticket)) applyStatus(response);
      } catch (error) {
        if (stillCurrent(ticket)) {
          state.loaded = false;
          state.error = error.message || '暂时无法读取 AI 配置。';
        }
      } finally {
        if (stillCurrent(ticket)) {
          state.loading = false;
          loadPromise = null;
        }
      }
      return state;
    })();
    return loadPromise;
  }

  async function ensure() {
    await load();
    return state.loaded ? current() : null;
  }

  function choose(id) {
    const info = provider(id);
    state.selected = info.id;
    state.selectedModel = state.configured && state.provider === info.id ? state.model : info.defaultModel;
    state.error = '';
    state.message = '';
    state.testState = '';
    state.testMessage = '';
    return info;
  }

  function readForm() {
    const keyField = document.querySelector('[data-ai-key]');
    const modelField = document.querySelector('[data-ai-model-input]');
    return {
      provider: state.selected,
      model: (modelField && modelField.value.trim()) || provider(state.selected).defaultModel,
      key: keyField ? keyField.value.trim() : ''
    };
  }

  function beginAction() {
    syncScope();
    if (state.busy) throw new Error('正在处理上一次操作。');
    generation++;
    loadPromise = null;
    state.loading = false;
    return generation;
  }

  async function save(values) {
    const ticket = beginAction();
    const form = values || readForm();
    const info = provider(form.provider);
    const model = String(form.model || info.defaultModel).trim() || info.defaultModel;
    const key = String(form.key || '').trim();
    if (key && (key.length < 8 || key.length > 500 || /\s/.test(key))) throw new Error('API Key 格式看起来不对，请检查后重试。');
    const existingForProvider = state.configured && state.provider === info.id;
    if (!key && !existingForProvider) throw new Error('请先填入 API Key。');
    state.busy = 'save';
    state.error = '';
    state.message = '';
    state.testState = '';
    state.testMessage = '';
    try {
      const payload = { provider: info.id, model, key };
      const response = isCloud()
        ? await cloudRequest({ action: 'save-config', ...payload })
        : await localRequest('POST', payload);
      if (!stillCurrent(ticket)) throw new Error('账号已切换。');
      applyStatus(response);
      state.message = isCloud() ? '已保存到你的云端账号，之后登录会自动使用。' : '已保存到这台电脑，之后打开会自动使用。';
      return current();
    } catch (error) {
      if (stillCurrent(ticket)) state.error = error.message || '保存失败，请稍后重试。';
      throw error;
    } finally {
      if (stillCurrent(ticket)) state.busy = '';
    }
  }

  async function clear() {
    const ticket = beginAction();
    state.busy = 'clear';
    state.error = '';
    state.message = '';
    try {
      const response = isCloud()
        ? await cloudRequest({ action: 'clear-config' })
        : await localRequest('DELETE');
      if (!stillCurrent(ticket)) throw new Error('账号已切换。');
      if (response && response.configured) {
        applyStatus(response);
        state.message = '已移除保存的配置；环境变量里的 Key 仍然生效。';
      } else {
        clearStatus();
        state.message = '已移除 AI 配置。';
      }
      return true;
    } catch (error) {
      if (stillCurrent(ticket)) state.error = error.message || '移除失败，请稍后重试。';
      throw error;
    } finally {
      if (stillCurrent(ticket)) state.busy = '';
    }
  }

  async function test(values) {
    const ticket = beginAction();
    const form = values || readForm();
    const info = provider(form.provider);
    const model = String(form.model || info.defaultModel).trim() || info.defaultModel;
    const key = String(form.key || '').trim();
    const existingForProvider = state.configured && state.provider === info.id;
    if (!key && !existingForProvider) throw new Error('请先填入 API Key，或先保存配置。');
    state.busy = 'test';
    state.testState = 'testing';
    state.testMessage = '正在连接…';
    state.error = '';
    try {
      const response = isCloud()
        ? await cloudRequest({ action: 'test', provider: info.id, model, key })
        : await localRequest('POST', { provider: info.id, model, key }, '/api/ai-test');
      if (!stillCurrent(ticket)) throw new Error('账号已切换。');
      state.testState = 'ok';
      state.testMessage = response.message || '连接成功，可以开始使用了。';
      return state.testMessage;
    } catch (error) {
      if (!stillCurrent(ticket)) throw error;
      state.testState = 'error';
      state.testMessage = error.message || '连接失败，请检查 Key、模型和网络。';
      throw error;
    } finally {
      if (stillCurrent(ticket)) state.busy = '';
    }
  }

  function summary() {
    if (!state.configured) return '尚未配置';
    return `${state.providerName} · ${state.model}`;
  }

  M.aiConfig = {
    providers: providers.filter((info) => !info.family),
    regions: (info) => providers.filter((item) => item.region && (item.family || item.id) === (info.family || info.id)),
    provider,
    state,
    isCloud,
    current,
    syncScope,
    ensure,
    load,
    choose,
    save,
    clear,
    test,
    readForm,
    summary
  };
})();
