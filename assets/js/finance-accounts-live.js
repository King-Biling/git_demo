(function (root) {
  'use strict';
  const M = root.M = root.M || {};
  // Live glue for the finance account module.
  //
  // The server book is the only truth: nothing here caches a balance as current.
  // Every mutation goes through an operation id so a lost response can be
  // verified instead of guessed, and a failed read is never shown as an empty
  // account.
  let active = null;   // { owner, currency, controller, document }
  let view = null;     // latest mounted view for the current page render
  let unsubscribe = null;

  function timezone() {
    try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; }
  }
  function storage() {
    try { return root.localStorage || null; } catch { return null; }
  }
  function available() {
    return Boolean(M.createFinanceAccountTransport && M.createFinanceAccountClient &&
      M.createFinanceAccountsController && M.mountFinanceAccounts);
  }
  function transport() {
    return M.createFinanceAccountTransport(
      (path, options) => M.cloud.financeRpcRequest(path, options), 'review');
  }
  function client() {
    const store = storage();
    if (!store) throw new Error('浏览器不允许保存操作信息，暂时不能使用账户。');
    return M.createFinanceAccountClient({
      owner: () => (M.cloud && typeof M.cloud.accountId === 'function' ? M.cloud.accountId() : '') || '',
      transport: transport(),
      storage: store,
      randomId: () => root.crypto.randomUUID()
    });
  }
  function drop() {
    if (unsubscribe) { try { unsubscribe(); } catch { /* listener already gone */ } }
    unsubscribe = null; active = null; view = null;
  }
  M.resetFinanceAccountSession = drop;

  // The account book for the current session, used by the full backup export.
  M.financeAccountSnapshot = function () {
    if (!active || !active.document) return null;
    return { currency: active.currency, document: JSON.parse(JSON.stringify(active.document)) };
  };

  M.mountFinanceAccountsLive = function (host, options = {}) {
    if (!host) return null;
    const hostId = host;
    if (!M.state || M.state.demo) { host.innerHTML = '<p class="finance-stat">示例模式不会读写账户。</p>'; return null; }
    if (!available()) { host.innerHTML = '<p class="finance-stat">账户组件没有加载，请重新启动 MORROW。</p>'; return null; }
    const owner = (M.cloud && typeof M.cloud.accountId === 'function' ? M.cloud.accountId() : '') || '';
    if (!owner) {
      view = null;
      host.innerHTML = '<p>账户记录跟随账号同步，请先在设置中登录。</p><p><a class="text-btn" href="#/settings">去设置登录</a></p>';
      return null;
    }
    if (!root.crypto || typeof root.crypto.randomUUID !== 'function') {
      view = null;
      host.innerHTML = '<p>这个浏览器无法生成安全编号，暂时不能使用账户。请换用较新的浏览器。</p>';
      return null;
    }
    const currency = /^[A-Z]{3}$/.test(options.currency || '') ? options.currency : 'CNY';
    if (!active || active.owner !== owner || active.currency !== currency) {
      drop();
      let controller;
      try {
        controller = M.createFinanceAccountsController({
          client: client(), currency, today: () => M.todayISO(), timezone: timezone()
        });
      } catch (error) {
        host.innerHTML = '<p role="alert">' + M.escapeHTML(error && error.message ? error.message : '账户暂时无法使用。') + '</p>';
        return null;
      }
      active = { owner, currency, controller, document: null };
      unsubscribe = controller.subscribe((state) => {
        if (!active || active.controller !== controller) return;
        active.document = state.document || null;
        // The page re-renders from several places; repaint whichever view is live.
        if (view && view.controller === controller && view.host === hostId) view.mount.render();
      });
    }
    const mounted = M.mountFinanceAccounts(host, active.controller, {
      currency,
      today: () => M.todayISO(),
      escape: (value) => M.escapeHTML(value)
    });
    view = { mount: mounted, controller: active.controller, host: hostId };
    if (active.controller.state.status === 'idle') active.controller.refresh().catch(() => { /* the view shows the error state */ });
    return { controller: active.controller, render: () => mounted.render() };
  };

  // ---- backup ---------------------------------------------------------------
  // Account books are deliberately kept out of the plan/review document, so the
  // full JSON backup cannot carry them. This bundle is the account half, and it
  // is validated with the same replay the server uses before anything is sent.
  const currencies = ['CNY', 'USD', 'EUR', 'GBP'];

  M.financeAccountsExport = async function () {
    if (!M.cloud || typeof M.cloud.financeRpcRequest !== 'function') throw new Error('请先登录账号。');
    if (!M.financeAccounts || typeof M.financeAccounts.validateBackup !== 'function') throw new Error('账户校验组件没有加载。');
    const accounts = [];
    for (const currency of currencies) {
      const document = await M.cloud.financeRpcRequest('/rest/v1/rpc/morrow_finance_read', { body: JSON.stringify({ p_currency: currency }) });
      if (!document) continue;
      M.financeAccounts.validateBackup(document);
      accounts.push({ currency, document });
    }
    if (!accounts.length) throw new Error('还没有可导出的账户记录。');
    const raw = JSON.stringify({ format: 'morrow-accounts-backup', version: 1, exportedAt: new Date().toISOString(), accounts }, null, 2);
    if (raw.length > 10000000) throw new Error('账户备份超过可恢复的大小限制。');
    return raw;
  };

  M.financeAccountsPreviewImport = function (raw) {
    if (typeof raw !== 'string' || raw.length > 10000000) throw new Error('账户备份文件过大或格式无效。');
    if (!M.financeAccounts || typeof M.financeAccounts.validateBackup !== 'function') throw new Error('账户校验组件没有加载。');
    let envelope;
    try { envelope = JSON.parse(raw); } catch { throw new Error('无法读取账户备份文件。'); }
    if (!envelope || envelope.format !== 'morrow-accounts-backup' || envelope.version !== 1 || !Array.isArray(envelope.accounts) || !envelope.accounts.length) throw new Error('无法识别账户备份版本。');
    const seen = new Set(), result = [];
    for (const item of envelope.accounts) {
      if (!item || !/^[A-Z]{3}$/.test(item.currency || '') || seen.has(item.currency)) throw new Error('账户备份里的币种重复或无效。');
      seen.add(item.currency);
      const summary = M.financeAccounts.validateBackup(item.document);
      if (summary.currency !== item.currency) throw new Error('账户备份里的币种不一致。');
      result.push({ currency: item.currency, document: item.document, summary });
    }
    return result;
  };

  // The server refuses to import into a currency that already has a book, so a
  // restore can never overwrite a live account.
  M.financeAccountsRestore = async function (items) {
    if (!Array.isArray(items) || !items.length) throw new Error('没有可恢复的账户记录。');
    if (!M.cloud || typeof M.cloud.financeRpcRequest !== 'function') throw new Error('请先登录账号。');
    const done = [];
    for (const item of items) {
      await M.cloud.financeRpcRequest('/rest/v1/rpc/morrow_finance_restore', { body: JSON.stringify({ p_document: item.document }) });
      done.push(item.currency);
    }
    // The cached book is stale after an import.
    drop();
    return done;
  };
})(window);
