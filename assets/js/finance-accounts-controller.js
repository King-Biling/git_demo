(function (root) {
  'use strict';
  const M = root.M = root.M || {};
  // Account panel state machine. It never caches a balance as current after an
  // operation, and it never turns a failed read into an empty account.
  M.createFinanceAccountsController = function ({ client, currency, today, timezone }) {
    if (!client || !['list', 'submit', 'retry', 'inspect', 'read'].every(k => typeof client[k] === 'function') || !/^[A-Z]{3}$/.test(currency) || typeof today !== 'function' || typeof timezone !== 'string') throw new Error('账户配置无效。');
    const state = { status: 'idle', document: null, pending: [], error: '' };
    let running = false;
    const listeners = new Set();
    function notify() {
      for (const listener of [...listeners]) { try { listener(state); } catch { /* a broken listener must not break the operation */ } }
    }
    function amount(cents, allowZero = false) {
      if (!Number.isSafeInteger(cents) || (allowZero ? cents < 0 : cents <= 0)) throw new Error('请填写有效金额。');
    }
    function pending() { state.pending = client.list(currency); return state.pending; }
    async function perform(fn) {
      if (running) throw new Error('上一项操作正在处理。');
      running = true; state.status = 'loading'; state.error = '';
      notify();
      try {
        const result = await fn();
        pending(); state.status = state.pending.length ? 'pending' : 'ready';
        return result;
      } catch (error) {
        try { pending(); } catch { state.pending = []; }
        state.status = state.pending.length ? 'pending' : 'error';
        state.error = error?.message || '账户操作暂时无法完成。';
        throw error;
      } finally { running = false; notify(); }
    }
    async function refresh() {
      return perform(async () => {
        pending();
        state.document = null;
        const doc = await client.read(currency);
        if (doc !== null && (!doc || !doc.book || !Array.isArray(doc.events) || !Array.isArray(doc.cycles))) throw new Error('账户数据无法识别。');
        state.document = doc;
        return doc;
      });
    }
    async function submit(action, payload) {
      return perform(async () => {
        if (pending().length) throw new Error('请先核实上一项操作。');
        state.document = null;
        const result = await client.submit(action, currency, payload);
        // Do not display a cached balance as current after an operation.
        state.document = null;
        return result;
      });
    }
    return {
      state, refresh, notify,
      subscribe(fn) { if (typeof fn !== 'function') throw new Error('订阅无效。'); listeners.add(fn); return () => listeners.delete(fn); },
      open(available, savings) {
        amount(available, true); amount(savings, true);
        if (!Number.isSafeInteger(available + savings)) throw new Error('账户总额超出安全范围。');
        return submit('open', { date: today(), timezone, available, savings });
      },
      transfer(account, cents, startCycle = false) {
        amount(cents);
        if (!['available', 'savings'].includes(account) || typeof startCycle !== 'boolean') throw new Error('转账信息无效。');
        return submit('apply', { kind: 'transfer', account, destination: account === 'available' ? 'savings' : 'available', cents, date: today(), category: null, note: null, startCycle, cycle: null });
      },
      record({ kind, account, cents, date, category, note = null, cycle = null }) {
        amount(cents);
        if (!['income', 'expense', 'adjustment_in', 'adjustment_out'].includes(kind) || !['available', 'savings'].includes(account) || typeof category !== 'string' || !category.trim()) throw new Error('收支信息无效。');
        return submit('apply', { kind, account, destination: null, cents, date, category: category.trim(), note, startCycle: false, cycle });
      },
      reverse(original, reason) {
        if (typeof original !== 'string' || typeof reason !== 'string' || !reason.trim()) throw new Error('请选择记录并填写更正原因。');
        return submit('reverse', { original, reason: reason.trim(), date: today() });
      },
      retry(item) { return perform(async () => { state.document = null; return client.retry(item); }); },
      inspect(item) { return perform(async () => { const result = await client.inspect(item); state.document = result.remote; return result; }); }
    };
  };
})(window);
