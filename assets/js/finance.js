(function () {
  'use strict';
  const M = window.M;
  const h = M.escapeHTML;
  const a = M.escapeAttr;
  const labels = { day: '日', week: '周', month: '月', year: '年' };
  const currencies = ['CNY', 'USD', 'EUR', 'GBP'];
  const prompts = {
    day: '结合今天的收支、分类和单笔中位数，指出一个有依据的观察与一个明天可尝试的小行动。',
    week: '结合本周有记录日期的支出节奏与分类分布，指出一处值得关注的变化和下周的小调整。不要将缺记录当作零。',
    month: '结合本月支出结构、单笔中位数和可比周期，指出一个值得关注的变化和下月的具体行动。不凭一月记录断言长期趋势。',
    year: '结合年度每月支出、分类分布与可比周期，概括有记录支持的变化和下一年的一个方向。不把少量记录解释为季节规律。',
    range: '结合所选时间段的支出结构、单笔中位数、时间分布和等长前段比较，提出有依据的观察和一个具体调整。不将缺失记录视为零。',
    all: '结合全部已记录收支的分类与时间分布，指出数据支持的观察和一个具体行动。记录不完整时不要断言长期趋势。'
  };
  let currency = 'CNY';
  let editing = null;
  let analysis = new Map();
  const conversations = new Map();
  let running = null;
  let preparing = false;
  let timer = null;
  const filters = { type: 'all', query: '', category: '' };
  let filterScope = null;

  function syncFilterScope() {
    const scope = `${M.storage?.mode || 'local'}:${M.cloud?.accountId?.() || ''}`;
    if (filterScope !== scope) { filters.type = 'all'; filters.query = ''; filters.category = ''; editing = null; filterScope = scope; }
  }

  function validEntry(entry) {
    return entry && typeof entry === 'object' && currencies.includes(entry.currency)
      && ['income', 'expense'].includes(entry.type) && Number.isSafeInteger(entry.cents) && entry.cents > 0
      && typeof entry.category === 'string' && Boolean(entry.category.trim())
      && /^\d{4}-\d{2}-\d{2}$/.test(entry.date || '') && M.isoLocal(M.parseISO(entry.date)) === entry.date;
  }
  function entries() {
    const ledger = M.state.data.finance;
    if (!ledger || !ledger.entries || typeof ledger.entries !== 'object' || Array.isArray(ledger.entries)) return [];
    return Object.values(ledger.entries).filter((entry) => entry && !entry.deletedAt && validEntry(entry));
  }
  function invalidEntryCount() {
    const records = M.state.data.finance?.entries;
    return records && typeof records === 'object' && !Array.isArray(records) ? Object.values(records).filter(entry => !entry || (!entry.deletedAt && !validEntry(entry))).length : 0;
  }
  function invalidLedger() {
    const ledger = M.state.data.finance;
    return ledger != null && (typeof ledger !== 'object' || Array.isArray(ledger) ||
      (ledger.entries != null && (typeof ledger.entries !== 'object' || Array.isArray(ledger.entries))));
  }
  function money(value) {
    return new Intl.NumberFormat('zh-CN', { style: 'currency', currency }).format(value / 100);
  }
  function csvField(value) {
    let text = String(value ?? '');
    if (/^[\s\u0000-\u001f]*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text)) text = "'" + text;
    return `"${text.replace(/"/g, '""')}"`;
  }
  M.financeExportCSV = function (rows) {
    return '\ufeff' + [['日期', '类型', '金额', '币种', '分类', '备注'], ...rows.map(item => [item.date, item.type === 'income' ? '收入' : '支出', (item.cents / 100).toFixed(2), item.currency, item.category, item.note || ''])].map(row => row.map(csvField).join(',')).join('\r\n');
  };
  function parseCents(value, allowZero = false) {
    const match = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(String(value || '').trim());
    if (!match) return null;
    const cents = Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0'));
    return Number.isSafeInteger(cents) && (allowZero ? cents >= 0 : cents > 0) ? cents : null;
  }
  function budgetSummary(route) {
    const month = (route.period === 'all' ? M.todayISO() : route.anchor).slice(0, 7);
    const budgets = M.state.data.finance?.budgets;
    const bucket = budgets?.[`${currency}_${month}`];
    const invalid = (budgets != null && (typeof budgets !== 'object' || Array.isArray(budgets))) || (bucket != null && (typeof bucket !== 'object' || Array.isArray(bucket) || (bucket.categories != null && (typeof bucket.categories !== 'object' || Array.isArray(bucket.categories)))));
    const rows = entries().filter(item => item.currency === currency && item.type === 'expense' && item.date.startsWith(month) && item.date <= M.todayISO());
    const spent = rows.reduce((sum, item) => sum + item.cents, 0);
    const categories = Object.values(bucket?.categories || {}).filter(item => item && typeof item.name === 'string' && Number.isSafeInteger(item.cents) && item.cents > 0).map(item => ({ ...item, spent: rows.filter(row => row.category === item.name).reduce((sum, row) => sum + row.cents, 0) }));
    return { month, spent, total: Number.isSafeInteger(bucket?.total) && bucket.total > 0 ? bucket.total : null, categories, invalid };
  }
  function budgetPanel(route) {
    const b = budgetSummary(route);
    const row = (name, spent, limit) => `<div class="finance-budget-row"><span>${h(name)}</span><strong>${h(money(spent))} / ${h(money(limit))}</strong><i><b style="width:${Math.min(100, spent / limit * 100)}%"></b></i><small>${spent > limit ? `超出 ${h(money(spent - limit))}` : `剩余 ${h(money(limit - spent))}`} · ${Math.round(spent / limit * 100)}%</small></div>`;
    const content = (b.total ? row('总预算', b.spent, b.total) : '<p class="finance-stat">还没有设置总预算。</p>') + b.categories.map(item => row(item.name, item.spent, item.cents)).join('');
    return `<section class="finance-panel finance-budget"><div class="section-head"><h2>${h(b.month)} 预算</h2><span>按整月已发生支出</span></div>${content}<details><summary>设置预算</summary><form data-finance-budget class="finance-form"><label>分类（留空为总预算）<input name="category" maxlength="32" list="finance-categories" placeholder="例如餐饮"></label><label>金额<input name="amount" inputmode="decimal" placeholder="0.00"></label><div class="finance-form-actions"><button class="btn primary" type="submit">保存预算</button><button class="btn ghost" type="button" data-finance-budget-remove>删除所选预算</button></div></form><p data-finance-budget-error role="status">${b.invalid ? '预算数据格式无法识别，请先导出备份。' : ''}</p></details><p class="finance-stat">预算只作提醒，不限制记账；内部转账不计入支出。</p></section>`;
  }
  function periodRange(route) {
    if (route.period === 'range') return M.customPeriod(route.date, route.end);
    if (route.period === 'all') {
      const dates = entries().filter((item) => item.currency === currency).map((item) => item.date).sort();
      return { start: dates[0] || M.todayISO(), end: dates.at(-1) || M.todayISO() };
    }
    return M.reviewPeriod(route.period, route.anchor);
  }
  function summarize(route) {
    const range = periodRange(route);
    const rows = entries().filter((entry) => entry.currency === currency && entry.date >= range.start && entry.date <= range.end)
      .sort((x, y) => y.date.localeCompare(x.date) || String(y.createdAt).localeCompare(String(x.createdAt)));
    const today = M.todayISO();
    const occurred = rows.filter((item) => item.date <= today);
    const expenses = occurred.filter((item) => item.type === 'expense');
    const income = occurred.filter((item) => item.type === 'income').reduce((sum, item) => sum + item.cents, 0);
    const expense = expenses.reduce((sum, item) => sum + item.cents, 0);
    const amounts = expenses.map((item) => item.cents).sort((x, y) => x - y);
    const middle = Math.floor(amounts.length / 2);
    const median = amounts.length ? (amounts.length % 2 ? amounts[middle] : (amounts[middle - 1] + amounts[middle]) / 2) : null;
    const categories = new Map();
    const timeline = new Map();
    for (const item of expenses) {
      categories.set(item.category, (categories.get(item.category) || 0) + item.cents);
      const span = M.diffDays(range.start, range.end) + 1;
      const bucket = span > 730 ? item.date.slice(0, 4) : span > 90 ? item.date.slice(0, 7) : item.date;
      timeline.set(bucket, (timeline.get(bucket) || 0) + item.cents);
    }
    const previous = route.period === 'all' ? null : route.period === 'range'
      ? { start: range.previous, end: range.previousEnd }
      : M.reviewPeriod(route.period, range.previous);
    const observedEnd = range.end < today ? range.end : M.addDays(today, -1);
    const canCompare = Boolean(previous) && observedEnd >= range.start;
    const comparisonDays = canCompare ? Math.min(M.diffDays(range.start, observedEnd) + 1, M.diffDays(previous.start, previous.end) + 1) : 0;
    const comparisonEnd = comparisonDays ? M.addDays(range.start, comparisonDays - 1) : observedEnd;
    const previousEnd = comparisonDays ? M.addDays(previous.start, comparisonDays - 1) : previous?.end;
    const currentComparable = canCompare ? rows.filter((item) => item.date <= comparisonEnd) : [];
    const previousRows = previous ? entries().filter((item) => item.currency === currency && item.date >= previous.start && item.date <= previousEnd) : [];
    const currentExpense = currentComparable.filter((item) => item.type === 'expense').reduce((sum, item) => sum + item.cents, 0);
    const previousExpense = previousRows.filter((item) => item.type === 'expense').reduce((sum, item) => sum + item.cents, 0);
    return { range, rows, occurredCount: occurred.length, income, expense, median, expenseCount: expenses.length, futureCount: rows.filter((item) => item.date > today).length, categories: [...categories].sort((x, y) => y[1] - x[1]), timeline: [...timeline].sort((x, y) => x[0].localeCompare(y[0])), activeDays: new Set(occurred.map((item) => item.date)).size, comparison: { canCompare, start: range.start, end: comparisonEnd, previousStart: previous?.start, previousEnd, currentCount: currentComparable.length, previousCount: previousRows.length, currentExpense, previousExpense } };
  }
  function chartRows(items, total, max = Math.max(...items.map((item) => item[1]), 1), selectable = false) {
    return items.map(([name, cents]) => `<div class="finance-chart-row">${selectable ? `<button type="button" class="text-btn finance-chart-category" data-finance-category="${a(name)}" aria-label="查看${a(name)}的流水">${h(name)}</button>` : `<span>${h(name)}</span>`}<i><b style="width:${Math.max(0, Math.min(100, cents / max * 100))}%"></b></i><strong>${h(money(cents))}</strong>${total ? `<small>${(100 * cents / total).toFixed(1)}%</small>` : ''}</div>`).join('');
  }
  function context(route, stats) {
    const comparison = stats.comparison;
    const budget = budgetSummary(route);
    return [
      `财务账本周期：${route.period}，${stats.range.start} 至 ${stats.range.end}；币种 ${currency}。`,
      stats.occurredCount ? `收入 ${money(stats.income)}，支出 ${money(stats.expense)}，净收支 ${money(stats.income - stats.expense)}；共 ${stats.occurredCount} 笔，${stats.activeDays} 天有记录。` : '该周期尚无账本记录，无法计算收支或判断消费情况。',
      `单笔支出中位数：${stats.median === null ? '没有支出记录' : money(stats.median)}，样本 ${stats.expenseCount} 笔。`,
      `支出分类：${stats.categories.slice(0, 20).map(([name, value]) => `${name} ${money(value)}（${(value / stats.expense * 100).toFixed(1)}%）`).join('；') || '没有支出记录'}${stats.categories.length > 20 ? `；另有 ${stats.categories.length - 20} 个分类` : ''}。`,
      `支出时间分布：${stats.timeline.map(([date, value]) => `${date} ${money(value)}`).join('；') || '没有支出记录'}。`,
      comparison.canCompare && comparison.currentCount && comparison.previousCount ? `可比记录：${comparison.start} 至 ${comparison.end} 支出 ${money(comparison.currentExpense)}，${comparison.previousStart} 至 ${comparison.previousEnd} 支出 ${money(comparison.previousExpense)}。` : '没有足够的两周期记录进行比较。',
      !budget.invalid && (budget.total || budget.categories.length) ? `${budget.month} 月预算（按整月已发生支出）：${budget.total ? `总预算 ${money(budget.total)}、已记支出 ${money(budget.spent)}；` : ''}${budget.categories.map(item => `${item.name}预算 ${money(item.cents)}、已记支出 ${money(item.spent)}`).join('；')}。` : '',
      stats.futureCount ? `其中 ${stats.futureCount} 笔日期尚未来到，请勿表述为已经发生。` : '',
      '仅反映手动记录的流水，缺失日期不代表没有消费；收入减支出仅为已记录净收支。'
    ].join('\n');
  }
  M.views.finance = function (route) {
    syncFilterScope();
    if (invalidLedger()) return M.views._helpers.shell('<section class="finance-page"><header class="finance-head"><div><h1>账本暂时无法显示</h1><p>账本数据格式无法识别，原始内容仍然保留。请先在设置中导出完整备份，再进行恢复。</p></div></header><p class="cloud-warning" role="alert">为避免覆盖已有记录，暂时不能修改账本。</p><a class="btn ghost" href="#/settings">前往设置与备份</a></section>', route);
    const stats = summarize(route);
    const saved = editing && entries().find((entry) => entry.id === editing);
    const selected = saved || { date: route.anchor, type: 'expense', currency, category: '', note: '', cents: null };
    const categoryMax = Math.max(1, ...stats.categories.map((item) => item[1]));
    const bars = chartRows(stats.categories.slice(0, 8), stats.expense, categoryMax, true) + (stats.categories.length > 8 ? `<details><summary>查看其他 ${stats.categories.length - 8} 个分类</summary>${chartRows(stats.categories.slice(8), stats.expense, categoryMax, true)}</details>` : '');
    const timeline = chartRows(stats.timeline, 0);
    const comparison = stats.comparison;
    const comparisonText = comparison.canCompare && comparison.currentCount && comparison.previousCount
      ? `${comparison.start} 至 ${comparison.end} 的已记支出 ${money(comparison.currentExpense)}，${comparison.previousStart} 至 ${comparison.previousEnd} 为 ${money(comparison.previousExpense)}。${comparison.previousExpense ? `变化 ${((comparison.currentExpense - comparison.previousExpense) / comparison.previousExpense * 100).toFixed(1)}%。` : '上一周期无已记支出，暂不计算百分比。'}`
      : route.period === 'all' ? '全部记录没有前一个比较周期，可选择时间段后比较。' : '两个比较范围均有记录后显示变化。';
    const comparisonBars = comparison.canCompare && comparison.currentCount && comparison.previousCount ? chartRows([[`本期 ${comparison.start} — ${comparison.end}`, comparison.currentExpense], [`前期 ${comparison.previousStart} — ${comparison.previousEnd}`, comparison.previousExpense]], 0) : '';
    const renderRow = (item) => `<div class="finance-row" data-finance-record data-record-type="${a(item.type)}" data-record-category="${a(item.category)}" data-record-search="${a([item.category, item.note || '', item.date].join(' ').toLocaleLowerCase())}"><div><strong>${h(item.category)}</strong><small>${h(item.date)}${item.date > M.todayISO() ? ' · 未来日期' : ''}${item.note ? ' · ' + h(item.note) : ''}</small></div><b class="${item.type === 'income' ? 'finance-income' : ''}">${item.type === 'income' ? '+' : '−'}${h(money(item.cents))}</b><button type="button" class="text-btn" data-finance-edit="${a(item.id)}">编辑</button><button type="button" class="text-btn" data-finance-delete="${a(item.id)}">删除</button></div>`;
    const byDate = new Map();
    for (const item of stats.rows) {
      if (!byDate.has(item.date)) byDate.set(item.date, []);
      byDate.get(item.date).push(item);
    }
    const rows = [...byDate].map(([date, items]) => {
      const income = items.filter(item => item.type === 'income').reduce((sum, item) => sum + item.cents, 0);
      const expense = items.filter(item => item.type === 'expense').reduce((sum, item) => sum + item.cents, 0);
      const label = date > M.todayISO() ? '未来记录' : '当天全部流水';
      return `<section class="finance-day" data-finance-day><div class="finance-day-heading"><strong>${h(date)}</strong><small>${label} · 收入 ${h(money(income))} · 支出 ${h(money(expense))}</small></div>${items.map(renderRow).join('')}</section>`;
    }).join('');
    const span = M.diffDays(stats.range.start, stats.range.end) + 1;
    const bucketLabel = span > 730 ? '按年' : span > 90 ? '按月' : '按有支出记录的日期';
    const navigation = route.period === 'range'
      ? `<form class="range-form" data-finance-range-form><label>开始日期<input type="date" name="start" required value="${a(stats.range.start)}"></label><label>结束日期<input type="date" name="end" required value="${a(stats.range.end)}"></label><button type="submit" class="btn primary small">查看账本</button><p data-finance-range-error role="status"></p></form>`
      : route.period === 'all' ? `<p class="finance-stat">全部记录 · ${h(stats.range.start)} 至 ${h(stats.range.end)}</p>`
      : `<div class="finance-period"><a class="text-btn" href="#/finance/${route.period}/${stats.range.previous}">← 上一${labels[route.period]}</a><strong>${h(stats.range.start)}${stats.range.end === stats.range.start ? '' : ' — ' + h(stats.range.end)}</strong><a class="text-btn" href="#/finance/${route.period}/${stats.range.next}">下一${labels[route.period]} →</a><label>选择日期 <input type="date" data-finance-date value="${a(route.anchor)}"></label></div>`;
    const cacheKey = currentKey(route, stats);
    const cached = analysis.get(cacheKey);
    const categoryOptions = [...new Set(entries().filter(item => item.currency === currency).map(item => item.category).filter(item => typeof item === 'string'))].sort();
    const content = `<section class="finance-page">
      <header class="finance-head"><div><p class="review-kicker">MORROW · 账本</p><h1>收支，清清楚楚</h1><p>只统计账本中记录的金额</p></div>
        <label>查看币种 <select data-finance-currency>${currencies.map((c) => `<option ${currency === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label></header>
      ${invalidEntryCount() ? `<p class="cloud-warning" role="alert">${invalidEntryCount()} 笔记录的格式无法识别，未计入统计；原始数据仍保留，请先导出完整备份。</p>` : ''}
      <div data-mobile-group="finance" data-mobile-default="overview">
      ${M.views._helpers.mobileSectionNav([['overview', '总览'], ['entry', '记账'], ['records', '流水'], ['accounts', '账户'], ['partner', '伙伴']])}
      <div data-mobile-panel="overview records partner">
      <nav class="review-tabs" aria-label="账本周期">${Object.entries(labels).map(([key, label]) => `<a href="#/finance/${key}/${route.anchor}" ${route.period === key ? 'aria-current="page"' : ''}>${label}回顾</a>`).join('')}</nav>
      <div class="range-shortcuts"><a href="#/finance/range/${stats.range.start}/${stats.range.end}" ${route.period === 'range' ? 'aria-current="page"' : ''}>自选时间段</a><a href="#/finance/all" ${route.period === 'all' ? 'aria-current="page"' : ''}>全部流水</a></div>
      ${navigation}</div>
      <div data-mobile-panel="overview">
      <div class="finance-metrics"><div><span>已记支出</span><strong>${stats.occurredCount ? h(money(stats.expense)) : '—'}</strong></div><div><span>已记收入</span><strong>${stats.occurredCount ? h(money(stats.income)) : '—'}</strong></div><div><span>已记净收支</span><strong>${stats.occurredCount ? h(money(stats.income - stats.expense)) : '—'}</strong></div><div><span>已发生记录</span><strong>${stats.occurredCount} 笔</strong><small>${stats.activeDays} 天有记录</small></div></div>
      ${stats.futureCount ? `<p class="finance-stat">其中 ${stats.futureCount} 笔属于未来日期，未计入已发生收支统计。</p>` : ''}
      ${budgetPanel(route)}
      <div class="finance-grid"><section class="finance-panel"><h2>支出分类</h2><p>占已记录支出的比例</p>${bars || '<p>当前周期还没有支出。</p>'}</section><section class="finance-panel"><h2>支出节奏</h2><p>${bucketLabel}汇总</p>${timeline || '<p>当前周期还没有支出。</p>'}</section></div>
      <p class="finance-stat">单笔支出中位数 ${stats.median === null ? '暂无数据' : h(money(stats.median))} · 样本 ${stats.expenseCount} 笔支出。未记录的日期不能视为零消费。</p>
      <section class="finance-panel"><h2>周期比较</h2>${comparisonBars}<p>${h(comparisonText)}</p><p>按相邻周期等长日期比较，今天尚未结束，不纳入比较；记录不完整会影响结果。</p></section></div>
      <section class="finance-panel" data-mobile-panel="entry"><h2>${saved ? '编辑一笔' : '记一笔'}</h2>${invalidLedger() ? '<p class="cloud-warning">账本数据格式无法识别，请先导出完整备份。</p>' : ''}<form data-finance-form class="finance-form">
        <label>收支<select name="type"><option value="expense" ${selected.type === 'expense' ? 'selected' : ''}>支出</option><option value="income" ${selected.type === 'income' ? 'selected' : ''}>收入</option></select></label>
        <label>金额<input name="amount" type="text" inputmode="decimal" required placeholder="0.00" value="${selected.cents ? a((selected.cents / 100).toFixed(2)) : ''}"></label>
        <label>币种<select name="currency">${currencies.map((c) => `<option ${selected.currency === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
        <label>日期<input name="date" type="date" required value="${a(selected.date)}"></label>
        <label>分类<input name="category" required maxlength="32" list="finance-categories" placeholder="餐饮、工资…" value="${a(selected.category)}"></label><datalist id="finance-categories">${categoryOptions.map(name => `<option value="${a(name)}"></option>`).join('')}</datalist>
        <label>备注<input name="note" maxlength="120" placeholder="选填" value="${a(selected.note)}"></label>
        <div class="finance-form-actions"><button class="btn primary" type="submit">${saved ? '保存修改' : '保存记录'}</button>${saved ? '<button type="button" class="btn ghost" data-finance-cancel>取消编辑</button>' : ''}</div>
      </form><p role="status" data-finance-form-error></p></section>
      <section class="finance-panel finance-accounts" data-mobile-panel="accounts"><h2>账户与储蓄</h2><p>记录你实际拿在手里的钱：日常可用多少，储蓄多少。它按币种分开记账，不会真的转账，也不会把过去的流水自动归到某个账户。</p><div data-accounts-host><p class="finance-stat">正在读取账户…</p></div></section>
      <section class="finance-panel" data-mobile-panel="records"><div class="section-head"><h2>流水</h2><button type="button" class="text-btn" data-finance-export ${stats.rows.length ? '' : 'disabled'}>导出当前范围</button></div><div class="finance-filters"><label>类型<select data-finance-filter-type><option value="all" ${filters.type === 'all' ? 'selected' : ''}>全部收支</option><option value="expense" ${filters.type === 'expense' ? 'selected' : ''}>支出</option><option value="income" ${filters.type === 'income' ? 'selected' : ''}>收入</option></select></label><label>查找<input type="search" data-finance-filter-query value="${a(filters.query)}" placeholder="分类、备注或日期"></label></div>${filters.category ? `<p class="finance-stat">分类：${h(filters.category)} <button type="button" class="text-btn" data-finance-category-clear>清除</button></p>` : ''}<p class="finance-stat">筛选只影响流水列表；统计和导出按所选时间段和币种计算。<span data-finance-count></span></p><div data-finance-records>${rows || '<p>这个周期还没有记录。</p>'}</div><p data-finance-no-match hidden>没有符合条件的流水。</p></section>
      <section class="finance-panel finance-ai" data-mobile-panel="partner"><h2>和回顾伙伴聊聊账本</h2><p>分析仅使用当前周期和所选币种的汇总数据。</p><div data-finance-analysis role="status" aria-live="polite">${h(cached || (stats.occurredCount ? '正在准备分析…' : '本周期还没有记录，你也可以先和我聊聊。'))}</div>
        <button class="btn ghost small" type="button" data-finance-analyze ${stats.occurredCount ? '' : 'disabled'}>重新分析</button><div data-finance-thread aria-live="polite">${(conversations.get(cacheKey) || []).map((message) => `<p>${message.role === 'user' ? '你' : '回顾伙伴'}：${h(message.content)}</p>`).join('')}</div>
        <form data-finance-chat class="finance-chat"><label>想聊什么<input name="question" maxlength="1000" placeholder="例如：我可以怎样调整支出？"></label><button class="btn primary" type="submit" ${M.state.demo ? 'disabled' : ''}>发送</button></form>
      </section></div></section>`;
    return M.views._helpers.shell(content, route);
  };
  function currentKey(route, stats) {
    const config = M.aiConfig?.current();
    return JSON.stringify([M.cloud?.accountId?.() || 'local', config?.provider, config?.model, context(route, stats)]);
  }
  function applyFilters() {
    if (typeof document.querySelectorAll !== 'function') return;
    const rows = [...document.querySelectorAll('[data-finance-record]')];
    const query = filters.query.trim().toLocaleLowerCase();
    let visible = 0;
    for (const row of rows) {
      const show = (filters.type === 'all' || row.dataset.recordType === filters.type) && (!filters.category || row.dataset.recordCategory === filters.category) && (!query || row.dataset.recordSearch.includes(query));
      row.hidden = !show;
      if (show) visible++;
    }
    for (const group of document.querySelectorAll('[data-finance-day]')) {
      group.hidden = ![...group.querySelectorAll('[data-finance-record]')].some(row => !row.hidden);
    }
    const count = document.querySelector('[data-finance-count]');
    if (count) count.textContent = ` 显示 ${visible} / ${rows.length} 笔。`;
    const empty = document.querySelector('[data-finance-no-match]');
    if (empty) empty.hidden = !rows.length || visible > 0;
  }
  M.financeIsEditing = () => M.state.route.name === 'finance' && Boolean(editing);
  async function ask(question, automatic) {
    if (running || preparing || M.state.demo || M.state.route.name !== 'finance') return false;
    const route = { ...M.state.route };
    const stats = summarize(route);
    if (automatic && !stats.occurredCount) return false;
    const owner = M.cloud?.accountId?.() || '';
    let config;
    preparing = true;
    const status = document.querySelector('[data-finance-analysis]');
    if (status) status.textContent = '正在连接回顾伙伴…';
    try {
      config = await M.aiConfig.ensure();
    } catch (error) {
      const output = document.querySelector('[data-finance-analysis]');
      if (output && M.state.route.name === 'finance') output.textContent = error.message || '暂时无法连接，请重试。';
      return false;
    } finally {
      preparing = false;
    }
    if (M.state.route.name !== 'finance' || (M.cloud?.accountId?.() || '') !== owner) return false;
    const key = currentKey(route, stats);
    const output = document.querySelector('[data-finance-analysis]');
    if (currentKey(M.state.route, summarize(M.state.route)) !== key) return false;
    if (!config) { if (output) output.textContent = M.aiConfig.state.error || '在设置中启用回顾伙伴后，就可以分析账本。'; return false; }
    if (running) return false;
    const controller = new AbortController();
    running = controller;
    if (output) output.textContent = '正在结合账本整理…';
    const timeout = setTimeout(() => controller.abort(), 90000);
    try {
      const history = automatic ? [] : (conversations.get(key) || []).slice(-8);
      const payload = { kind: 'finance', model: config.model, input: context(route, stats), question, history };
      const response = M.cloud && M.cloud.useRemoteReview() ? await M.cloud.reviewRequest(payload, controller.signal) : await fetch('/api/review-ai', {
        method: 'POST', credentials: 'same-origin', cache: 'no-store', signal: controller.signal,
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result || !result.ok) throw new Error(result?.error || '暂时无法完成分析，请稍后重试。');
      if (M.state.route.name !== 'finance' || currentKey(M.state.route, summarize(M.state.route)) !== key) return;
      const answer = (result.text || '暂时没有收到回复，请稍后重试。') + (result.incomplete ? '\n\n回复未完整生成，可以重新提问。' : '');
      if (automatic) { analysis.set(key, answer); const currentOutput = document.querySelector('[data-finance-analysis]'); if (currentOutput) currentOutput.textContent = answer; }
      else {
        conversations.set(key, [...history, { role: 'user', content: question }, { role: 'assistant', content: answer.slice(0, 2500) }].slice(-8));
        if (output) output.textContent = analysis.get(key) || '已根据当前账本回答。';
        const thread = document.querySelector('[data-finance-thread]');
        if (thread) { const item = document.createElement('p'); item.textContent = '你：' + question + '\n回顾伙伴：' + answer; thread.append(item); }
      }
      return true;
    } catch (error) {
      const activeOutput = document.querySelector('[data-finance-analysis]');
      if (activeOutput && M.state.route.name === 'finance' && currentKey(M.state.route, summarize(M.state.route)) === key) activeOutput.textContent = error.name === 'AbortError' ? '等待超时，请稍后重试。' : error instanceof TypeError ? '无法连接，请检查网络后重试。' : (error.message || '连接失败，请稍后重试。');
      return false;
    }
    finally {
      clearTimeout(timeout);
      running = null;
      if (M.state.route.name === 'finance' && currentKey(M.state.route, summarize(M.state.route)) !== key) M.onFinanceRendered(M.state.route);
    }
  }
  M.onFinanceRendered = function (route) {
    clearTimeout(timer);
    if (route.name !== 'finance') { editing = null; return; }
    syncFilterScope();
    applyFilters();
    if (M.mountFinanceAccountsLive) {
      const host = document.querySelector('[data-accounts-host]');
      if (host) M.mountFinanceAccountsLive(host, { currency });
    }
    if (M.state.demo) return;
    const stats = summarize(route);
    if (stats.occurredCount && !analysis.has(currentKey(route, stats))) {
      timer = setTimeout(() => ask(prompts[route.period], true), 1000);
    }
  };
  document.addEventListener('change', (event) => {
    const target = event.target;
    if (target.matches('[data-finance-currency]')) { currency = target.value; editing = null; M.render({ scrollTop: false }); }
    if (target.matches('[data-finance-date]') && target.value) location.hash = `#/finance/${M.state.route.period}/${target.value}`;
    if (target.matches('[data-finance-filter-type]')) { filters.type = target.value; applyFilters(); }
  });
  document.addEventListener('input', (event) => {
    if (event.target.matches?.('[data-finance-filter-query]')) { filters.query = event.target.value; applyFilters(); }
  });
  document.addEventListener('click', (event) => {
    const exportButton = event.target.closest('[data-finance-export]');
    if (exportButton?.hasAttribute('data-finance-export') && M.state.route.name === 'finance') {
      const stats = summarize(M.state.route);
      if (!stats.rows.length) return;
      const url = URL.createObjectURL(new Blob([M.financeExportCSV(stats.rows)], { type: 'text/csv;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url; link.download = `morrow-${currency}-${stats.range.start}-${stats.range.end}.csv`; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000); return;
    }
    const clearCategory = event.target.closest('[data-finance-category-clear]');
    if (clearCategory?.hasAttribute('data-finance-category-clear') && M.state.route.name === 'finance') { filters.category = ''; M.render({ scrollTop: false }); return; }
    const categoryButton = event.target.closest('[data-finance-category]');
    if (categoryButton?.hasAttribute('data-finance-category') && M.state.route.name === 'finance') {
      filters.type = 'expense'; filters.query = ''; filters.category = categoryButton.dataset.financeCategory;
      M.selectMobileSection?.('finance', 'records'); M.render({ scrollTop: false });
      document.querySelector('[data-finance-records]')?.scrollIntoView({ block: 'start' }); return;
    }
    const removeBudget = event.target.closest('[data-finance-budget-remove]');
    if (removeBudget?.hasAttribute('data-finance-budget-remove') && M.state.route.name === 'finance') {
      const form = removeBudget.closest('form');
      const name = String(new FormData(form).get('category') || '').trim();
      const summary = budgetSummary(M.state.route);
      if (invalidLedger() || summary.invalid) { form.parentElement.querySelector('[data-finance-budget-error]').textContent = '预算数据格式无法识别，请先导出备份。'; return; }
      const bucket = M.state.data.finance?.budgets?.[`${currency}_${summary.month}`];
      if (!bucket || (name ? !bucket.categories?.[`c:${encodeURIComponent(name)}`] : !bucket.total)) { form.parentElement.querySelector('[data-finance-budget-error]').textContent = '没有找到该预算。'; return; }
      if (!window.confirm(`删除${name || '总'}预算？`)) return;
      if (name) delete bucket.categories[`c:${encodeURIComponent(name)}`]; else delete bucket.total;
      M.saveFinance(); return;
    }
    const target = event.target.closest('[data-finance-edit], [data-finance-delete], [data-finance-cancel], [data-finance-analyze]');
    if (!target || M.state.route.name !== 'finance') return;
    if (target.hasAttribute('data-finance-edit')) { editing = target.dataset.financeEdit; M.selectMobileSection?.('finance', 'entry'); M.render({ scrollTop: false }); document.querySelector('[data-finance-form]')?.scrollIntoView({ block: 'center' }); }
    if (target.hasAttribute('data-finance-cancel')) { editing = null; M.render({ scrollTop: false }); }
    if (target.hasAttribute('data-finance-delete')) {
      const item = M.state.data.finance?.entries?.[target.dataset.financeDelete];
      if (item && window.confirm('删除这笔收支记录？')) { item.deletedAt = new Date().toISOString(); editing = null; M.saveFinance(); }
    }
    if (target.hasAttribute('data-finance-analyze')) ask(prompts[M.state.route.period], true);
  });
  document.addEventListener('submit', (event) => {
    const form = event.target;
    if (form.matches('[data-finance-budget]')) {
      event.preventDefault();
      const values = new FormData(form), category = String(values.get('category') || '').trim(), amount = parseCents(values.get('amount'));
      const error = form.parentElement.querySelector('[data-finance-budget-error]');
      const summary = budgetSummary(M.state.route);
      if (invalidLedger() || summary.invalid) { error.textContent = '预算数据格式无法识别，请先导出备份。'; return; }
      if (amount === null || category.length > 32) { error.textContent = '请输入有效的预算金额，最多两位小数。'; return; }
      if (!M.state.data.finance) M.state.data.finance = { entries: {} };
      if (!M.state.data.finance.budgets) M.state.data.finance.budgets = {};
      const key = `${currency}_${summary.month}`;
      if (!M.state.data.finance.budgets[key]) M.state.data.finance.budgets[key] = {};
      const bucket = M.state.data.finance.budgets[key];
      if (category) { if (!bucket.categories) bucket.categories = {}; bucket.categories[`c:${encodeURIComponent(category)}`] = { name: category, cents: amount }; }
      else bucket.total = amount;
      M.saveFinance(); M.showToast?.('预算已更新。'); return;
    }
    if (form.matches('[data-finance-range-form]')) {
      event.preventDefault();
      const start = form.elements.start.value;
      const end = form.elements.end.value;
      const error = form.querySelector('[data-finance-range-error]');
      if (!M.customPeriod(start, end)) { error.textContent = '请选择有效的开始和结束日期，结束日期不能早于开始日期。'; return; }
      location.hash = `#/finance/range/${start}/${end}`;
      return;
    }
    if (form.matches('[data-finance-chat]')) {
      event.preventDefault();
      const question = new FormData(form).get('question').trim();
      if (question && !running && !preparing) {
        ask(question, false).then((sent) => {
          const field = form.querySelector?.('[name="question"]');
          if (sent && field && field.value.trim() === question) field.value = '';
        });
      } else if (question) {
        const output = document.querySelector('[data-finance-analysis]');
        if (output) output.textContent = '上一条还在处理，请稍等片刻。';
      }
      return;
    }
    if (!form.matches('[data-finance-form]')) return;
    event.preventDefault();
    const values = new FormData(form);
    if (invalidLedger()) {
      form.parentElement.querySelector('[data-finance-form-error]').textContent = '账本数据格式无法识别，请先导出完整备份。';
      return;
    }
    const amount = String(values.get('amount')).trim();
    const match = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(amount);
    const cents = match ? Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0')) : 0;
    const date = String(values.get('date'));
    const category = String(values.get('category')).trim();
    const kind = String(values.get('type'));
    const unit = String(values.get('currency'));
    if (!match || cents <= 0 || !category || !currencies.includes(unit) || !['income', 'expense'].includes(kind) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || M.isoLocal(M.parseISO(date)) !== date) {
      form.parentElement.querySelector('[data-finance-form-error]').textContent = '请填写有效日期、分类和大于零的金额，金额最多两位小数。';
      return;
    }
    const total = entries().filter((entry) => entry.currency === unit && entry.id !== editing).reduce((sum, entry) => sum + entry.cents, cents);
    if (!Number.isSafeInteger(total)) {
      form.parentElement.querySelector('[data-finance-form-error]').textContent = '该币种记录的金额总和过大，请检查金额。';
      return;
    }
    if (!M.state.data.finance) M.state.data.finance = { entries: {} };
    if (!M.state.data.finance.entries) M.state.data.finance.entries = {};
    const wasEditing = Boolean(editing);
    let id = editing;
    if (!id) {
      do { id = M.uid('money'); } while (Object.prototype.hasOwnProperty.call(M.state.data.finance.entries, id));
    }
    const old = M.state.data.finance.entries[id];
    if (editing && (!old || old.deletedAt)) {
      form.parentElement.querySelector('[data-finance-form-error]').textContent = '这笔记录已发生变化，请返回流水后重新编辑。';
      return;
    }
    M.state.data.finance.entries[id] = { id, type: kind, cents, currency: unit, date, category, note: String(values.get('note')).trim(), createdAt: old?.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString() };
    editing = null;
    currency = unit;
    const range = periodRange(M.state.route);
    const nextHash = `#/finance/day/${date}`;
    if (wasEditing) M.selectMobileSection?.('finance', 'records');
    M.saveFinance();
    M.showToast?.(M.state.demo ? '示例记录已更新。' : '记录已更新，正在保存。');
    if (date < range.start || date > range.end) location.hash = nextHash;
  });
})();
