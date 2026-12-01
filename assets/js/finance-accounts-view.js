(function (root) {
  'use strict';
  const M = root.M = root.M || {};
  // Renders the account panel. Mounted by finance-accounts-live.js from the
  // ledger page; it owns no state and never decides what the balance is.
  M.mountFinanceAccounts = function (container, controller, { currency, today, escape }) {
    if (!container || !controller || typeof escape !== 'function') throw new Error('账户界面配置无效。');
    const h = value => escape(String(value ?? ''));
    const money = cents => new Intl.NumberFormat('zh-CN', { style: 'currency', currency }).format(cents / 100);
    const cents = value => {
      const match = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(String(value).trim());
      if (!match) throw new Error('请输入最多两位小数的金额。');
      return Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0'));
    };
    let message = '';
    let canRetry = false;
    const accountOptions = '<option value="available">日常可用</option><option value="savings">储蓄</option>';
    function render() {
      const state = controller.state;
      if (state.status === 'idle') { container.innerHTML = '<p role="status">请先读取账户信息。</p>'; return; }
      if (state.status === 'loading') { container.innerHTML = '<p role="status">正在核实账户信息…</p>'; return; }
      if (state.status === 'pending') {
        container.innerHTML = `<section><h2>需要核实上一项操作</h2><p>网络中断可能发生在保存前或保存后，请先核实，避免重复记账。</p><button type="button" data-account-inspect>核实账户</button>${canRetry ? '<button type="button" data-account-retry>重试原操作</button><p>沿用原操作编号，避免重复记录。</p>' : ''}<p role="status">${h(message || state.error)}</p></section>`;
        return;
      }
      if (state.status === 'error') {
        container.innerHTML = `<section><h2>暂时无法读取账户</h2><p role="alert">${h(message || state.error)}</p><button type="button" data-account-refresh>重新连接</button></section>`;
        return;
      }
      const doc = state.document;
      if (!doc) {
        container.innerHTML = `<section><h2>启用账户</h2><p>填写你确认的当前余额，从今天起追踪。过去的流水不会自动分配到账户。</p><form data-account-open><label>日常可用余额 <input name="available" inputmode="decimal" required value="0"></label><label>储蓄余额 <input name="savings" inputmode="decimal" required value="0"></label><button type="submit">确认启用</button></form><p role="status">${h(message)}</p></section>`;
        return;
      }
      const book = doc.book;
      const cycles = doc.cycles.map(c => `<option value="${h(c.id)}">从 ${h(c.start_date)} 开始的一轮</option>`).join('');
      const rows = [...doc.events].reverse().map(e => `<li><span>${h(e.occurred_on)} · ${h(e.kind === 'transfer' ? '账户转移' : e.kind === 'reversal' ? '更正' : e.category || e.kind)} · ${h(money(e.cents))}</span>${e.kind !== 'reversal' && !doc.events.some(other => other.reverses === e.id) ? `<button type="button" data-account-reverse="${h(e.id)}">更正</button>` : ''}</li>`).join('');
      container.innerHTML = `<section><h2>我的账户</h2><p>日常可用 <strong>${h(money(book.available_cents))}</strong> · 储蓄 <strong>${h(money(book.savings_cents))}</strong></p><p>账户转移只记录资金位置，不会替你实际转账。</p><form data-account-transfer><label>从 <select name="account">${accountOptions}</select></label><label>金额 <input name="amount" inputmode="decimal" required></label><label><input name="cycle" type="checkbox">转账后开始新一轮</label><button type="submit">记录转账</button></form><details><summary>记录账户收入或支出</summary><form data-account-record><label>类型 <select name="kind"><option value="expense">支出</option><option value="income">收入</option><option value="adjustment_in">余额调增</option><option value="adjustment_out">余额调减</option></select></label><label>账户 <select name="account">${accountOptions}</select></label><label>金额 <input name="amount" inputmode="decimal" required></label><label>日期 <input name="date" type="date" required value="${h(today())}"></label><label>分类或调整原因 <input name="category" maxlength="32" required></label><label>备注 <input name="note" maxlength="120"></label><label>所属轮次 <select name="cycle"><option value="">自动判断</option><option value="initial">第一轮之前</option>${cycles}</select></label><button type="submit">保存记录</button></form></details><p role="status">${h(message)}</p><details><summary>账户流水</summary><ul>${rows || '<li>尚无账户流水。</li>'}</ul></details></section>`;
    }
    async function run(fn, reload = true) {
      message = '';
      try { const work = fn(); render(); await work; if (reload && controller.state.status !== 'pending') await controller.refresh(); }
      catch (error) { message = error?.message || '操作未完成。'; }
      render();
    }
    container.addEventListener('submit', event => {
      const form = event.target;
      if (!form.matches('[data-account-open], [data-account-transfer], [data-account-record]')) return;
      event.preventDefault();
      const data = new FormData(form);
      try {
        if (form.matches('[data-account-open]')) return void run(() => controller.open(cents(data.get('available')), cents(data.get('savings'))));
        if (form.matches('[data-account-transfer]')) {
          const value = cents(data.get('amount')), account = data.get('account'), book = controller.state.document?.book;
          if (!book || value <= 0) throw new Error('请输入有效的转账金额。');
          const before = account === 'available' ? book.available_cents : book.savings_cents;
          if (value > before) throw new Error('可转余额不足，请刷新账户后重试。');
          const afterAvailable = book.available_cents + (account === 'available' ? -value : value);
          const afterSavings = book.savings_cents + (account === 'available' ? value : -value);
          if (!root.confirm(`转账前：日常 ${money(book.available_cents)}，储蓄 ${money(book.savings_cents)}。\n转账后：日常 ${money(afterAvailable)}，储蓄 ${money(afterSavings)}。\n这只是账本记录，不会实际转账。确认保存？`)) return;
          return void run(() => controller.transfer(account, value, data.has('cycle')));
        }
        return void run(() => controller.record({ kind: data.get('kind'), account: data.get('account'), cents: cents(data.get('amount')), date: data.get('date'), category: data.get('category'), note: data.get('note') || null, cycle: data.get('cycle') || null }));
      } catch (error) { message = error.message; render(); }
    });
    container.addEventListener('click', event => {
      if (event.target.closest('[data-account-refresh]')) return void run(() => controller.refresh(), false);
      if (event.target.closest('[data-account-inspect]')) return void run(async () => { const result = await controller.inspect(controller.state.pending[0]); canRetry = !result.found; }, false);
      if (event.target.closest('[data-account-retry]') && canRetry) return void run(async () => { await controller.retry(controller.state.pending[0]); canRetry = false; });
      const target = event.target.closest('[data-account-reverse]');
      if (target) {
        const reason = root.prompt('请填写更正原因：');
        if (reason?.trim()) void run(() => controller.reverse(target.dataset.accountReverse, reason));
      }
    });
    render();
    return { render, refresh: () => run(() => controller.refresh(), false) };
  };
})(window);
