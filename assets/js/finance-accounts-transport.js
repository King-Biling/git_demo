(function (root) {
  'use strict';
  const M = root.M = root.M || {};
  // Maps account actions to the morrow_finance_* RPCs. finance-accounts-live.js
  // supplies the request function, which must authenticate and reject non-success
  // responses; the adapter itself never retries or reinterprets a result.
  M.createFinanceAccountTransport = function (request, mode = 'sandbox') {
    if (typeof request !== 'function') throw new Error('账户连接未配置。');
    if (!['sandbox', 'review'].includes(mode)) throw new Error('账户连接模式无效。');
    const prefix = mode === 'review' ? 'morrow_finance_' : 'test_finance_';
    const rpc = (name, args) => request('/rest/v1/rpc/' + prefix + name, {
      method: 'POST', body: JSON.stringify(args)
    });
    return {
      open: p => rpc('open', { p_currency: p.currency, p_id: p.id, p_date: p.date, p_timezone: p.timezone, p_available: p.available, p_savings: p.savings }),
      apply: p => rpc('apply', { p_currency: p.currency, p_id: p.id, p_kind: p.kind, p_account: p.account, p_destination: p.destination ?? null, p_cents: p.cents, p_date: p.date, p_category: p.category ?? null, p_note: p.note ?? null, p_start_cycle: p.startCycle, p_cycle: p.cycle ?? null }),
      reverse: p => rpc('reverse', { p_currency: p.currency, p_id: p.id, p_original: p.original, p_date: p.date, p_reason: p.reason }),
      read: currency => rpc('read', { p_currency: currency })
    };
  };
})(window);
