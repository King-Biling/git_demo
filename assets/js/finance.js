(function () {
  'use strict';
  const M = window.M;
  const h = M.escapeHTML;
  const a = M.escapeAttr;
  const hint = (text, label) => M.views._helpers.hint(text, label);
  const labels = { day: '日', week: '周', month: '月', year: '年' };
  const currencies = ['CNY', 'USD', 'EUR', 'GBP'];
  const defaultCategories = ['餐饮', '交通', '日用', '购物', '住房', '水电', '医疗', '学习', '娱乐', '人情', '工资', '奖金', '理财', '其他'];
  // One daily purse plus any number of named savings jars. A key is either the
  // literal 'daily' or 'savings:<id>'; older entries that only say 'savings'
  // belong to the default jar, so no data migration is needed.
  const DAILY = 'daily';
  const DEFAULT_BUCKET = 's_default';
  const bucketKey = (id) => 'savings:' + id;
  const idPattern = /^[A-Za-z0-9_-]{1,40}$/;
  // Intents rather than templates: ask the partner to read the numbers and say
  // something only these numbers could support.
  const prompts = {
    day: '先自己核对今天的收入、支出、分类和单笔中位数，挑出最值得说的一件具体的事（带金额），说明依据；再给明天一个很小、很具体的行动。记录少就直接说样本不足。',
    week: '先自己对比本周每天有记录日期的支出节奏与分类分布，找出真正异常的一天或一类支出，给出你的解释并区分事实与推测；指出一处记录缺口。最后给下周一个小调整。不要将缺记录当作零。',
    month: '先自己看本月的支出结构、单笔中位数、与可比周期的变化，判断钱主要流向了哪里、哪一类在变，并引用具体金额。如果变化可能来自记录方式而不是消费行为，要说出来。最后给下个月一个具体动作。不凭一月记录断言长期趋势。',
    year: '先自己比较每个月的支出、分类结构和可比周期，找出有记录支撑的变化，说明依据。记录不足时不要声称存在季节性或长期规律。最后给下一年一个可执行的方向。',
    range: '先自己对比所选时间段与等长前段的支出结构、单笔中位数和时间分布，指出一个最有说服力的变化，说明依据并区分未记录与零。最后给一个具体调整。',
    all: '先自己看全部已记录收支的分类结构和时间分布，指出一个数据支持的现象和一个具体行动。记录不完整时不要断言长期趋势。'
  };
  let currency = 'CNY';
  let editing = null;
  let pageRows = null;
  let rowLimit = 60;
  // Which side of the ledger the analysis charts are showing.
  let analysisMode = 'expense';
  let analysis = new Map();
  const conversations = new Map();
  let running = null;
  let preparing = false;
  let paused = false;
  let autoRequest = null;
  let autoVersion = 0;
  const pauseKey = 'morrow.financeAutoPaused';
  try { paused = localStorage.getItem(pauseKey) === '1'; } catch { /* session only */ }
  function remember(map, key, value) {
    map.set(key, value);
    while (map.size > 24) map.delete(map.keys().next().value);
  }
  let timer = null;
  const filters = { type: 'all', query: '', category: '' };
  let filterScope = null;

  function syncFilterScope() {
    const scope = `${M.storage?.mode || 'local'}:${M.cloud?.accountId?.() || ''}`;
    if (filterScope !== scope) { analysis.clear(); conversations.clear(); running?.abort(); autoVersion++; filters.type = 'all'; filters.query = ''; filters.category = ''; editing = null; filterScope = scope; }
  }

  // A transfer moves money between the two accounts. It is never income or
  // expense, so it must never reach a spending total, a category chart or a
  // budget; only a balance may change.
  function parseAccountKey(key) {
    if (key === DAILY) return { kind: 'daily' };
    const match = /^savings:([A-Za-z0-9_-]{1,40})$/.exec(String(key || ''));
    return match ? { kind: 'savings', id: match[1] } : null;
  }
  function entryAccountKey(entry) {
    if (entry.account !== 'savings') return DAILY;
    const id = typeof entry.savingsId === 'string' && idPattern.test(entry.savingsId) ? entry.savingsId : DEFAULT_BUCKET;
    return bucketKey(id);
  }
  // A transfer moves money between two accounts. It is never income or expense,
  // so it must never reach a spending total, a category chart or a budget; only
  // balances may change.
  function transferKeys(item) {
    if (typeof item.from === 'string' && typeof item.to === 'string') {
      return parseAccountKey(item.from) && parseAccountKey(item.to) && item.from !== item.to ? { from: item.from, to: item.to } : null;
    }
    if (item.direction === 'to_savings') return { from: DAILY, to: bucketKey(DEFAULT_BUCKET) };
    if (item.direction === 'from_savings') return { from: bucketKey(DEFAULT_BUCKET), to: DAILY };
    return null;
  }
  function validEntry(entry) {
    if (!entry || typeof entry !== 'object' || !currencies.includes(entry.currency) || !Number.isSafeInteger(entry.cents) || entry.cents <= 0) return false;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(entry.date || '') || M.isoLocal(M.parseISO(entry.date)) !== entry.date) return false;
    if (entry.type === 'transfer') return Boolean(transferKeys(entry));
    return ['income', 'expense'].includes(entry.type) && (entry.account === undefined || entry.account === 'daily' || entry.account === 'savings')
      && typeof entry.category === 'string' && Boolean(entry.category.trim());
  }
  function entries() {
    const ledger = M.state.data.finance;
    if (!ledger || !ledger.entries || typeof ledger.entries !== 'object' || Array.isArray(ledger.entries)) return [];
    return Object.values(ledger.entries).filter((entry) => entry && !entry.deletedAt && validEntry(entry));
  }
  function safeOpening(value) { return Number.isSafeInteger(value) && value >= 0 ? value : 0; }
  // Two different times matter when reconciling: when the money actually moved
  // (optional, typed by the user) and when the line was entered (always known,
  // down to the second). They are never mixed into one number without saying
  // which is which.
  function clockOf(value) {
    const match = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.exec(String(value || '').trim());
    if (!match) return '';
    return match[3] === undefined ? `${match[1]}:${match[2]}` : `${match[1]}:${match[2]}:${match[3]}`;
  }
  function recordedAt(item) {
    const raw = item && item.createdAt;
    if (!raw) return null;
    const date = new Date(raw);
    if (Number.isNaN(date.getTime())) return null;
    const pad = (value) => String(value).padStart(2, '0');
    const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    return { day, time: `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}` };
  }
  function stampLabel(item) {
    const entered = clockOf(item.time);
    if (entered) return `${item.date} ${entered}`;
    const recorded = recordedAt(item);
    if (!recorded) return item.date;
    if (recorded.day === item.date) return `${item.date} ${recorded.time}`;
    return `${item.date} · 记于 ${recorded.day} ${recorded.time}`;
  }

  function accountBook(unit) {
    const accounts = M.state.data.finance?.accounts;
    return accounts && typeof accounts === 'object' && !Array.isArray(accounts) && accounts[unit] && typeof accounts[unit] === 'object' ? accounts[unit] : null;
  }
  function dailyOpening(unit) { return safeOpening(accountBook(unit)?.daily); }
  function writeBuckets(list) {
    if (!M.state.data.finance) M.state.data.finance = { entries: {} };
    const accounts = M.state.data.finance.accounts;
    if (!accounts || typeof accounts !== 'object' || Array.isArray(accounts)) M.state.data.finance.accounts = {};
    M.state.data.finance.accounts[currency] = { daily: dailyOpening(currency), buckets: list };
  }
  // The list of savings jars for one currency. Older data stored a single number
  // under `savings`, which becomes the default jar so nothing is lost.
  function bucketsOf(unit) {
    const book = accountBook(unit);
    if (!book) return [];
    if (Array.isArray(book.buckets)) {
      const seen = new Set(), list = [];
      for (const raw of book.buckets) {
        if (!raw || typeof raw !== 'object') continue;
        const id = typeof raw.id === 'string' && idPattern.test(raw.id) ? raw.id : '';
        const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 16) : '';
        if (!id || !name || seen.has(id)) continue;
        seen.add(id);
        list.push({ id, name, opening: safeOpening(raw.opening !== undefined ? raw.opening : raw.savings) });
        if (list.length >= 20) break;
      }
      return list;
    }
    return typeof book.savings === 'number' ? [{ id: DEFAULT_BUCKET, name: '储蓄', opening: safeOpening(book.savings) }] : [];
  }
  function accountName(unit, key) {
    if (key === DAILY) return '日常可用';
    const parsed = parseAccountKey(key);
    if (!parsed) return '未知账户';
    const bucket = bucketsOf(unit).find((item) => item.id === parsed.id);
    return bucket ? bucket.name : '未命名的储蓄';
  }
  // Balances are cumulative from the opening figures up to today. Anything dated
  // in the future stays out of them, exactly like the period statistics.
  function balances(unit) {
    const buckets = bucketsOf(unit);
    const today = M.todayISO();
    let daily = dailyOpening(unit);
    const sums = new Map(buckets.map((bucket) => [bucket.id, bucket.opening]));
    const unknown = new Map();
    const add = (key, cents) => {
      if (key === DAILY) { daily += cents; return; }
      const id = key.slice('savings:'.length);
      if (sums.has(id)) sums.set(id, sums.get(id) + cents);
      else unknown.set(id, (unknown.get(id) || 0) + cents);
    };
    for (const item of entries()) {
      if (item.currency !== unit || item.date > today) continue;
      if (item.type === 'transfer') {
        const pair = transferKeys(item);
        if (!pair) continue;
        add(pair.from, -item.cents);
        add(pair.to, item.cents);
      } else {
        add(entryAccountKey(item), item.type === 'income' ? item.cents : -item.cents);
      }
    }
    const list = buckets.map((bucket) => ({ ...bucket, balance: sums.get(bucket.id) }));
    // A jar referenced by a record but missing from the list would silently eat
    // the money, so it is shown instead of hidden.
    for (const [id, balance] of unknown) list.push({ id, name: '未命名的储蓄', opening: 0, balance, orphan: true });
    const savingsTotal = list.reduce((sum, bucket) => sum + bucket.balance, 0);
    return { daily, list, savingsTotal, total: daily + savingsTotal, opening: { daily: dailyOpening(unit), buckets } };
  }
  // A backdated transfer must be affordable at each day-end through today.
  function transferable(unit, key, date, book) {
    let balance = key === DAILY ? book.daily : book.list.find(item => bucketKey(item.id) === key)?.balance;
    if (!Number.isSafeInteger(balance)) return null;
    let limit = balance;
    const deltas = new Map();
    for (const item of entries()) {
      if (item.currency !== unit || item.date <= date || item.date > M.todayISO()) continue;
      const pair = item.type === 'transfer' && transferKeys(item);
      const delta = pair ? (pair.to === key ? item.cents : pair.from === key ? -item.cents : 0)
        : entryAccountKey(item) === key ? (item.type === 'income' ? item.cents : -item.cents) : 0;
      deltas.set(item.date, (deltas.get(item.date) || 0) + delta);
    }
    for (const day of [...deltas.keys()].sort().reverse()) {
      balance -= deltas.get(day);
      if (!Number.isSafeInteger(balance)) return null;
      limit = Math.min(limit, balance);
    }
    return Math.max(0, limit);
  }

  function categoryPresets() {
    const list = M.state.data.finance?.categories;
    if (!Array.isArray(list)) return [...defaultCategories];
    const seen = new Set(), result = [];
    for (const item of list) {
      if (typeof item !== 'string') continue;
      const name = item.trim();
      if (!name || name.length > 32 || seen.has(name)) continue;
      seen.add(name); result.push(name);
    }
    return result;
  }
  function categoryOptions(unit) {
    const used = entries().filter((item) => item.currency === unit && item.category).map((item) => item.category.trim()).filter(Boolean);
    return [...new Set([...categoryPresets(), ...used])].sort((x, y) => x.localeCompare(y, 'zh-CN'));
  }
  function saveCategories(list) {
    if (!Array.isArray(M.state.data.finance?.categories)) M.state.data.finance.categories = [];
    M.state.data.finance.categories = list.slice(0, 200);
  }
  function invalidEntryCount() {
    const records = M.state.data.finance?.entries;
    return records && typeof records === 'object' && !Array.isArray(records) ? Object.values(records).filter(entry => !entry || (!entry.deletedAt && !validEntry(entry))).length : 0;
  }
  function invalidLedger() {
    const ledger = M.state.data.finance;
    const accounts = ledger?.accounts;
    const isObject = value => value && typeof value === 'object' && !Array.isArray(value);
    const validBalance = value => value === undefined || (Number.isSafeInteger(value) && value >= 0);
    if (accounts != null && (!isObject(accounts) || Object.entries(accounts).some(([unit, book]) => {
      if (!isObject(book) || !validBalance(book.daily) || !validBalance(book.savings)) return true;
      if (book.buckets === undefined) return false;
      return !Array.isArray(book.buckets) || book.buckets.length !== bucketsOf(unit).length ||
        book.buckets.some(bucket => !validBalance(bucket.opening) || !validBalance(bucket.savings));
    }))) return true;
    return ledger != null && (typeof ledger !== 'object' || Array.isArray(ledger) ||
      (ledger.entries != null && (typeof ledger.entries !== 'object' || Array.isArray(ledger.entries))));
  }
  const formats = new Map();
  function money(value) {
    if (!formats.has(currency)) formats.set(currency, new Intl.NumberFormat('zh-CN', {style:'currency',currency}));
    return formats.get(currency).format(value/100);
  }
  function csvField(value) {
    let text = String(value ?? '');
    if (/^[\s\u0000-\u001f]*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text)) text = "'" + text;
    return `"${text.replace(/"/g, '""')}"`;
  }
  M.financeExportCSV = function (rows) {
    const kind = (item) => {
      if (item.type !== 'transfer') return item.type === 'income' ? '收入' : '支出';
      const pair = transferKeys(item);
      return pair ? `账户转移 ${accountName(item.currency, pair.from)} → ${accountName(item.currency, pair.to)}` : '账户转移';
    };
    // Both times travel with the export: the one the money moved, and the one
    // the line was entered. Reconciliation needs the second to find a mistake.
    const entered = (item) => {
      const stamp = recordedAt(item);
      return stamp ? `${stamp.day} ${stamp.time}` : '';
    };
    return '\ufeff' + [['日期', '发生时间', '记录时间', '类型', '金额', '币种', '分类', '账户', '备注'], ...rows.map(item => [item.date, clockOf(item.time), entered(item), kind(item), (item.cents / 100).toFixed(2), item.currency, item.category || '', item.type === 'transfer' ? '账户间' : accountName(item.currency, entryAccountKey(item)), item.note || ''])].map(row => row.map(csvField).join(',')).join('\r\n');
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
    return `<section class="finance-panel finance-budget"><div class="section-head"><h2>${h(b.month)} 预算${hint('预算只作提醒，不限制记账。按整月已发生的同币种支出计算，账户之间的转移不算支出。')}</h2><span>按整月已发生支出</span></div>${b.invalid ? '<p class="cloud-warning" role="alert">预算格式异常，暂不计算。请先导出备份。</p>' : content}<details><summary>设置预算</summary><form data-finance-budget class="finance-form"><label>分类（留空为总预算）<input name="category" maxlength="32" list="finance-categories" placeholder="例如餐饮"></label><label>金额<input name="amount" inputmode="decimal" placeholder="0.00"></label><div class="finance-form-actions"><button class="btn primary" type="submit">保存预算</button><button class="btn ghost" type="button" data-finance-budget-remove>删除所选预算</button></div></form><p data-finance-budget-error role="status">${b.invalid ? '预算数据格式无法识别，请先导出备份。' : ''}</p></details></section>`;
  }
  function periodRange(route) {
    if (route.period === 'range') return M.customPeriod(route.date, route.end);
    if (route.period === 'all') {
      const dates = entries().filter((item) => item.currency === currency).map((item) => item.date).sort();
      return { start: dates[0] || M.todayISO(), end: dates.at(-1) || M.todayISO() };
    }
    return M.reviewPeriod(route.period, route.anchor);
  }
  // Joint edits can overdraw a source even if the two versions were affordable separately.
  M.financeMergeWarning = function(merged, left, right) {
    if (!merged?.entries) return '';
    const flow = ledger => {
      const byAccount = new Map();
      function add(unit,key,date,value) {
        const id = unit+'|'+key;
        if (!byAccount.has(id)) byAccount.set(id,new Map());
        const days=byAccount.get(id);
        days.set(date,(days.get(date)||0)+value);
      }
      for(const [unit,book] of Object.entries(ledger?.accounts||{})) {
        add(unit,DAILY,'',safeOpening(book?.daily));
        for(const jar of Array.isArray(book?.buckets) ? book.buckets : [{id:DEFAULT_BUCKET, opening:book?.savings}]) {
          if (jar) add(unit,bucketKey(jar.id),'',safeOpening(jar.opening ?? jar.savings));
        }
      }
      for(const item of Object.values(ledger?.entries||{})) {
        if (!item || item.deletedAt || !validEntry(item) || item.date>M.todayISO()) continue;
        const {currency:unit,date,cents}=item;
        if(item.type==='transfer') {
          const pair=transferKeys(item);
          add(unit,pair.from,date,-cents); add(unit,pair.to,date,cents);
        } else add(unit,entryAccountKey(item),date,item.type==='income'?cents:-cents);
      }
      return byAccount;
    };
    const books=[merged,left,right].map(flow);
    for(const id of books[0].keys()) {
      const maps=books.map(book=>book.get(id)||new Map());
      const values=[0,0,0];
      const dates=new Set(maps.flatMap(map=>[...map.keys()]));
      for(const date of [...dates].sort()) {
        maps.forEach((map,i)=>values[i]+=map.get(date)||0);
        if (values[0]<Math.min(0,values[1],values[2])) return `合并会使 ${date||'期初'} 的 ${id.split('|')[0]} 账户出现更大缺口。已暂停，请核对两端流水后再合并。`;
      }
    }
    return '';
  };

  function dailyRounds(unit, list) {
    const today = M.todayISO();
    const rows = list.filter(item=>item.currency===unit && item.date<=today);
    if (!rows.some(item=>item.type==='transfer' && item.startsRound === true)) return [];
    rows.sort((a,b)=>a.date.localeCompare(b.date) || String(a.createdAt||'').localeCompare(String(b.createdAt||'')) || String(a.id).localeCompare(String(b.id)));
    const start = (date,opening) => ({date,opening,closing:opening,income:0,expense:0,saved:0,returned:0});
    let round = start('',dailyOpening(unit));
    const result = [round];
    for (const row of rows) {
      if (row.type !== 'transfer') {
        if (entryAccountKey(row) !== DAILY) continue;
        round[row.type] += row.cents;
        round.closing += row.type === 'income' ? row.cents : -row.cents;
      } else {
        const pair = transferKeys(row);
        if (pair.from === DAILY) {
          round.saved += row.cents;
          round.closing -= row.cents;
          if (row.startsRound === true) {
            round.end = row.date;
            round = start(row.date,round.closing);
            result.push(round);
          }
        } else if (pair.to === DAILY) {
          round.returned += row.cents;
          round.closing += row.cents;
        }
      }
    }
    return result;
  }
  function roundText(round) {
    return `承接 ${money(round.opening)} · 收入 ${money(round.income)} · 支出 ${money(round.expense)} · 存入 ${money(round.saved)} · 转回 ${money(round.returned)} · 期末 ${money(round.closing)}`;
  }
  function roundsPanel(rounds) {
    if (!rounds.length) return '';
    const last = rounds.at(-1);
    return `<details class="review-fold funds-round"><summary>本轮日常资金 · ${h(last.date)} 起　结余 ${h(money(last.closing))}</summary>
      <p>按记账日期分轮，同一天按创建先后分界。存入后剩下的钱会带进下一轮。这里只算日常账户，时间范围筛选不影响轮次。</p>
      ${rounds.map((row,i)=>`<article><strong>第 ${i+1} 轮 · ${h(row.date||'期初')} 至 ${h(row.end||'今天')}</strong><p>${h(roundText(row))}</p></article>`).reverse().join('')}</details>`;
  }
  function spendingChanges(now, before) {
    const groups = new Map();
    for (const [i,rows] of [before,now].entries()) {
      for(const item of rows) {
        if(item.type !== 'expense') continue;
        const group = groups.get(item.category) || {name:item.category,amount:[0,0],count:[0,0]};
        group.amount[i]+=item.cents;
        group.count[i]++;
        groups.set(item.category,group);
      }
    }
    const changes = [...groups.values()].sort((a,b)=>Math.abs(b.amount[1]-b.amount[0])-Math.abs(a.amount[1]-a.amount[0]));
    return changes.slice(0,6).map(group=>{
      const values = group.amount.map((amount,i)=>group.count[i] ? `${money(amount)}（${group.count[i]}笔，笔均${money(Math.round(amount/group.count[i]))}）` : '无记录');
      return `${group.name}：前段${values[0]}，本段${values[1]}`;
    });
  }
  function summarize(route) {
    const range = periodRange(route);
    const all = entries();
    const rows = all.filter((entry) => entry.currency === currency && entry.date >= range.start && entry.date <= range.end)
      .sort((x, y) => y.date.localeCompare(x.date) || String(y.createdAt).localeCompare(String(x.createdAt)));
    const today = M.todayISO();
    const occurred = rows.filter((item) => item.date <= today && item.type !== 'transfer');
    const transfers = rows.filter((item) => item.type === 'transfer' && item.date <= today);
    const expenses = occurred.filter((item) => item.type === 'expense');
    const incomes = occurred.filter((item) => item.type === 'income');
    const income = incomes.reduce((sum, item) => sum + item.cents, 0);
    const expense = expenses.reduce((sum, item) => sum + item.cents, 0);
    const medianOf = (list) => {
      const sorted = list.slice().sort((x, y) => x - y);
      const middle = Math.floor(sorted.length / 2);
      return sorted.length ? (sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2) : null;
    };
    const median = medianOf(expenses.map((item) => item.cents));
    const incomeMedian = medianOf(incomes.map((item) => item.cents));
    const span = M.diffDays(range.start, range.end) + 1;
    const bucketOf = (date) => span > 730 ? date.slice(0, 4) : span > 90 ? date.slice(0, 7) : date;
    const categories = new Map();
    const timeline = new Map();
    for (const item of expenses) {
      categories.set(item.category, (categories.get(item.category) || 0) + item.cents);
      timeline.set(bucketOf(item.date), (timeline.get(bucketOf(item.date)) || 0) + item.cents);
    }
    // Income gets exactly the same treatment, because "钱从哪来" is as much a
    // part of the ledger as "钱花到哪去".
    const incomeCategories = new Map();
    const incomeTimeline = new Map();
    for (const item of incomes) {
      incomeCategories.set(item.category, (incomeCategories.get(item.category) || 0) + item.cents);
      incomeTimeline.set(bucketOf(item.date), (incomeTimeline.get(bucketOf(item.date)) || 0) + item.cents);
    }
    const previous = route.period === 'all' ? null : route.period === 'range'
      ? { start: range.previous, end: range.previousEnd }
      : M.reviewPeriod(route.period, range.previous);
    const observedEnd = range.end < today ? range.end : M.addDays(today, -1);
    const canCompare = Boolean(previous) && observedEnd >= range.start;
    const comparisonDays = canCompare ? Math.min(M.diffDays(range.start, observedEnd) + 1, M.diffDays(previous.start, previous.end) + 1) : 0;
    const comparisonEnd = comparisonDays ? M.addDays(range.start, comparisonDays - 1) : observedEnd;
    const previousEnd = comparisonDays ? M.addDays(previous.start, comparisonDays - 1) : previous?.end;
    const currentComparable = canCompare ? occurred.filter((item) => item.date <= comparisonEnd) : [];
    const previousRows = canCompare ? all.filter((item) => item.type !== 'transfer' && item.currency === currency && item.date >= previous.start && item.date <= previousEnd) : [];
    const sumOf = (list, kind) => list.filter((item) => item.type === kind).reduce((sum, item) => sum + item.cents, 0);
    const currentExpense = sumOf(currentComparable, 'expense');
    const previousExpense = sumOf(previousRows, 'expense');
    const currentIncome = sumOf(currentComparable, 'income');
    const previousIncome = sumOf(previousRows, 'income');
    const rounds = dailyRounds(currency, all);
    const changes = previousRows.length && currentComparable.length ? spendingChanges(currentComparable,previousRows) : [];
    const coverage = [previousRows,currentComparable].map(items=>new Set(items.map(x=>x.date)).size);
    return { range, rows, rounds, changes, coverage, comparisonDays, occurredCount: occurred.length, income, expense, median, incomeMedian, incomeCount: incomes.length, expenseCount: expenses.length, transferCount: transfers.length, transferred: transfers.reduce((sum, item) => sum + item.cents, 0), futureCount: rows.filter((item) => item.date > today).length, categories: [...categories].sort((x, y) => y[1] - x[1]), timeline: [...timeline].sort((x, y) => x[0].localeCompare(y[0])), incomeCategories: [...incomeCategories].sort((x, y) => y[1] - x[1]), incomeTimeline: [...incomeTimeline].sort((x, y) => x[0].localeCompare(y[0])), activeDays: new Set(occurred.map((item) => item.date)).size, comparison: { canCompare, start: range.start, end: comparisonEnd, previousStart: previous?.start, previousEnd, currentCount: currentComparable.length, previousCount: previousRows.length, currentExpense, previousExpense, currentIncome, previousIncome } };
  }
  function chartRows(items, total, max = Math.max(...items.map((item) => item[1]), 1), selectable = false) {
    return items.map(([name, cents], index) => `<div class="finance-chart-row">${selectable ? `<button type="button" class="text-btn finance-chart-category" data-finance-category="${a(name)}" aria-label="查看${a(name)}的流水"><i class="finance-chart-dot" style="background:var(--chart-${(index % 8) + 1})"></i>${h(name)}</button>` : `<span><i class="finance-chart-dot" style="background:var(--chart-${(index % 8) + 1})"></i>${h(name)}</span>`}<i class="finance-chart-track"><b style="width:${Math.max(0, Math.min(100, cents / max * 100))}%;background:var(--chart-${(index % 8) + 1})"></b></i><strong>${h(money(cents))}</strong>${total ? `<small>${(100 * cents / total).toFixed(1)}%</small>` : ''}</div>`).join('');
  }
  // A ring for the category mix. Small slices are folded into 其他 so the ring
  // stays readable and the legend never turns into a wall of text. Every real
  // slice is a button that filters the flow for that category.
  function donutChart(categories, total, centerLabel = '已记支出', ariaLabel = '支出分类占比') {
    if (!total) return '';
    const top = categories.slice(0, 6);
    const rest = categories.slice(6).reduce((sum, item) => sum + item[1], 0);
    const slices = rest ? [...top, ['其他', rest, true]] : top.map(([name, cents]) => [name, cents, false]);
    let cursor = 0;
    const stops = slices.map(([name, cents], index) => {
      const from = cursor / total * 100;
      cursor += cents;
      const to = cursor / total * 100;
      return `var(--chart-${(index % 8) + 1}) ${from.toFixed(2)}% ${to.toFixed(2)}%`;
    });
    if (cursor < total) stops.push(`var(--paper-3) ${(cursor / total * 100).toFixed(2)}% 100%`);
    const legend = slices.map(([name, cents, synthetic], index) => `<li>${synthetic
      ? `<span><i style="background:var(--chart-${(index % 8) + 1})"></i>${h(name)}</span>`
      : `<button type="button" class="text-btn" data-finance-category="${a(name)}"><i style="background:var(--chart-${(index % 8) + 1})"></i>${h(name)}</button>`}<b>${(100 * cents / total).toFixed(1)}%</b><small>${h(money(cents))}</small></li>`).join('');
    return `<div class="finance-donut-wrap"><div class="finance-donut" style="background:conic-gradient(${stops.join(',')})" role="img" aria-label="${a(ariaLabel)}"><span><b>${h(money(total))}</b><small>${h(centerLabel)}</small></span></div><ul class="finance-donut-legend">${legend}</ul></div>`;
  }
  function compactMoney(cents) {
    const value = cents / 100;
    if (value >= 10000) return '¥' + (value / 10000).toFixed(value >= 100000 ? 0 : 1) + '万';
    if (value >= 1000) return '¥' + Math.round(value).toLocaleString('zh-CN');
    if (Number.isInteger(value)) return '¥' + value;
    return '¥' + value.toFixed(1);
  }
  // Bars for the spending rhythm. Each bar links to the period it belongs to, so
  // a spike is one click away from the entries behind it. Labels thin out on long
  // ranges so the axis never becomes an unreadable smear on a phone.
  function trendChart(items, emptyText, hrefOf, noun = '支出') {
    if (!items.length) return `<p class="finance-empty">${h(emptyText)}</p>`;
    const max = Math.max(...items.map((item) => item[1]), 1);
    const step = Math.max(1, Math.ceil(items.length / 12));
    const dense = items.length > 16;
    const bars = items.map(([label, cents], index) => {
      const height = Math.max(2, cents / max * 100);
      const showLabel = index % step === 0 || index === items.length - 1;
      return `<a class="finance-trend-bar" href="${a(hrefOf(label))}" title="${a(`${label} ${money(cents)}`)}" aria-label="${a(`${label} ${noun} ${money(cents)}，点击查看`)}"><span class="finance-trend-value${dense ? ' is-hidden' : ''}">${h(compactMoney(cents))}</span><i style="height:${height.toFixed(1)}%"></i><small>${showLabel ? h(label.length > 5 ? label.slice(5) : label) : ''}</small></a>`;
    }).join('');
    return `<div class="finance-trend" aria-label="${a(noun)}节奏，点柱子查看对应日期的流水">${bars}</div>`;
  }
  function context(route, stats) {
    const comparison = stats.comparison;
    const budget = budgetSummary(route);
    const book = balances(currency);
    return [
      `财务账本周期：${route.period}，${stats.range.start} 至 ${stats.range.end}；币种 ${currency}。`,
      stats.occurredCount ? `收入 ${money(stats.income)}，支出 ${money(stats.expense)}，净收支 ${money(stats.income - stats.expense)}；共 ${stats.occurredCount} 笔，${stats.activeDays} 天有记录。` : '该周期尚无账本记录，无法计算收支或判断消费情况。',
      `单笔支出中位数：${stats.median === null ? '没有支出记录' : money(stats.median)}，样本 ${stats.expenseCount} 笔；单笔收入中位数：${stats.incomeMedian === null ? '没有收入记录' : money(stats.incomeMedian)}，样本 ${stats.incomeCount} 笔。`,
      `支出分类：${stats.categories.slice(0, 20).map(([name, value]) => `${name} ${money(value)}（${(value / stats.expense * 100).toFixed(1)}%）`).join('；') || '没有支出记录'}${stats.categories.length > 20 ? `；另有 ${stats.categories.length - 20} 个分类` : ''}。`,
      `收入来源：${stats.incomeCategories.slice(0, 20).map(([name, value]) => `${name} ${money(value)}（${(value / stats.income * 100).toFixed(1)}%）`).join('；') || '没有收入记录'}${stats.incomeCategories.length > 20 ? `；另有 ${stats.incomeCategories.length - 20} 个分类` : ''}。`,
      `支出时间分布：${stats.timeline.map(([date, value]) => `${date} ${money(value)}`).join('；') || '没有支出记录'}。`,
      `收入时间分布：${stats.incomeTimeline.map(([date, value]) => `${date} ${money(value)}`).join('；') || '没有收入记录'}。`,
      comparison.canCompare && comparison.currentCount && comparison.previousCount ? `可比记录：${comparison.start} 至 ${comparison.end} 支出 ${money(comparison.currentExpense)}、收入 ${money(comparison.currentIncome)}；${comparison.previousStart} 至 ${comparison.previousEnd} 支出 ${money(comparison.previousExpense)}、收入 ${money(comparison.previousIncome)}。` : '没有足够的两周期记录进行比较。',
      comparison.currentCount && comparison.previousCount ? `等长对比各 ${stats.comparisonDays} 天，有收支的日期前段 ${stats.coverage[0]} 天、本段 ${stats.coverage[1]} 天。按已记支出金额差的绝对值排序，最多六类。缺失不视为零。${stats.changes.join('；')}` : '',
      stats.rounds.length ? `当前日常资金轮次（独立于筛选周期，按日期和创建顺序分轮）：${stats.rounds.at(-1).date} 至今天，${roundText(stats.rounds.at(-1))}。` : '',
      !budget.invalid && (budget.total || budget.categories.length) ? `${budget.month} 月预算（按整月已发生支出）：${budget.total ? `总预算 ${money(budget.total)}、已记支出 ${money(budget.spent)}；` : ''}${budget.categories.map(item => `${item.name}预算 ${money(item.cents)}、已记支出 ${money(item.spent)}`).join('；')}。` : '',
      `账户余额（截至今天，各币种分开）：日常可用 ${money(book.daily)}；${book.list.length ? book.list.map((bucket) => `${bucket.name} ${money(bucket.balance)}`).join('、') : '还没有储蓄账户'}；储蓄合计 ${money(book.savingsTotal)}，两边合计 ${money(book.total)}。本周期有 ${stats.transferCount} 笔账户转移，共 ${money(stats.transferred)}，不计入收支。`,
      stats.futureCount ? `其中 ${stats.futureCount} 笔日期尚未来到，请勿表述为已经发生。` : '',
      '仅反映手动记录的流水，缺失日期不代表没有消费；收入减支出仅为已记录净收支，不是真实余额。'
    ].join('\n');
  }
  M.views.finance = function (route) {
    syncFilterScope();
    pageRows = null;
    rowLimit = 60;
    if (invalidLedger()) return M.views._helpers.shell('<section class="finance-page"><header class="finance-head"><div><h1>账本暂时无法显示</h1><p>账本数据格式无法识别，原始内容仍然保留。请先在设置中导出完整备份，再进行恢复。</p></div></header><p class="cloud-warning" role="alert">为避免覆盖已有记录，暂时不能修改账本。</p><button class="btn ghost" data-action="open-settings" data-section="storage">前往设置与备份</button></section>', route);
    const stats = summarize(route);
    const saved = editing && entries().find((entry) => entry.id === editing);
    const selected = saved || { date: route.anchor, type: 'expense', currency, account: 'daily', category: '', note: '', time: '', cents: null };
    // One switch drives the ring, the rhythm and the category drill-down, so
    // income is analysed with exactly the same vocabulary as spending.
    const mode = analysisMode === 'income' ? 'income' : 'expense';
    const shownCategories = mode === 'income' ? stats.incomeCategories : stats.categories;
    const shownTimeline = mode === 'income' ? stats.incomeTimeline : stats.timeline;
    const shownTotal = mode === 'income' ? stats.income : stats.expense;
    const categoryMax = Math.max(1, ...shownCategories.map((item) => item[1]));
    const bars = chartRows(shownCategories.slice(0, 8), shownTotal, categoryMax, true) + (shownCategories.length > 8 ? `<details><summary>查看其他 ${shownCategories.length - 8} 个分类</summary>${chartRows(shownCategories.slice(8), shownTotal, categoryMax, true)}</details>` : '');
    const comparison = stats.comparison;
    const comparisonReady = comparison.canCompare && comparison.currentCount && comparison.previousCount;
    const changeText = (current, previous, noun) => previous
      ? `变化 ${((current - previous) / previous * 100).toFixed(1)}%`
      : `上一周期无已记${noun}，暂不计算百分比`;
    const comparisonText = comparisonReady
      ? `${comparison.start} 至 ${comparison.end} 的已记支出 ${money(comparison.currentExpense)}（${changeText(comparison.currentExpense, comparison.previousExpense, '支出')}）；已记收入 ${money(comparison.currentIncome)}（${changeText(comparison.currentIncome, comparison.previousIncome, '收入')}）。对比区间 ${comparison.previousStart} 至 ${comparison.previousEnd}：支出 ${money(comparison.previousExpense)}、收入 ${money(comparison.previousIncome)}。`
      : route.period === 'all' ? '全部记录没有前一个比较周期，可选择时间段后比较。' : '两个比较范围均有记录后显示变化。';
    const comparisonBars = comparisonReady ? `${chartRows([[`支出 · 本期 ${comparison.start} — ${comparison.end}`, comparison.currentExpense], [`支出 · 前期 ${comparison.previousStart} — ${comparison.previousEnd}`, comparison.previousExpense]], 0)}${comparison.currentIncome || comparison.previousIncome ? chartRows([[`收入 · 本期 ${comparison.start} — ${comparison.end}`, comparison.currentIncome], [`收入 · 前期 ${comparison.previousStart} — ${comparison.previousEnd}`, comparison.previousIncome]], 0) : ''}` : '';
    const renderRow = (item) => {
      const moved = item.type === 'transfer';
      const pair = moved ? transferKeys(item) : null;
      const title = moved ? (pair ? `${accountName(item.currency, pair.from)} → ${accountName(item.currency, pair.to)}` : '账户转移') : item.category;
      const account = moved ? '' : accountName(item.currency, entryAccountKey(item)) === '日常可用' ? '' : ' · ' + accountName(item.currency, entryAccountKey(item));
      const sign = moved ? (pair && pair.to !== DAILY ? '→' : '←') : item.type === 'income' ? '+' : '−';
      const cls = moved ? 'finance-moved' : item.type === 'income' ? 'finance-income' : '';
      return `<div class="finance-row${moved ? ' finance-row-transfer' : ''}" data-finance-record data-record-type="${a(item.type)}" data-record-category="${a(item.category || '')}" data-record-search="${a([title, item.category || '', item.note || '', item.date, stampLabel(item)].join(' ').toLocaleLowerCase())}"><div><strong>${h(title)}</strong><small title="${a(recordedAt(item) ? '记于 ' + recordedAt(item).day + ' ' + recordedAt(item).time : '')}">${h(stampLabel(item))}${h(account)}${item.startsRound ? ' · 新一轮起点' : ''}${item.date > M.todayISO() ? ' · 未来日期' : ''}${item.note ? ' · ' + h(item.note) : ''}</small></div><b class="${cls}">${sign}${h(money(item.cents))}</b>${moved ? '' : `<button type="button" class="text-btn" data-finance-edit="${a(item.id)}">编辑</button>`}<button type="button" class="text-btn" data-finance-delete="${a(item.id)}">删除</button></div>`;
    };
    const byDate = new Map();
    for (const item of stats.rows) {
      if (!byDate.has(item.date)) byDate.set(item.date, []);
      byDate.get(item.date).push(item);
    }
    const renderDay = ([date, items], displayItems = items) => {
      const income = items.filter(item => item.type === 'income').reduce((sum, item) => sum + item.cents, 0);
      const expense = items.filter(item => item.type === 'expense').reduce((sum, item) => sum + item.cents, 0);
      const label = date > M.todayISO() ? '未来记录' : '当天全部流水';
      return `<section class="finance-day" data-finance-day><div class="finance-day-heading"><strong>${h(date)}</strong><small>${label} · 收入 ${h(money(income))} · 支出 ${h(money(expense))}</small></div>${displayItems.map(renderRow).join('')}</section>`;
    };
    if (stats.rows.length > 60) {
      const index = stats.rows.map(item=>{
        const pair = item.type === 'transfer' && transferKeys(item);
        const names = pair ? [accountName(currency,pair.from),accountName(currency,pair.to)] : [accountName(currency,entryAccountKey(item))];
        return {item, search:[...names,item.date,item.category,item.note,stampLabel(item)].join(' ').toLocaleLowerCase()};
      });
      pageRows = () => {
        const query = filters.query.trim().toLocaleLowerCase();
        const page = new Map();
        let total = 0;
        for(const {item,search} of index) {
          if (filters.type!=='all' && filters.type!==item.type || filters.category && filters.category!==item.category || query && !search.includes(query)) continue;
          if (++total>rowLimit) continue;
          if (!page.has(item.date)) page.set(item.date,[]);
          page.get(item.date).push(item);
        }
        return {total, size:index.length,html:[...page].map(([day,items])=>renderDay([day,byDate.get(day)],items)).join('')};
      };
    }
    const rows = pageRows ? pageRows().html : [...byDate].map(group=>renderDay(group)).join('');
    const span = M.diffDays(stats.range.start, stats.range.end) + 1;
    const bucketLabel = span > 730 ? '按年' : span > 90 ? '按月' : mode === 'income' ? '按有收入记录的日期' : '按有支出记录的日期';
    const navigation = route.period === 'range'
      ? `<form class="range-form" data-finance-range-form><label>开始日期<input type="date" name="start" required value="${a(stats.range.start)}"></label><label>结束日期<input type="date" name="end" required value="${a(stats.range.end)}"></label><button type="submit" class="btn primary small">查看账本</button><p data-finance-range-error role="status"></p></form>`
      : route.period === 'all' ? `<p class="finance-stat">全部记录 · ${h(stats.range.start)} 至 ${h(stats.range.end)}</p>`
      : `<div class="finance-period"><a class="text-btn" href="#/finance/${route.period}/${stats.range.previous}">← 上一${labels[route.period]}</a><strong>${h(stats.range.start)}${stats.range.end === stats.range.start ? '' : ' — ' + h(stats.range.end)}</strong><a class="text-btn" href="#/finance/${route.period}/${stats.range.next}">下一${labels[route.period]} →</a><label>选择日期 <input type="date" data-finance-date value="${a(route.anchor)}"></label></div>`;
    const cacheKey = currentKey(route, stats);
    const leader = shownCategories[0];
    const noun = mode === 'income' ? '收入' : '支出';
    const leaderText = leader ? `${leader[0]} · ${money(leader[1])}，占已记${noun}的 ${(100 * leader[1] / shownTotal).toFixed(1)}%` : '';
    const questions = [
      leader ? ['看看最大分类', `${leader[0]}这类${noun}在本期占多少？有哪些需要我补充的信息？`] : ['怎么开始记', '帮我选一个容易坚持的记账方法。'],
      comparisonReady ? ['两期有何不同', '请按相同天数比较两期收支，把记录覆盖不足的地方也告诉我。'] : ['核对记录', '这段时间的记录能说明什么，还有什么暂时看不出来？'],
      ['聊聊储蓄', '帮我梳理日常可用和储蓄之间的变化，别把转账计入收支。']
    ];
    const cached = analysis.get(cacheKey);
    const book = balances(currency);
    const presets = categoryPresets();
    const categoryNames = categoryOptions(currency);
    const ring = donutChart(shownCategories, shownTotal, mode === 'income' ? '已记收入' : '已记支出', mode === 'income' ? '收入来源占比' : '支出分类占比');
    const bucketHref = (label) => label.length === 4 ? `#/finance/year/${label}-01-01` : label.length === 7 ? `#/finance/month/${label}-01` : `#/finance/day/${label}`;
    const trend = trendChart(shownTimeline, mode === 'income' ? '当前周期还没有收入。' : '当前周期还没有支出。', bucketHref, mode === 'income' ? '收入' : '支出');
    const accountRows = entries().filter((item) => item.currency === currency && (item.type === 'transfer' || entryAccountKey(item) !== DAILY))
      .sort((x, y) => y.date.localeCompare(x.date) || String(y.createdAt).localeCompare(String(x.createdAt))).slice(0, 12);
    const accountChoices = [{ key: DAILY, name: '日常可用', balance: book.daily }].concat(book.list.map((bucket) => ({ key: bucketKey(bucket.id), name: bucket.name, balance: bucket.balance })));
    const accountOptionsHtml = (selectedKey) => accountChoices.map((item) => `<option value="${a(item.key)}"${item.key === selectedKey ? ' selected' : ''}>${h(item.name)} · ${h(money(item.balance))}</option>`).join('');
    const content = `<section class="finance-page">
      <header class="finance-head"><div><p class="review-kicker">MORROW · 账本</p><h1>我的账本</h1><p>余额截至今天，收支按所选周期统计</p></div>
        <div class="finance-head-tools"><a class="btn ghost small" href="quick.html" target="_blank" rel="noopener">快速记账</a><label>查看币种 <select data-finance-currency>${currencies.map((c) => `<option ${currency === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label></div></header>
      ${invalidEntryCount() ? `<p class="cloud-warning" role="alert">${invalidEntryCount()} 笔记录的格式无法识别，未计入统计；原始数据仍保留，请先导出完整备份。</p>` : ''}
      <div data-mobile-group="finance" data-mobile-default="overview">
      ${M.views._helpers.mobileSectionNav([['overview', '总览'], ['entry', '记账'], ['records', '流水'], ['accounts', '账户'], ['partner', '伙伴']])}
      <div data-mobile-panel="overview records partner">
      <nav class="review-tabs" aria-label="账本周期">${Object.entries(labels).map(([key, label]) => `<a href="#/finance/${key}/${route.anchor}" ${route.period === key ? 'aria-current="page"' : ''}>${label}回顾</a>`).join('')}</nav>
      <div class="range-shortcuts"><a href="#/finance/range/${stats.range.start}/${stats.range.end}" ${route.period === 'range' ? 'aria-current="page"' : ''}>自选时间段</a><a href="#/finance/all" ${route.period === 'all' ? 'aria-current="page"' : ''}>全部流水</a></div>
      ${navigation}</div>
      <div data-mobile-panel="overview">
      <div class="finance-accounts-cards">
        <article class="finance-account-card"><span>日常可用</span><strong>${h(money(book.daily))}</strong><small>含转账 · 起始 ${h(money(book.opening.daily))}</small></article>
        ${book.list.map((bucket) => `<article class="finance-account-card savings${bucket.orphan ? ' is-orphan' : ''}"><span>${h(bucket.name)}</span><strong>${h(money(bucket.balance))}</strong><small>起始 ${h(money(bucket.opening))}${bucket.orphan ? ' · 账户已不在列表里' : ''}</small></article>`).join('')}
        <article class="finance-account-card total"><span>合计</span><strong>${h(money(book.total))}</strong><small>储蓄合计 ${h(money(book.savingsTotal))} · 本期收支 ${h(money(stats.income))} / ${h(money(stats.expense))}</small></article>
        <button type="button" class="finance-account-card is-add" data-finance-goto-accounts><span>＋</span><strong>新建储蓄账户</strong><small>给不同的目标分开存钱</small></button>
      </div>
      ${roundsPanel(stats.rounds)}
      ${book.list.length ? `<details class="review-fold transfer-fold"><summary>存入储蓄或转回日常</summary>
      <form class="finance-transfer" data-finance-transfer>
        <label>从<select name="from">${accountOptionsHtml(DAILY)}</select></label>
        <label>到<select name="to">${accountOptionsHtml(accountChoices[1] ? accountChoices[1].key : DAILY)}</select></label>
        <label>金额<input name="amount" inputmode="decimal" placeholder="0.00" required></label>
        <label>转账日期<input type="date" required name="date" value="${a(M.todayISO())}" max="${a(M.todayISO())}"></label>
        <label>备注<input name="note" maxlength="60" placeholder="选填"></label>
        <button class="btn ghost small" type="button" data-transfer-all>全部可转</button>
        <button class="btn primary small" type="submit">记录转账</button>
        <label class="round-opt"><input type="checkbox" name="startsRound" value="yes">存入后开始新一轮日常收支</label>
        <small>剩余日常资金会自动带入新一轮。同一天按记入顺序分界。只记账，不会实际划款。补记时按所选日到今天的最低日终余额核对。</small>
        <p role="status" data-finance-transfer-error></p>
      </form></details>` : ''}
      <div class="finance-metrics"><div><span>已记支出</span><strong>${stats.occurredCount ? h(money(stats.expense)) : '—'}</strong></div><div><span>已记收入</span><strong>${stats.occurredCount ? h(money(stats.income)) : '—'}</strong></div><div><span>已记净收支</span><strong>${stats.occurredCount ? h(money(stats.income - stats.expense)) : '—'}</strong></div><div><span>已发生记录</span><strong>${stats.occurredCount} 笔</strong><small>${stats.activeDays} 天有记录</small></div></div>
      ${stats.futureCount ? `<p class="finance-stat">其中 ${stats.futureCount} 笔属于未来日期，未计入已发生收支统计。</p>` : ''}
      ${stats.transferCount ? `<p class="finance-stat">另有 ${stats.transferCount} 笔账户转账，共 ${h(money(stats.transferred))}，只改变钱放在哪，不计入收入或支出。</p>` : ''}
      ${budgetPanel(route)}
      <div class="finance-mode" role="group" aria-label="分析口径">
        <button type="button" data-finance-mode="expense" aria-pressed="${mode === 'expense'}">看支出</button>
        <button type="button" data-finance-mode="income" aria-pressed="${mode === 'income'}">看收入</button>
        <span>${mode === 'income' ? `收入 ${h(money(stats.income))} · ${stats.incomeCount} 笔` : `支出 ${h(money(stats.expense))} · ${stats.expenseCount} 笔`}</span>
      </div>
      ${leader ? `<div class="review-glance"><div><strong>本期最大${noun}分类</strong><p>${h(leaderText)}</p></div><button class="text-btn" data-finance-category="${a(leader[0])}">看流水 →</button></div>` : ''}
      <div class="finance-grid"><section class="finance-panel"><h2>${mode === 'income' ? '收入来源' : '支出分类'}</h2><p>${mode === 'income' ? '占已记录收入的比例' : '占已记录支出的比例'}</p>${ring || `<p class="finance-empty">当前周期还没有${mode === 'income' ? '收入' : '支出'}。</p>`}${bars ? `<details class="finance-chart-details"><summary>按分类看金额</summary>${bars}</details>` : ''}</section><section class="finance-panel"><h2>${mode === 'income' ? '收入节奏' : '支出节奏'}</h2><p>${bucketLabel}汇总</p>${trend}</section></div>
      <div class="finance-stat">单笔支出中位数 ${stats.median === null ? '暂无数据' : h(money(stats.median))}（${stats.expenseCount} 笔） · 单笔收入中位数 ${stats.incomeMedian === null ? '暂无数据' : h(money(stats.incomeMedian))}（${stats.incomeCount} 笔）${hint('中位数只统计本周期有记录的条目。未记录的日期不能视为零，样本少时波动较大。')}</div>
      <section class="finance-panel"><div class="section-head"><h2>周期比较${hint('与相邻周期等长的日期比较；今天尚未结束，不纳入比较。收入与支出分别比较，记录不完整会影响结果。')}</h2></div>${comparisonBars}<p>${h(comparisonText)}</p>${stats.changes.length ? `<details class="finance-context"><summary>哪些支出变了 · 对比笔数和笔均金额</summary><p>各 ${stats.comparisonDays} 天，前段 ${stats.coverage[0]} 天、本段 ${stats.coverage[1]} 天有收支。仅列金额差最大的六类，缺记录不等于零。</p>${stats.changes.map(line=>`<p>${h(line)}</p>`).join('')}</details>` : ''}</section></div>
      <section class="finance-panel" data-mobile-panel="entry"><h2>${saved ? '编辑一笔' : '记一笔'}</h2>${invalidLedger() ? '<p class="cloud-warning">账本数据格式无法识别，请先导出完整备份。</p>' : ''}<form data-finance-form class="finance-form">
        <label>收支<select name="type"><option value="expense" ${selected.type === 'expense' ? 'selected' : ''}>支出</option><option value="income" ${selected.type === 'income' ? 'selected' : ''}>收入</option></select></label>
        <label>账户<select name="account">${accountOptionsHtml(entryAccountKey(selected))}</select></label>
        <label>金额<input name="amount" type="text" inputmode="decimal" required placeholder="0.00" value="${selected.cents ? a((selected.cents / 100).toFixed(2)) : ''}"></label>
        <label>币种<select name="currency">${currencies.map((c) => `<option ${selected.currency === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
        <label>日期<input name="date" type="date" required value="${a(selected.date)}"></label>
        <label>时间<input name="time" type="time" step="1" value="${a(selected.time || '')}" aria-label="这笔发生的具体时间，选填，可精确到秒"></label>
        <label>备注<input name="note" maxlength="120" placeholder="选填" value="${a(selected.note)}"></label>
        <div class="finance-field-wide"><span class="finance-field-label">分类</span><input name="category" required maxlength="32" list="finance-categories" placeholder="点下面的分类，或直接输入新分类" value="${a(selected.category)}"><div class="finance-chip-row">${categoryNames.map(name => `<button type="button" class="finance-chip${selected.category === name ? ' is-active' : ''}" data-finance-pick="${a(name)}">${h(name)}</button>`).join('')}</div></div>
        <datalist id="finance-categories">${categoryNames.map(name => `<option value="${a(name)}"></option>`).join('')}</datalist>
        <div class="finance-form-actions"><button class="btn primary" type="submit">${saved ? '保存修改' : '保存记录'}</button>${saved ? '<button type="button" class="btn ghost" data-finance-cancel>取消编辑</button>' : ''}</div>
      </form><p role="status" data-finance-form-error></p>
      <details class="finance-category-manager"><summary>分类管理 · ${presets.length} 个预设${hint('新分类保存时会自动加入预设，下次直接点选。改名或删除只影响提示和这个列表，不会改动已经记下的流水。')}</summary>
        <form data-finance-category-form class="finance-form"><label>新分类<input name="name" maxlength="32" required placeholder="例如 咖啡"></label><button class="btn primary small" type="submit">添加</button></form>
        <ul class="finance-category-list">${presets.length ? presets.map((name) => `<li><span>${h(name)}</span><button type="button" class="text-btn" data-finance-category-rename="${a(name)}">改名</button><button type="button" class="text-btn" data-finance-category-delete="${a(name)}">删除</button></li>`).join('') : '<li class="finance-empty">还没有预设分类。</li>'}</ul>
      </details></section>
      <section class="finance-panel finance-accounts" data-mobile-panel="accounts"><h2>账户${hint('日常可用装日常收支；储蓄账户可以有多个，给不同的目标分开存钱。它们之间可以互相转移，也能各自记收支。只是账面，不会真的转账。')}</h2>
        <div class="finance-accounts-balances"><div><span>日常可用</span><strong>${h(money(book.daily))}</strong><small>起始 ${h(money(book.opening.daily))}</small></div>${book.list.map((bucket) => `<div${bucket.orphan ? ' class="is-orphan"' : ''}><span>${h(bucket.name)}</span><strong>${h(money(bucket.balance))}</strong><small>起始 ${h(money(bucket.opening))}${bucket.orphan ? ' · 不在列表里' : ''}</small></div>`).join('')}<div><span>合计</span><strong>${h(money(book.total))}</strong></div></div>
        <form data-finance-opening class="finance-form"><label>日常可用 起始（${h(currency)}）<input name="open:daily" inputmode="decimal" value="${a((book.opening.daily / 100).toFixed(2))}"></label><button class="btn primary small" type="submit">保存日常起始</button></form><p role="status" data-finance-opening-error></p>
        <div class="finance-stat">起始余额是开始记账那天你实际持有的钱；之后的变化都由流水算出，不会被悄悄改写。${hint('改起始余额会整体平移这个账户的余额，不会改动任何一条流水。')}</div>
        <h3 class="finance-subhead">储蓄账户 · ${book.list.length} 个</h3>
        <ul class="finance-bucket-list">${book.list.length ? book.list.map((bucket) => `<li>${bucket.orphan
          ? `<span>${h(bucket.name)}</span><b>${h(money(bucket.balance))}</b><small>账户已不在列表里，但仍有流水引用它</small>`
          : `<form class="finance-bucket-edit" data-finance-bucket-edit="${a(bucket.id)}"><label>名称<input name="name" maxlength="16" required value="${a(bucket.name)}" aria-label="账户名称"></label><label>起始<input name="opening" inputmode="decimal" value="${a((bucket.opening / 100).toFixed(2))}" aria-label="起始余额"></label><b>${h(money(bucket.balance))}</b><button class="btn ghost small" type="submit">保存</button><button type="button" class="text-btn" data-finance-bucket-delete="${a(bucket.id)}">删除</button></form>`}</li>`).join('') : '<li class="finance-empty">还没有储蓄账户，下面可以开一个。</li>'}</ul>
        <form data-finance-bucket-add class="finance-form"><label>新储蓄账户名称<input name="name" maxlength="16" required placeholder="例如 旅行基金"></label><label>起始余额<input name="opening" inputmode="decimal" placeholder="0.00"></label><button class="btn primary small" type="submit">开一个账户</button></form><p role="status" data-finance-bucket-error></p>
        <h3 class="finance-subhead">账户流水</h3>
        <ul class="finance-account-list">${accountRows.map((item) => {
          const pair = item.type === 'transfer' ? transferKeys(item) : null;
          const detail = pair ? `${accountName(item.currency, pair.from)} → ${accountName(item.currency, pair.to)}` : `${accountName(item.currency, entryAccountKey(item))} ${item.type === 'income' ? '收入' : '支出'} · ${item.category}`;
          return `<li><span>${h(stampLabel(item))} · ${h(detail)}</span><b class="${item.type === 'transfer' ? 'finance-moved' : item.type === 'income' ? 'finance-income' : ''}">${h(money(item.cents))}</b><button type="button" class="text-btn" data-finance-delete="${a(item.id)}">删除</button></li>`;
        }).join('') || '<li class="finance-empty">还没有转账或储蓄收支。</li>'}</ul>
      </section>
      <section class="finance-panel" data-mobile-panel="records"><div class="section-head"><h2>流水</h2><button type="button" class="text-btn" data-finance-export ${stats.rows.length ? '' : 'disabled'}>导出当前范围</button></div><div class="finance-filters"><label>类型<select data-finance-filter-type><option value="all" ${filters.type === 'all' ? 'selected' : ''}>全部</option><option value="expense" ${filters.type === 'expense' ? 'selected' : ''}>支出</option><option value="income" ${filters.type === 'income' ? 'selected' : ''}>收入</option><option value="transfer" ${filters.type === 'transfer' ? 'selected' : ''}>转账</option></select></label><label>查找<input type="search" data-finance-filter-query value="${a(filters.query)}" placeholder="分类、备注或日期"></label></div>${filters.category ? `<p class="finance-stat">分类：${h(filters.category)} <button type="button" class="text-btn" data-finance-category-clear>清除</button></p>` : ''}<div class="finance-stat">筛选只影响下面的列表，统计和导出按所选时间段和币种计算。${hint('页面顶部的周期切换会影响统计与导出；类型和搜索只筛选流水列表。')}<span data-finance-count></span></div><div data-finance-records>${rows || (stats.rows.length?'':'<p>这个周期还没有记录。</p>')}</div><button class="btn ghost" type="button" data-finance-more hidden>更多流水</button><p data-finance-no-match hidden>没有符合条件的流水。</p></section>
      <section class="finance-panel finance-ai" data-mobile-panel="partner"><h2>和回顾伙伴聊聊账本${hint('分析只使用当前周期和所选币种的汇总，不包含日签内容和流水备注。发送会经过你在设置里选择的 AI 服务商，可能产生费用。')}</h2><div class="ai-prose finance-analysis" data-finance-analysis role="status" aria-live="polite">${cached ? M.renderMarkdown(cached) : h(M.state.demo ? '示例模式不会发送账本数据。' : paused ? '自动分析已暂停，你仍然可以主动提问。' : stats.occurredCount ? '正在准备分析…' : '本周期还没有收支记录，你也可以先和我聊聊。')}</div>
        <div class="partner-actions"><button class="btn ghost small" type="button" data-finance-analyze ${stats.occurredCount && !M.state.demo ? '' : 'disabled'}>重新分析</button><button class="text-btn" type="button" data-finance-pause ${M.state.demo ? 'disabled' : ''}>${paused ? '开启自动分析' : '暂停自动分析'}</button></div>
        <details class="finance-context"><summary>查看分析所用的汇总</summary><p>${h(context(route, stats))}</p></details>
        <div class="partner-prompts">${questions.map(([label,question]) => `<button type="button" data-partner-prompt="${a(question)}">${h(label)}</button>`).join('')}</div><div class="review-conversation" data-finance-thread aria-live="polite">${(conversations.get(cacheKey) || []).map((message) => `<div class="review-message is-${message.role === 'user' ? 'user' : 'assistant'}"><span>${message.role === 'user' ? '你' : '回顾伙伴'}</span><div class="review-message-body ai-prose">${M.renderMarkdown(message.content)}</div></div>`).join('')}</div>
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
    const container = document.querySelector('[data-finance-records]');
    if (pageRows && container) {
      const result = pageRows();
      container.innerHTML = result.html;
      const more = document.querySelector('[data-finance-more]');
      more.hidden = result.total <= rowLimit;
      more.textContent = `继续查看 · 还剩 ${Math.max(0,result.total-rowLimit)} 笔`;
      document.querySelector('[data-finance-count]').textContent = ` 匹配 ${result.total} / ${result.size} 笔，已显示 ${Math.min(rowLimit,result.total)} 笔。`;
      document.querySelector('[data-finance-no-match]').hidden = result.total>0;
      return;
    }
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
  async function ask(question, automatic, scheduled = false) {
    const version = autoVersion;
    if (invalidLedger() || (scheduled && paused)) return false;
    if (invalidEntryCount()) {
      const panel = document.querySelector('[data-finance-analysis]');
      if (panel) panel.textContent = '有流水未能识别，暂不分析不完整的账本。请先核对记录。';
      return false;
    }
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
    if (M.state.route.name !== 'finance' || (M.cloud?.accountId?.() || '') !== owner || (scheduled && (paused || version !== autoVersion))) return false;
    const key = currentKey(route, stats);
    const output = document.querySelector('[data-finance-analysis]');
    if (currentKey(M.state.route, summarize(M.state.route)) !== key) return false;
    if (!config) { if (output) output.textContent = M.aiConfig.state.error || '在设置中启用回顾伙伴后，就可以分析账本。'; return false; }
    if (running) return false;
    const controller = new AbortController();
    running = controller;
    if (scheduled) autoRequest = controller;
    if (output) output.textContent = '正在结合账本整理…';
    const timeout = setTimeout(() => controller.abort(), 90000);
    try {
      const history = automatic ? [] : (conversations.get(key) || []).slice(-8);
      if (!automatic && !history.length && analysis.get(key)) history.push({role:'user',content:'请简要回顾这期账本。'},{role:'assistant',content:analysis.get(key).slice(0,2400)});
      const input = context(route, stats);
      if (input.length > 24000) throw new Error('这段账本的汇总较长，请选一个较短的时间段再分析。');
      const payload = { kind: 'finance', model: config.model, input, question: automatic ? question + ' 只谈有记录支持的变化。缺少比较依据时不必找异常。语气尊重，不评价消费好坏，也不要追问隐私。' : question, history };
      const response = M.cloud && M.cloud.useRemoteReview() ? await M.cloud.reviewRequest(payload, controller.signal) : await fetch('/api/review-ai', {
        method: 'POST', credentials: 'same-origin', cache: 'no-store', signal: controller.signal,
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
      });
      const result = await response.json().catch(() => null);
      if (controller.signal.aborted) return false;
      if (!response.ok || !result || !result.ok) throw new Error(result?.error || '暂时无法完成分析，请稍后重试。');
      if (M.state.route.name !== 'finance' || currentKey(M.state.route, summarize(M.state.route)) !== key) return;
      const answer = (result.text || '暂时没有收到回复，请稍后重试。') + (result.incomplete ? '\n\n回复未完整生成，可以重新提问。' : '');
      if (automatic) {
        remember(analysis, key, answer);
        const currentOutput = document.querySelector('[data-finance-analysis]');
        if (currentOutput) currentOutput.innerHTML = M.renderMarkdown(answer);
      }
      else {
        remember(conversations, key, [...(conversations.get(key) || []), { role: 'user', content: question }, { role: 'assistant', content: answer.slice(0, 2500) }].slice(-8));
        if (output) output.innerHTML = M.renderMarkdown(analysis.get(key) || '已根据当前账本回答。');
        const thread = document.querySelector('[data-finance-thread]');
        if (thread) {
          thread.insertAdjacentHTML('beforeend',
            `<div class="review-message is-user"><span>你</span><div class="review-message-body ai-prose"><p>${h(question)}</p></div></div>` +
            `<div class="review-message is-assistant"><span>回顾伙伴</span><div class="review-message-body ai-prose">${M.renderMarkdown(answer)}</div></div>`);
          thread.scrollTop = thread.scrollHeight;
        }
      }
      return true;
    } catch (error) {
      if (scheduled && version !== autoVersion) return false;
      const activeOutput = document.querySelector('[data-finance-analysis]');
      if (activeOutput && M.state.route.name === 'finance' && currentKey(M.state.route, summarize(M.state.route)) === key) activeOutput.textContent = error.name === 'AbortError' ? '等待超时，请稍后重试。' : error instanceof TypeError ? '无法连接，请检查网络后重试。' : (error.message || '连接失败，请稍后重试。');
      return false;
    }
    finally {
      clearTimeout(timeout);
      running = null;
      autoRequest = null;
      if (M.state.route.name === 'finance' && currentKey(M.state.route, summarize(M.state.route)) !== key) M.onFinanceRendered(M.state.route);
    }
  }
  M.onFinanceRendered = function (route) {
    clearTimeout(timer);
    if (route.name !== 'finance') { pageRows = null; editing = null; return; }
    syncFilterScope();
    applyFilters();
    if (M.state.demo || paused || invalidLedger()) return;
    const stats = summarize(route);
    if (stats.occurredCount && !analysis.has(currentKey(route, stats))) {
      timer = setTimeout(() => ask(prompts[route.period], true, true), 1000);
    }
  };
  document.addEventListener('change', (event) => {
    const target = event.target;
    if (target.matches('[data-finance-form] [name="currency"]') && currencies.includes(target.value)) {
      const account = target.form.elements.account;
      account.replaceChildren(new Option('日常可用', DAILY), ...balances(target.value).list.map(bucket => new Option(bucket.name, bucketKey(bucket.id))));
      account.value = DAILY;
    }
    if (target.matches('[data-finance-transfer] select')) {
      const fields = target.form.elements;
      fields.startsRound.disabled = fields.from.value !== DAILY || fields.to.value === DAILY;
      if (fields.startsRound.disabled) fields.startsRound.checked = false;
    }
    if (target.matches('[data-finance-currency]')) { currency = target.value; editing = null; M.render({ scrollTop: false }); }
    if (target.matches('[data-finance-date]') && target.value) location.hash = `#/finance/${M.state.route.period}/${target.value}`;
    if (target.matches('[data-finance-filter-type]')) { filters.type = target.value; rowLimit=60; applyFilters(); }
  });
  document.addEventListener('input', (event) => {
    if (event.target.matches?.('[data-finance-filter-query]')) { filters.query = event.target.value; rowLimit=60; applyFilters(); }
  });
  document.addEventListener('click', (event) => {
    const more = event.target.closest('[data-finance-more]');
    if (more?.hasAttribute('data-finance-more') && pageRows) { rowLimit += 60; applyFilters(); return; }
    const pause = event.target.closest('[data-finance-pause]');
    if (pause?.hasAttribute('data-finance-pause') && M.state.route.name === 'finance') {
      paused = !paused;
      autoVersion++;
      try { localStorage.setItem(pauseKey, paused ? '1' : '0'); } catch { /* session only */ }
      clearTimeout(timer);
      pause.textContent = paused ? '开启自动分析' : '暂停自动分析';
      if (paused) autoRequest?.abort();
      const output = document.querySelector('[data-finance-analysis]');
      if (output && (!running || autoRequest) && !analysis.has(currentKey(M.state.route, summarize(M.state.route)))) {
        output.textContent = paused ? '自动分析已暂停，你仍然可以主动提问。' : '已开启自动分析。';
      }
      if (!paused) M.onFinanceRendered(M.state.route);
      return;
    }
    const all = event.target.closest('[data-transfer-all]');
    if (all?.hasAttribute('data-transfer-all')) {
      const form = all.form;
      const limit = transferable(currency, form.elements.from.value, form.elements.date.value, balances(currency));
      form.elements.amount.value = limit > 0 ? (limit / 100).toFixed(2) : '';
      form.querySelector('[data-finance-transfer-error]').textContent = limit > 0 ? '' : '所选日期没有可转出的余额。';
      return;
    }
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
    const categorySave = event.target.closest('[data-finance-category-save]');
    if (categorySave?.hasAttribute('data-finance-category-save') && M.state.route.name === 'finance') {
      const input = document.querySelector('[data-finance-form] [name="category"]');
      const name = String(input?.value || '').trim();
      if (!name) { M.showToast?.('先在上面填一个分类名称。'); return; }
      if (name.length > 32) { M.showToast?.('分类名称最多 32 个字。'); return; }
      if (categoryPresets().includes(name)) { M.showToast?.('这个分类已经在预设里了。'); return; }
      const form = input.closest?.('form');
      const draft = form && new FormData(form);
      saveCategories([...categoryPresets(), name]);
      M.saveFinance();
      const fresh = document.querySelector('[data-finance-form]');
      if (fresh && draft) {
        fresh.elements.currency.value = draft.get('currency');
        fresh.elements.currency.dispatchEvent(new Event('change', {bubbles:true}));
        for (const [key,value] of draft) if (fresh.elements[key]) fresh.elements[key].value = value;
      }
      M.showToast?.(`已把「${name}」存为预设分类。`);
      return;
    }
    const pick = event.target.closest('[data-finance-pick]');
    if (pick?.hasAttribute('data-finance-pick') && M.state.route.name === 'finance') {
      const input = document.querySelector('[data-finance-form] [name="category"]');
      if (!input) return;
      input.value = pick.dataset.financePick;
      for (const chip of document.querySelectorAll('[data-finance-pick]')) chip.classList.toggle('is-active', chip === pick);
      input.focus();
      return;
    }
    const gotoAccounts = event.target.closest('[data-finance-goto-accounts]');
    if (gotoAccounts?.hasAttribute('data-finance-goto-accounts') && M.state.route.name === 'finance') {
      M.selectMobileSection?.('finance', 'accounts');
      M.render({ scrollTop: false });
      document.querySelector('[data-finance-bucket-add]')?.scrollIntoView?.({block:'center'});
      return;
    }
    const removeBucket = event.target.closest('[data-finance-bucket-delete]');
    if (removeBucket?.hasAttribute('data-finance-bucket-delete') && M.state.route.name === 'finance') {
      const id = removeBucket.dataset.financeBucketDelete;
      const buckets = bucketsOf(currency);
      const bucket = buckets.find((item) => item.id === id);
      if (!bucket) return;
      // Deleting a jar that still owns records would make that money vanish from
      // every balance, so it is refused instead of silently losing it.
      const used = entries().some((item) => item.currency === currency && (
        (item.type === 'transfer' ? Boolean(transferKeys(item)) && (transferKeys(item).from === bucketKey(id) || transferKeys(item).to === bucketKey(id)) : entryAccountKey(item) === bucketKey(id))
      ));
      if (used) { M.showToast?.('这个账户还有流水，先删掉那些流水或把它们改到别的账户。'); return; }
      if (!window.confirm(`删除「${bucket.name}」？它的起始余额 ${money(bucket.opening)} 会一起移除。`)) return;
      writeBuckets(buckets.filter((item) => item.id !== id));
      M.saveFinance();
      M.showToast?.('账户已删除。');
      return;
    }
    const renameCategory = event.target.closest('[data-finance-category-rename]');
    if (renameCategory?.hasAttribute('data-finance-category-rename') && M.state.route.name === 'finance') {
      const from = renameCategory.dataset.financeCategoryRename;
      const answer = typeof window.prompt === 'function' ? window.prompt('新的分类名称：', from) : null;
      const name = String(answer || '').trim();
      if (!name || name === from) return;
      if (name.length > 32) { M.showToast?.('分类名称最多 32 个字。'); return; }
      if (categoryPresets().includes(name)) { M.showToast?.('已经有同名分类。'); return; }
      saveCategories(categoryPresets().map((item) => item === from ? name : item));
      M.saveFinance();
      M.showToast?.('分类已改名，已有流水保持不变。');
      return;
    }
    const removeCategory = event.target.closest('[data-finance-category-delete]');
    if (removeCategory?.hasAttribute('data-finance-category-delete') && M.state.route.name === 'finance') {
      const name = removeCategory.dataset.financeCategoryDelete;
      if (!window.confirm(`从预设里删除「${name}」？已经记下的流水不会改变。`)) return;
      saveCategories(categoryPresets().filter((item) => item !== name));
      M.saveFinance();
      M.showToast?.('分类已从预设删除。');
      return;
    }
    const modeButton = event.target.closest('[data-finance-mode]');
    if (modeButton?.hasAttribute('data-finance-mode') && M.state.route.name === 'finance') {
      const next = modeButton.dataset.financeMode === 'income' ? 'income' : 'expense';
      if (next !== analysisMode) { analysisMode = next; M.render({ scrollTop: false }); }
      return;
    }
    const categoryButton = event.target.closest('[data-finance-category]');
    if (categoryButton?.hasAttribute('data-finance-category') && M.state.route.name === 'finance') {
      // The drill-down follows whichever side of the ledger is on screen.
      filters.type = analysisMode === 'income' ? 'income' : 'expense';
      filters.query = '';
      filters.category = categoryButton.dataset.financeCategory;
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
      if (item && window.confirm(`删除 ${item.date} 的${item.type === 'transfer' ? '转账' : item.type === 'income' ? '收入' : '支出'} ${money(item.cents)}？${item.startsRound ? '删除后将合并相邻轮次，两个账户余额会重新计算。' : item.type === 'transfer' ? '两个账户的余额都将重新计算。' : ''}`)) { item.deletedAt = new Date().toISOString(); editing = null; M.saveFinance(); }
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
    if (form.matches('[data-finance-transfer]')) {
      event.preventDefault();
      const error = form.querySelector('[data-finance-transfer-error]');
      const values = new FormData(form);
      const cents = parseCents(values.get('amount'));
      if (invalidEntryCount()) { error.textContent = '部分流水无法识别，暂时无法核对可转余额。请先导出备份并核对。'; return; }
      const from = String(values.get('from') || '');
      const to = String(values.get('to') || '');
      const note = String(values.get('note') || '').trim().slice(0, 60);
      if (invalidLedger()) { error.textContent = '账本数据格式无法识别，请先导出完整备份。'; return; }
      if (cents === null) { error.textContent = '请输入大于零、最多两位小数的金额。'; return; }
      if (!parseAccountKey(from) || !parseAccountKey(to) || from === to) { error.textContent = '请选择两个不同的账户。'; return; }
      const book = balances(currency);
      const date = String(values.get('date') ?? M.todayISO());
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || M.isoLocal(M.parseISO(date)) !== date || date > M.todayISO()) {
        error.textContent = '转账日期请选择今天或过去的日期。'; return;
      }
      if (to !== DAILY && !book.list.some(item => bucketKey(item.id) === to)) { error.textContent = '收款账户已变化，请重新选择。'; return; }
      const startsRound = values.get('startsRound') === 'yes';
      if (startsRound && (from !== DAILY || to === DAILY)) { error.textContent = '只有从日常存入储蓄才能开启新一轮。'; return; }
      const source = transferable(currency, from, date, book);
      if (!Number.isSafeInteger(source)) { error.textContent = '找不到要转出的账户，请刷新后重试。'; return; }
      if (cents > source) {
        error.textContent = `${accountName(currency, from)} 只有 ${money(source)} 可转，转不出 ${money(cents)}。`;
        return;
      }
      if (!M.state.data.finance) M.state.data.finance = { entries: {} };
      if (!M.state.data.finance.entries) M.state.data.finance.entries = {};
      let id;
      do { id = M.uid('money'); } while (Object.prototype.hasOwnProperty.call(M.state.data.finance.entries, id));
      M.state.data.finance.entries[id] = { id, type: 'transfer', from, to, cents, currency, date, note, ...(startsRound ? {startsRound:true} : {}), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
      error.textContent = '';
      M.saveFinance();
      M.showToast?.(`已把 ${money(cents)} 从${accountName(currency, from)}转到${accountName(currency, to)}。`);
      return;
    }
    if (form.matches('[data-finance-bucket-edit]')) {
      event.preventDefault();
      const id = form.dataset.financeBucketEdit;
      const buckets = bucketsOf(currency);
      const bucket = buckets.find((item) => item.id === id);
      if (!bucket) { M.showToast?.('这个账户已经不在了，请刷新后重试。'); return; }
      const values = new FormData(form);
      const name = String(values.get('name') || '').trim().slice(0, 16);
      const opening = parseCents(values.get('opening'), true);
      if (!name) { M.showToast?.('账户名称不能为空。'); return; }
      if (opening === null) { M.showToast?.('起始余额最多两位小数，不能为负。'); return; }
      if (buckets.some((item) => item.id !== id && item.name === name)) { M.showToast?.('已经有同名账户了。'); return; }
      writeBuckets(buckets.map((item) => ({ id: item.id, name: item.id === id ? name : item.name, opening: item.id === id ? opening : item.opening })));
      M.saveFinance();
      M.showToast?.('账户已保存。');
      return;
    }
    if (form.matches('[data-finance-opening]')) {
      event.preventDefault();
      const error = form.parentElement?.querySelector('[data-finance-opening-error]');
      const values = new FormData(form);
      const dailyRaw = parseCents(values.get('open:daily'), true);
      if (dailyRaw === null) { if (error) error.textContent = '请输入不小于零、最多两位小数的起始余额。'; return; }
      const buckets = bucketsOf(currency);
      if (!M.state.data.finance) M.state.data.finance = { entries: {} };
      const accounts = M.state.data.finance.accounts;
      if (!accounts || typeof accounts !== 'object' || Array.isArray(accounts)) M.state.data.finance.accounts = {};
      M.state.data.finance.accounts[currency] = {
        daily: dailyRaw,
        buckets: buckets.map((bucket) => ({ id: bucket.id, name: bucket.name, opening: bucket.opening }))
      };
      if (error) error.textContent = '';
      M.saveFinance();
      M.showToast?.('日常可用起始余额已保存。');
      return;
    }
    if (form.matches('[data-finance-bucket-add]')) {
      event.preventDefault();
      const error = form.parentElement?.querySelector('[data-finance-bucket-error]');
      const values = new FormData(form);
      const name = String(values.get('name') || '').trim().slice(0, 16);
      const opening = parseCents(values.get('opening') || '0', true);
      if (!name) { if (error) error.textContent = '给这个账户起个名字。'; return; }
      if (opening === null) { if (error) error.textContent = '起始余额最多两位小数，不能为负。'; return; }
      const buckets = bucketsOf(currency);
      if (buckets.length >= 20) { if (error) error.textContent = '最多 20 个储蓄账户。'; return; }
      if (buckets.some((bucket) => bucket.name === name)) { if (error) error.textContent = '已经有同名账户了。'; return; }
      let id;
      do { id = M.uid('sav'); } while (buckets.some((bucket) => bucket.id === id));
      if (!M.state.data.finance) M.state.data.finance = { entries: {} };
      const accounts = M.state.data.finance.accounts;
      if (!accounts || typeof accounts !== 'object' || Array.isArray(accounts)) M.state.data.finance.accounts = {};
      M.state.data.finance.accounts[currency] = {
        daily: dailyOpening(currency),
        buckets: [...buckets.map((bucket) => ({ id: bucket.id, name: bucket.name, opening: bucket.opening })), { id, name, opening }]
      };
      if (error) error.textContent = '';
      M.saveFinance();
      M.showToast?.(`已开一个「${name}」账户。`);
      return;
    }
    if (form.matches('[data-finance-category-form]')) {
      event.preventDefault();
      const name = String(new FormData(form).get('name') || '').trim();
      if (!name || name.length > 32) { M.showToast?.('分类名称最多 32 个字。'); return; }
      if (categoryPresets().includes(name)) { M.showToast?.('这个分类已经在预设里了。'); return; }
      saveCategories([...categoryPresets(), name]);
      M.saveFinance();
      M.showToast?.('分类已添加。');
      return;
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
    const accountKey = parseAccountKey(String(values.get('account') || DAILY)) || parseAccountKey(DAILY);
    const account = accountKey.kind === 'savings' ? 'savings' : 'daily';
    const savingsId = accountKey.kind === 'savings' ? accountKey.id : undefined;
    if (savingsId && !balances(unit).list.some(item => item.id === savingsId)) {
      form.parentElement.querySelector('[data-finance-form-error]').textContent = '该币种下找不到这个储蓄账户，请重新选择。'; return;
    }
    const rawTime = String(values.get('time') || '').trim();
    const time = clockOf(rawTime);
    if (!match || cents <= 0 || !category || !currencies.includes(unit) || !['income', 'expense'].includes(kind) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || M.isoLocal(M.parseISO(date)) !== date) {
      form.parentElement.querySelector('[data-finance-form-error]').textContent = '请填写有效日期、分类和大于零的金额，金额最多两位小数。';
      return;
    }
    if (rawTime && !time) {
      form.parentElement.querySelector('[data-finance-form-error]').textContent = '时间请按 24 小时制填写，例如 08:15、21:03 或 21:03:45。';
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
    M.state.data.finance.entries[id] = { id, type: kind, account, ...(savingsId ? { savingsId } : {}), cents, currency: unit, date, time, category, note: String(values.get('note')).trim(), createdAt: old?.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString() };
    // A category the user actually used becomes a preset, so the next entry is a
    // single tap instead of typing it again.
    if (!categoryPresets().includes(category)) saveCategories([...categoryPresets(), category]);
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
