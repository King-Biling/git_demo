(function () {
  'use strict';
  const M = window.M;
  const BASE = 'https://vbeohpzvkostbxthmosf.supabase.co';
  // Supabase publishable keys identify the project; RLS controls access to data.
  const PUBLIC_KEY = 'sb_publishable_ZLLnnKQe6JQmjqsEq6OkZg_Kxqkh2iU';
  const SESSION_KEY = 'morrow.cloud.session.v1';
  const CACHE_PREFIX = 'morrow.cloud.cache.v1.';
  const RECOVERY_PREFIX = 'morrow.cloud.recovery.v1.';
  const TAB_KEY = 'morrow.cloud.tab.v1';
  let session = null;
  let refreshPromise = null;
  let syncPromise = null;
  let localSnapshot = null;
  let localMode = 'local';
  let tab = '';
  try { tab = sessionStorage.getItem(TAB_KEY) || ''; } catch { /* fallback below */ }
  if (!tab) {
    tab = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    try { sessionStorage.setItem(TAB_KEY, tab); } catch { /* a fresh tab ID is safe */ }
  }
  const state = { phase: 'signed_out', status: 'local', email: '', error: '' };
  function notify() { if (typeof M.onCloudStatus === 'function') M.onCloudStatus(); }
  function setStatus(status, error = '') { state.status = status; state.error = error; notify(); }
  function readJSON(key) { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; } }
  function writeJSON(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } }
  function cacheKey() { return session && session.user && session.user.id ? CACHE_PREFIX + session.user.id + '.' + tab : ''; }
  function recoveryKey() { return session && session.user && session.user.id ? RECOVERY_PREFIX + session.user.id + '.' + tab : ''; }
  function clearRecoveryIfMatching(data) { const key = recoveryKey(); const saved = key && readJSON(key); if (saved && (equivalent(saved.data, data) || (saved.mergedData && equivalent(saved.mergedData, data)))) { try { localStorage.removeItem(key); } catch { /* retained backup is safe */ } } }
  function recoveries() {
    if (!session || !session.user) return [];
    const prefix = RECOVERY_PREFIX + session.user.id + '.';
    const found = [];
    try { for (let i = 0; i < localStorage.length; i += 1) { const key = localStorage.key(i); if (key && key.startsWith(prefix)) { const item = readJSON(key); if (item && validData(item.data)) found.push(item); } } } catch { /* unavailable storage */ }
    return found;
  }
  function validData(data) { return Boolean(data && typeof data === 'object' && data.days && typeof data.days === 'object' && !Array.isArray(data.days)); }
  function readCache() { const key = cacheKey(); return key ? readJSON(key) : null; }
  function writeCache(value) { const key = cacheKey(); if (!key || !writeJSON(key, value)) throw new Error('浏览器本地空间不足，请先导出当前记录。'); }
  function canonical(value) {
    if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
    if (value && typeof value === 'object') return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
    return JSON.stringify(value);
  }
  function equivalent(a, b) { return canonical(a) === canonical(b); }
  function storeSession(payload) {
    if (!payload || !payload.access_token || !payload.refresh_token || !payload.user || !payload.user.id) throw new Error('登录信息不完整，请重新登录。');
    session = { access_token: payload.access_token, refresh_token: payload.refresh_token, user: { id: payload.user.id, email: payload.user.email || '' }, expires_at: payload.expires_at || Math.floor(Date.now() / 1000) + (Number(payload.expires_in) || 3600) };
    if (!writeJSON(SESSION_KEY, session)) { session = null; throw new Error('浏览器无法保存登录状态，请检查存储权限。'); }
    state.email = session.user.email;
  }
  function forgetSession() { session = null; try { localStorage.removeItem(SESSION_KEY); } catch { /* ignore */ } }
  async function request(path, options = {}) {
    const headers = { apikey: PUBLIC_KEY, 'Content-Type': 'application/json', ...(options.headers || {}) };
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch(BASE + path, { ...options, headers, cache: 'no-store', signal: controller.signal });
      let body = null;
      try { body = await res.json(); } catch { /* empty response */ }
      if (!res.ok) {
        const error = new Error(res.status === 400 && path.startsWith('/auth/v1/') ? '邮箱或密码不正确，或账号注册信息不符合要求。' : res.status === 401 || res.status === 403 ? '登录已失效或没有访问权限，请检查账号。' : res.status === 429 ? '操作过于频繁，请稍后重试。' : res.status === 404 || (body && ['PGRST202', 'PGRST205', '42P01'].includes(body.code)) ? '云端同步尚未配置完成。' : '云端暂时无法响应，请检查网络后重试。');
        error.status = res.status; error.code = body && body.code; throw error;
      }
      return body;
    } catch (err) {
      if (err && err.status) throw err;
      const error = new Error('无法连接云端，本机记录仍会保留。'); error.offline = true; throw error;
    } finally { clearTimeout(timer); }
  }
  async function refresh(force = false) {
    if (!session) throw new Error('请先登录。');
    const saved = readJSON(SESSION_KEY);
    if (saved && saved.user && saved.user.id === session.user.id && saved.refresh_token && saved.access_token && saved.refresh_token !== session.refresh_token) {
      session = saved;
      if (force) return session.access_token;
    }
    if (!force && session.expires_at > Date.now() / 1000 + 60) return session.access_token;
    if (!refreshPromise) refreshPromise = (async () => {
      const oldRefresh = session.refresh_token;
      const accountId = session.user.id;
      try {
        const result = await request('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: JSON.stringify({ refresh_token: oldRefresh }) });
        const latest = readJSON(SESSION_KEY);
        if (!session || !latest || !latest.user || latest.user.id !== accountId) throw new Error('登录状态已改变，请重试。');
        if (latest.refresh_token && latest.refresh_token !== oldRefresh && latest.access_token) { session = latest; return session.access_token; }
        storeSession(result); return session.access_token;
      } catch (error) {
        const latest = readJSON(SESSION_KEY);
        if (latest && latest.user && latest.user.id === accountId && latest.refresh_token && latest.refresh_token !== oldRefresh && latest.access_token) {
          session = latest; return session.access_token;
        }
        throw error;
      }
    })().finally(() => { refreshPromise = null; });
    return refreshPromise;
  }
  async function authRequest(path, options = {}) {
    const token = await refresh();
    try {
      return await request(path, { ...options, headers: { ...(options.headers || {}), Authorization: `Bearer ${token}` } });
    } catch (error) {
      if (!error || error.status !== 401) throw error;
      const renewed = await refresh(true);
      return request(path, { ...options, headers: { ...(options.headers || {}), Authorization: `Bearer ${renewed}` } });
    }
  }
  function isHostedWeb() { return Boolean(window.location && window.location.pathname?.startsWith('/functions/v1/morrow-web')); }
  function hasLocalServer() {
    return M.storage?.mode === 'server' || (M.storage?.mode === 'cloud' && localMode === 'server');
  }
  function useRemoteReview() {
    if (session || M.storage?.mode === 'cloud') return true;
    if (hasLocalServer()) return false;
    if (window.document?.documentElement?.dataset.morrowHosting === 'cloud') return true;
    const host = window.location?.hostname;
    return Boolean(host && !['localhost', '127.0.0.1', '[::1]'].includes(host));
  }
  function accountId() { return session?.user.id || ''; }
  async function clearHostedSession() {
    if (!isHostedWeb()) return;
    try { await fetch(`${window.location.pathname}?clear_session=1`, { method: 'POST', credentials: 'same-origin', cache: 'no-store' }); } catch { /* local sign-out still completes */ }
  }
  async function configureMobileAI() {
    if (!session || state.phase !== 'active' || !hasLocalServer()) throw new Error('请在已配置回顾伙伴的电脑上登录账号后操作。');
    const token = await refresh();
    let response;
    try { response = await fetch('/api/configure-cloud-ai', { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ access_token: token }) }); }
    catch { throw new Error('无法连接本机服务，请重新启动 MORROW 后重试。'); }
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.ok) throw new Error(response.status === 404 ? '请重新启动 MORROW 后再试。' : result.error || '设置暂时未完成，请稍后重试。');
    return true;
  }
  async function aiRequest(payload, signal) {
    const owner = accountId();
    const requestSignal = signal || AbortSignal.timeout(payload.action === 'test' ? 95000 : 30000);
    async function send(token) {
      if (!owner || accountId() !== owner || requestSignal.aborted) throw new Error('请求已取消。');
      return fetch(`${BASE}/functions/v1/morrow-review-ai`, {
        method: 'POST', credentials: 'omit', cache: 'no-store', signal: requestSignal,
        headers: { apikey: PUBLIC_KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
    }
    const response = await send(await refresh());
    if (response.status !== 401 || accountId() !== owner || requestSignal.aborted) return response;
    return send(await refresh(true));
  }
  async function reviewRequest(payload, signal) {
    return aiRequest(payload, signal);
  }
  async function remoteRead() {
    const rows = await authRequest(`/rest/v1/morrow_sync_documents?select=data,revision,updated_at&user_id=eq.${encodeURIComponent(session.user.id)}&limit=1`);
    if (!Array.isArray(rows)) throw new Error('云端返回的数据格式不正确。');
    const row = rows[0] || null;
    if (row && (!validData(row.data) || !Number.isSafeInteger(Number(row.revision)) || Number(row.revision) < 1)) throw new Error('云端记录格式不正确，未覆盖本机数据。');
    return row ? { data: row.data, revision: Number(row.revision), updatedAt: row.updated_at || null } : null;
  }
  async function signIn(email, password, register = false) {
    if (!email.trim() || !password) throw new Error('请输入邮箱和密码。');
    const result = await request(register ? '/auth/v1/signup' : '/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email: email.trim(), password }) });
    if (register && (!result || !result.access_token)) return { confirmationRequired: true };
    storeSession(result);
    state.phase = 'signed_in'; state.status = 'connecting'; state.error = ''; notify();
    return { confirmationRequired: false };
  }
  async function open(snapshot) {
    if (!session) throw new Error('请先登录。');
    if (snapshot && M.storage && M.storage.mode !== 'cloud') {
      localSnapshot = JSON.parse(JSON.stringify(snapshot));
      localMode = M.storage.mode;
    }
    const cached = readCache();
    const recovery = readJSON(recoveryKey());
    let remote;
    try { remote = await remoteRead(); }
    catch (err) {
      if (err.offline && recovery && validData(recovery.data) && (!cached || !equivalent(recovery.data, cached.data))) {
        state.phase = 'active'; setStatus('conflict', '离线时发现尚未同步的恢复副本；请先导出当前记录。');
        return { data: recovery.data, offline: true, pending: true };
      }
      if (err.offline && cached && validData(cached.data)) {
        state.phase = 'active'; setStatus(cached.pending ? 'offline_pending' : 'offline');
        return { data: cached.data, offline: true };
      }
      state.phase = 'signed_in'; setStatus('error', err.message); throw err;
    }
    if (recovery && validData(recovery.data) && (!cached || !equivalent(recovery.data, cached.data))) {
      if (remote && equivalent(remote.data, recovery.data)) clearRecoveryIfMatching(recovery.data);
      else { state.phase = 'active'; setStatus('conflict', '发现本页面尚未同步的恢复副本；本机和云端均已保留，请先导出。'); return { data: recovery.data, pending: true }; }
    }
    if (cached && cached.pending && validData(cached.data)) {
      state.phase = 'active';
      if (cached.writer && cached.writer !== tab && !(remote && equivalent(remote.data, cached.data))) {
        setStatus('conflict', '另一个页面或上次会话留下了未同步记录；已保留本机副本，请先导出。');
        return { data: cached.data, pending: true };
      }
      if (remote && remote.revision !== cached.revision && !equivalent(remote.data, cached.data)) setStatus('conflict', '其他设备已有新的修改；当前设备的记录已保留，请先导出后处理。');
      else {
        if (remote && equivalent(remote.data, cached.data)) { cached.revision = remote.revision; cached.base = remote.data; cached.pending = false; }
        cached.writer = tab; writeCache(cached);
        setStatus(cached.pending ? 'pending' : 'synced');
      }
      return { data: cached.data, pending: Boolean(cached.pending) };
    }
    if (!remote) { state.phase = 'choose'; setStatus('empty'); return { needsInitialChoice: true }; }
    writeCache({ data: remote.data, base: remote.data, revision: remote.revision, pending: false, writer: tab });
    state.phase = 'active'; setStatus('synced');
    return { data: remote.data };
  }
  function prepareCache(data) {
    if (state.phase !== 'active' || !validData(data)) throw new Error('云端记录尚未准备好。');
    const snapshot = JSON.parse(JSON.stringify(data));
    const recovery = recoveryKey();
    if (!recovery || !writeJSON(recovery, { data: snapshot, createdAt: new Date().toISOString() })) throw new Error('无法保存本机恢复副本，请立即导出当前记录。');
    const cached = readCache();
    if (!cached || !Number.isSafeInteger(cached.revision)) throw new Error('本地同步状态缺失，请先导出当前记录。');
    if (cached.pending && cached.writer && cached.writer !== tab && !equivalent(cached.data, snapshot)) {
      setStatus('conflict', '同一浏览器的另一个页面也有未同步修改；本页面副本已保留，请先导出。');
      return null;
    }
    const next = { data: snapshot, base: cached.base, revision: cached.revision, pending: true, writer: tab };
    const conflicted = state.status === 'conflict';
    writeCache(next);
    if (conflicted) { notify(); return null; }
    setStatus('pending'); return next;
  }
  async function sync() {
    if (state.phase !== 'active' || state.status === 'conflict') return { pending: true, conflict: state.status === 'conflict' };
    if (syncPromise) return syncPromise;
    syncPromise = (async () => {
      for (let iteration = 0; iteration < 8; iteration += 1) {
        const cached = readCache();
        if (!cached || !cached.pending) { setStatus('synced'); return { pending: false }; }
        if (cached.writer && cached.writer !== tab) { setStatus('conflict', '另一个页面有未同步的修改，已停止自动覆盖。'); return { pending: true, conflict: true }; }
        let rows;
        try {
          rows = await authRequest('/rest/v1/rpc/morrow_save_document', { method: 'POST', body: JSON.stringify({ p_data: cached.data, p_expected_revision: cached.revision }) });
        } catch (err) {
          setStatus(err.offline ? 'offline_pending' : 'error', err.message); return { pending: true };
        }
        if (!Array.isArray(rows)) { setStatus('error', '云端返回的数据格式不正确，本机修改已保留。'); return { pending: true }; }
        let revision = rows[0] && Number(rows[0].revision);
        if (!Number.isSafeInteger(revision) || revision < 1) {
          let remote;
          try { remote = await remoteRead(); } catch (err) { setStatus('offline_pending', err.message); return { pending: true }; }
          if (!remote || !equivalent(remote.data, cached.data)) { setStatus('conflict', '其他设备已有新的修改；本机和云端版本均未覆盖。请先导出本机记录。'); return { pending: true, conflict: true }; }
          revision = remote.revision;
        }
        const newest = readCache();
        if (!newest || (newest.writer && newest.writer !== tab)) { setStatus('conflict', '另一个页面有未同步的修改，已停止自动覆盖。'); return { pending: true, conflict: true }; }
        newest.revision = revision;
        newest.base = cached.data;
        newest.pending = !equivalent(newest.data, cached.data);
        writeCache(newest);
        if (!newest.pending) { clearRecoveryIfMatching(newest.data); setStatus('synced'); return { pending: false, savedAt: rows[0] && rows[0].updated_at }; }
      }
      setStatus('pending'); return { pending: true };
    })().finally(() => { syncPromise = null; });
    return syncPromise;
  }
  async function pull() {
    if (state.phase !== 'active' || state.status === 'conflict' || syncPromise) return false;
    const before = readCache();
    if (!before || before.pending) return false;
    let remote;
    try { remote = await remoteRead(); }
    catch (err) { setStatus(err.offline ? 'offline' : 'error', err.message); return false; }
    const current = readCache();
    if (!current || current.pending || current.revision !== before.revision) return false;
    if (!remote) { setStatus('conflict', '云端记录已发生变化；本机副本未删除，请先导出备份。'); return false; }
    if (remote.revision === current.revision) { setStatus('synced'); return false; }
    if (typeof M.canApplyCloudRemote !== 'function' || !M.canApplyCloudRemote()) { setStatus('remote_changed', '其他设备有更新，当前编辑结束后会再次检查。'); return false; }
    writeCache({ data: remote.data, base: remote.data, revision: remote.revision, pending: false, writer: tab });
    try { M.enterCloud(remote.data); } catch (err) { writeCache(current); setStatus('error', '读取云端更新失败，本机副本已保留。'); return false; }
    setStatus('synced');
    return true;
  }
  let pollTimer = null;
  function startPolling() {
    if (pollTimer !== null) return;
    pollTimer = window.setInterval(() => {
      if (state.phase === 'active' && (!window.document || window.document.visibilityState === 'visible')) {
        if (state.status === 'offline_pending' || state.status === 'pending') sync().then(() => pull());
        else pull();
      }
    }, 30000);
  }
  function mergeDocuments(base, local, remote) {
    const conflicts = [];
    const plain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
    function merge(b, l, r, path) {
      if (equivalent(l, r)) return l;
      if (equivalent(b, l)) return r;
      if (equivalent(b, r)) return l;
      if (path === 'updatedAt' && typeof l === 'string' && typeof r === 'string') return l > r ? l : r;
      if (/^finance\.entries\.[^.]+$/.test(path) && plain(l) && plain(r) && Boolean(l.deletedAt) !== Boolean(r.deletedAt)) {
        conflicts.push(path);
        return l;
      }
      if (plain(l) && plain(r) && (plain(b) || b === undefined)) {
        const original = plain(b) ? b : {};
        const result = {};
        for (const key of new Set([...Object.keys(original), ...Object.keys(l), ...Object.keys(r)])) {
          const value = merge(original[key], l[key], r[key], path ? `${path}.${key}` : key);
          if (value !== undefined) result[key] = value;
        }
        return result;
      }
      conflicts.push(path || '记录');
      return l;
    }
    return { data: merge(base, local, remote, ''), conflicts };
  }
  async function prepareMerge(localData) {
    if (state.phase !== 'active' || state.status !== 'conflict' || !validData(localData)) throw new Error('当前没有可合并的同步冲突。');
    const cached = readCache();
    if (!cached || !validData(cached.base)) throw new Error('缺少共同的历史版本，无法安全自动合并。请先导出当前记录。');
    const remote = await remoteRead();
    if (!remote) throw new Error('云端记录不存在，请先导出当前记录。');
    const local = JSON.parse(JSON.stringify(localData));
    const result = mergeDocuments(cached.base, local, remote.data);
    if (result.conflicts.length) {
      return { conflicts: result.conflicts.slice(0, 8), total: result.conflicts.length };
    }
    const recovery = recoveryKey();
    if (!recovery || !writeJSON(recovery, { data: local, mergedData: result.data, createdAt: new Date().toISOString() })) throw new Error('无法保存合并前的本机副本，请先导出。');
    writeCache({ data: result.data, base: remote.data, revision: remote.revision, pending: true, writer: tab });
    setStatus('pending');
    return { data: result.data, conflicts: [] };
  }
  async function acceptRemote(localData) {
    if (state.phase !== 'active' || state.status !== 'conflict' || !validData(localData)) throw new Error('当前没有需要处理的同步冲突。');
    const remote = await remoteRead();
    if (!remote) throw new Error('云端记录不存在，请先导出当前记录。');
    const archivedKey = RECOVERY_PREFIX + session.user.id + '.saved.' + Date.now().toString(36) + '.' + Math.random().toString(36).slice(2);
    if (!writeJSON(archivedKey, { data: JSON.parse(JSON.stringify(localData)), createdAt: new Date().toISOString() })) throw new Error('无法保存本机副本，请先导出当前记录。');
    writeCache({ data: remote.data, base: remote.data, revision: remote.revision, pending: false, writer: tab });
    try { localStorage.removeItem(recoveryKey()); } catch { /* an extra backup is harmless */ }
    setStatus('synced');
    return remote.data;
  }
  async function save(data) {
    if (!prepareCache(data)) return { ok: true, pending: true, conflict: true };
    return { ok: true, ...(await sync()) };
  }
  async function initialize(data) {
    if (state.phase !== 'choose' || !validData(data)) throw new Error('请选择要上传的有效记录。');
    writeCache({ data: JSON.parse(JSON.stringify(data)), base: null, revision: 0, pending: true, writer: tab });
    state.phase = 'active'; setStatus('pending');
    const result = await sync();
    return { data, ...result };
  }
  async function restore(snapshot) {
    const saved = readJSON(SESSION_KEY);
    if (!saved || !saved.user || !saved.user.id || !saved.access_token || !saved.refresh_token) return null;
    session = saved; state.email = saved.user.email || ''; state.phase = 'signed_in';
    try { return await open(snapshot); } catch { return null; }
  }
  function logout(options = {}) {
    if (state.phase === 'active') {
      const cached = readCache();
      if ((cached && cached.pending) || readJSON(recoveryKey())) {
        if (!options.preserve || !validData(options.data)) throw new Error('仍有未同步的记录；可选择退出并保留本机副本。');
        const preserved = { data: JSON.parse(JSON.stringify(options.data)), createdAt: new Date().toISOString() };
        if (!writeJSON(recoveryKey(), preserved)) throw new Error('无法保存本机副本，请先导出当前记录。');
      }
    }
    const token = session && session.access_token;
    if (token) request('/auth/v1/logout?scope=local', { method: 'POST', headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
    forgetSession(); state.phase = 'signed_out'; state.email = ''; setStatus('local');
    const previous = localSnapshot; localSnapshot = null; return previous;
  }
  M.cloud = { state, signIn, open, initialize, restore, logout, save, sync, pull, startPolling, prepareCache, remoteRead, reviewRequest, aiRequest, useRemoteReview, configureMobileAI, clearHostedSession, isHostedWeb, hasLocalServer, accountId, cacheKey, equivalent, recoveries, mergeDocuments, prepareMerge, acceptRemote, previousMode: () => localMode };
  window.addEventListener('online', () => { if (state.phase === 'active' && state.status !== 'conflict') sync().then(() => pull()); });
  window.addEventListener('storage', (event) => {
    if (event.key !== SESSION_KEY || !session || !event.newValue) return;
    try { const latest = JSON.parse(event.newValue); if (latest.user && latest.user.id === session.user.id && latest.access_token && latest.refresh_token) session = latest; } catch { /* keep current session */ }
  });
})();
