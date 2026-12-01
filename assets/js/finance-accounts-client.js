(function (root) {
  'use strict';
  const M = root.M = root.M || {};
  // Records one idempotent server operation and one pending-verification slot per
  // account and currency, so a lost response is inspected instead of retried blind.
  M.createFinanceAccountClient = function ({ owner, transport, storage, randomId }) {
    if (typeof owner !== 'function' || !transport || !['open','apply','reverse','read'].every(key => typeof transport[key] === 'function') || !storage || typeof randomId !== 'function') throw new Error('账户连接不可用。');
    const prefix = 'morrow.finance.pending.v1.';
    const scope = currency => {
      const user = owner();
      if (typeof user !== 'string' || !user || !/^[A-Z]{3}$/.test(currency || '')) throw new Error('请先登录并选择币种。');
      return { user, currency, base: prefix + encodeURIComponent(user) + '.' + currency + '.' };
    };
    function load(key) {
      try { const raw = storage.getItem(key); return raw ? JSON.parse(raw) : null; } catch { throw new Error('无法读取待核实的操作。'); }
    }
    function list(currency) {
      const s = scope(currency), result = [];
      for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (!key?.startsWith(s.base)) continue;
        const item = load(key);
        if (!item || item.user !== s.user || item.currency !== s.currency || typeof item.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(item.id) || key !== s.base + item.id || !['open', 'apply', 'reverse'].includes(item.action) || !item.payload || typeof item.payload !== 'object' || item.payload.id !== item.id || item.payload.currency !== item.currency || typeof item.createdAt !== 'string') throw new Error('待核实的操作格式无法识别。');
        result.push(item);
      }
      return result.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    }
    function clear(key, item) {
      const value = load(key);
      if (value && JSON.stringify(value) === JSON.stringify(item)) storage.removeItem(key);
    }
    function validRemote(remote, currency) {
      if (remote === null) return true;
      const b = remote?.book;
      return Boolean(b && b.currency === currency && Number.isSafeInteger(b.revision) && b.revision >= 0 && Number.isSafeInteger(b.available_cents) && Number.isSafeInteger(b.savings_cents) && Number.isSafeInteger(b.available_cents + b.savings_cents) && Array.isArray(remote.events) && Array.isArray(remote.cycles));
    }
    async function send(item) {
      const s = scope(item.currency);
      if (s.user !== item.user) throw new Error('登录账号已改变，原操作仍保留待核实。');
      const key = s.base + item.id;
      const current = load(key);
      if (!current || JSON.stringify(current) !== JSON.stringify(item)) throw new Error('待核实的操作已改变，请重新查看。');
      let response;
      try { response = await transport[item.action](item.payload); }
      catch (error) {
        if (error?.definitive === true && owner() === item.user) clear(key, item);
        throw error;
      }
      if (owner() !== item.user) throw new Error('登录账号已改变，原操作仍保留待核实。');
      if (!response || !Number.isSafeInteger(response.revision) || response.revision < 0 || !Number.isSafeInteger(response.available) || !Number.isSafeInteger(response.savings) || !Number.isSafeInteger(response.available + response.savings)) throw new Error('未能确认保存结果，请先核实。');
      clear(key, item);
      return response;
    }
    async function submit(action, currency, input) {
      const s = scope(currency);
      if (!['open', 'apply', 'reverse'].includes(action) || !input || typeof input !== 'object' || Array.isArray(input)) throw new Error('操作无效。');
      if (list(currency).length) throw new Error('有一笔操作尚未核实，请先处理。');
      const id = randomId();
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id || '')) throw new Error('无法生成操作编号。');
      const item = { user: s.user, currency, id, action, payload: { ...input, currency, id }, createdAt: new Date().toISOString() };
      const key = s.base + id;
      if (storage.getItem(key) !== null) throw new Error('操作编号已存在。');
      try { storage.setItem(key, JSON.stringify(item)); if (!load(key)) throw new Error('storage'); }
      catch { throw new Error('无法保存恢复信息，操作尚未发送。'); }
      return send(item);
    }
    async function inspect(item) {
      const s = scope(item.currency);
      if (s.user !== item.user) throw new Error('登录账号已改变。');
      const current = load(s.base + item.id);
      if (!current || JSON.stringify(current) !== JSON.stringify(item)) throw new Error('待核实的操作已改变。');
      const remote = await transport.read(item.currency);
      if (owner() !== item.user) throw new Error('登录账号已改变。');
      if (!validRemote(remote, item.currency)) throw new Error('账户信息不完整，无法核实。');
      const event = remote?.events?.find(row => row.id === item.id);
      const found = item.action === 'open' ? remote?.book?.open_id === item.id : Boolean(event);
      if (found) {
        const p = item.payload, b = remote.book, equal = (left, right) => (left ?? null) === (right ?? null);
        const matches = item.action === 'open'
          ? b.currency === item.currency && b.opening_date === p.date && b.timezone === p.timezone && b.opening_available === p.available && b.opening_savings === p.savings
          : item.action === 'apply'
            ? event.currency === item.currency && event.kind === p.kind && event.account === p.account && equal(event.destination, p.destination) && event.cents === p.cents && event.occurred_on === p.date && equal(event.category, p.category) && equal(event.note, p.note) && event.starts_cycle === p.startCycle && equal(event.requested_cycle, p.cycle)
            : event.currency === item.currency && event.kind === 'reversal' && event.reverses === p.original && event.occurred_on === p.date && event.note === p.reason;
        if (!matches) throw new Error('操作编号与云端记录不一致，请勿重复提交。');
      }
      if (found) clear(s.base + item.id, item);
      return { found, remote };
    }
    async function read(currency) {
      const s = scope(currency);
      const result = await transport.read(currency);
      if (owner() !== s.user) throw new Error('登录账号已改变，请重新查看。');
      if (!validRemote(result, currency)) throw new Error('账户信息不完整，无法读取。');
      return result;
    }
    return { list, submit, retry: send, inspect, read };
  };
})(window);
