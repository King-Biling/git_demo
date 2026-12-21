(function () {
  'use strict';
  const M = window.M;
  const h = M.escapeHTML;
  const a = M.escapeAttr;
  const labels = { day: '日', week: '周', month: '月', year: '年' };
  const fields = { events: '发生了什么', bright: '值得记住', learn: '困难与需要', next: '下一步' };

  function navigation(anchor, active) {
    const date = anchor || M.todayISO();
    return `<nav class="review-tabs" aria-label="回顾周期">${Object.entries(labels).map(([id, label]) => `<a href="#/review/${id}/${date}">${label}回顾</a>`).join('')}</nav>
      <div class="range-shortcuts"><a href="#/review/range/${M.addDays(date, -6)}/${date}" ${active === 'range' ? 'aria-current="page"' : ''}>自选时间段</a><a href="#/review/history" ${active === 'history' ? 'aria-current="page"' : ''}>历史回顾</a></div>`;
  }

  function rangeForm(start, end) {
    return `<form class="range-form" data-review-range-form>
      <label>开始日期<input type="date" name="start" required value="${a(start)}"></label>
      <label>结束日期<input type="date" name="end" required value="${a(end)}"></label>
      <button type="submit" class="btn primary small">查看回顾</button>
      <p data-review-range-error role="status"></p>
    </form>`;
  }

  function reflectionText(record) {
    return Object.entries(fields).filter(([key]) => typeof record?.[key] === 'string' && record[key].trim())
      .map(([key, label]) => `${label}：${record[key]}`).join('；');
  }

  M.views.reviewCustom = function (route) {
    const data = M.state.data;
    const today = M.todayISO();
    const range = M.customPeriod(route.date, route.end);
    const key = `${range.start}_${range.end}`;
    const record = data.reviews?.range?.[key] || {};
    const stats = M.reviewStats(data, range.start, range.end, today);
    const completeEnd = range.end < today ? range.end : M.addDays(today, -1);
    const days = completeEnd >= range.start ? M.diffDays(range.start, completeEnd) + 1 : 0;
    const beforeEnd = M.addDays(range.start, -1);
    const beforeStart = days ? M.addDays(range.start, -days) : beforeEnd;
    const current = days ? M.reviewStats(data, range.start, completeEnd, today) : null;
    const previous = days ? M.reviewStats(data, beforeStart, beforeEnd, today) : null;
    const analysis = M.reviewAnalysis(stats, previous || { total: 0 }, today);
    const comparison = current?.total && previous?.total
      ? `${range.start} 至 ${completeEnd} 完成 ${current.done}/${current.total} 项；前段 ${beforeStart} 至 ${beforeEnd} 完成 ${previous.done}/${previous.total} 项。`
      : '可比较的两个等长时间段都有任务记录后，才显示完成情况比较。';
    const focusMs = stats.days.flatMap(({ day }) => day.tasks || []).reduce((sum, task) => {
      const session = task.focusSession;
      if (!session || !Number.isFinite(session.totalMs) || !Number.isFinite(session.remainingMs)) return sum;
      const remaining = session.paused || !Number.isFinite(session.startedAt) ? session.remainingMs : Math.max(0, session.totalMs - (Date.now() - session.startedAt));
      return sum + M.clamp(session.totalMs - remaining, 0, Math.max(0,session.totalMs));
    }, 0);
    const domains = Object.entries(stats.byDomain).filter(([, value]) => value.count).sort((x, y) => y[1].done - x[1].done);
    const max = Math.max(1, ...domains.map(([, value]) => value.done));
    const chart = domains.map(([id, value]) => `<div class="custom-domain-row"><span>${h(M.domain(id).name)}</span><i><b style="width:${Math.min(100, value.done / max * 100)}%"></b></i><strong>${M.minutesLabel(value.done)}</strong></div>`).join('');
    const taskRows = stats.days.flatMap(({ date, day }) => (day.tasks || []).map((task) => ({ date, task })));
    const taskText = taskRows.map(({ date, task }) => `${date} | ${task.done ? '已完成' : '未完成'} | ${M.domain(task.domain).name} | 预计 ${Number(task.duration) || 0} 分钟 | ${task.title || '未命名安排'}`);
    const notes = stats.days.filter(({ day }) => typeof day.note === 'string' && day.note.trim()).map(({ date, day }) => `${date} 日小结：${day.note}`);
    const dailyReviews = Object.entries(data.reviews?.day || {}).filter(([date]) => date >= range.start && date <= range.end && date <= today).sort(([x], [y]) => x.localeCompare(y)).map(([date, item]) => `${date} 日回顾：${reflectionText(item)}`).filter((line) => !line.endsWith('：'));
    const aiFull = [
      `回顾时间段：${range.start} 至 ${range.end}，未来日期不计入统计。`,
      `完成 ${stats.done}/${stats.total} 项；完成安排的预计时长 ${M.minutesLabel(stats.doneMinutes)}；有内容的日期 ${stats.daysRecorded} 天；计时器累计实际专注 ${M.minutesLabel(Math.round(focusMs / 60000))}。`,
      `单项完成预计时长中位数：${analysis.completedDurationMedian === null ? '无有效时长' : analysis.completedDurationMedian + ' 分钟'}，样本 ${analysis.completedDurationCount} 项。`,
      comparison,
      `领域预计时长：${domains.map(([id, value]) => `${M.domain(id).name} ${M.minutesLabel(value.done)}`).join('；') || '无'}。`,
      M.views._helpers.focusEvidence(stats),
      reflectionText(record).slice(0,2400),
      '以下是选定时间段内的记录：',
      ...M.views._helpers.sampleLines(notes,20,180), ...M.views._helpers.sampleLines(dailyReviews,20,180),
      ...M.views._helpers.sampleLines(taskText,100,95)
    ].filter(Boolean).join('\n');
    const context = aiFull.length > 23970 ? aiFull.slice(0, 23970) + '\n（内容过长，后续部分未列入。）' : aiFull;
    const ai = M.aiConfig?.current();
    const demo = Boolean(M.state.demo);
    const eligible = range.start <= today && Boolean(stats.total || stats.daysRecorded || reflectionText(record));
    const partner = `<section class="review-panel">
      <div class="section-head"><h2>为你主动回顾</h2></div>
      <div class="review-auto" data-auto-review data-review-type="range" data-review-start="${a(key)}" data-auto-eligible="${eligible && !demo}">
        <div class="review-auto-heading"><strong>这段时间的观察</strong>${ai && !demo ? '<button type="button" class="text-btn" data-auto-toggle>暂停自动分析</button>' : ''}</div>
        ${M.views._helpers.hint(demo ? '示例模式不会发送记录。' : ai ? '分析会使用下方可查看的参考记录，并可能产生模型费用。' : '在设置中启用回顾伙伴后，可结合这段时间的记录进行分析。', '关于这段分析')}
        <div class="review-auto-output ai-prose" data-auto-output aria-live="polite">${eligible ? '正在准备分析…' : '有记录后，这里会整理值得关注的变化。'}</div>
        <div class="review-auto-actions"><button type="button" class="text-btn" data-auto-preview>查看参考记录</button>${ai && !demo ? '<button type="button" class="text-btn" data-auto-refresh>重新分析</button><span data-auto-status></span>' : ''}</div>
      </div>
      <details class="review-ai" open><summary>和我聊聊这段时间</summary>${M.views._helpers.partnerQuestions('range')}<button class="text-btn" type="button" data-ai-stop hidden>停止回答</button>
        <details class="review-ai-context"><summary>查看对话参考的记录</summary><textarea data-ai-context aria-label="对话参考的记录">${h(context)}</textarea><button type="button" class="text-btn review-context-refresh" data-ai-refresh>恢复最新记录</button></details>
        <div class="review-conversation" data-ai-thread aria-live="polite"><div class="review-message is-assistant"><span>回顾伙伴</span><div class="review-message-body ai-prose"><p>这段时间里，你想先聊什么？</p></div></div></div>
        <div class="review-chat-compose"><textarea data-ai-question rows="2" maxlength="2000" aria-label="想聊的话"></textarea><button class="btn primary small" type="button" data-ai-generate ${demo ? 'disabled' : ''}>发送</button></div>
        <div data-ai-result role="status" aria-live="polite"></div>
      </details></section>`;
    const metrics = `<div class="review-metrics review-metrics-new"><div class="metric-card"><span class="metric-label">完成安排</span><strong class="metric-value">${stats.done}<em> / ${stats.total} 项</em></strong></div><div class="metric-card"><span class="metric-label">完成预计时长</span><strong class="metric-value">${M.minutesLabel(stats.doneMinutes)}</strong></div><div class="metric-card"><span class="metric-label">实际专注</span><strong class="metric-value">${M.minutesLabel(Math.round(focusMs / 60000))}</strong></div><div class="metric-card"><span class="metric-label">有记录的日子</span><strong class="metric-value">${stats.daysRecorded}<em> 天</em></strong></div></div>`;
    const details = `<section class="review-panel"><h2>领域分配</h2>${M.views._helpers.hint('按已完成安排的预计时长统计，不包含未填写时长的安排。')}${chart || '<p class="review-empty">这段时间还没有安排。</p>'}</section>
      <section class="review-panel"><h2>相邻时段比较</h2><p>${h(comparison)}</p>${M.views._helpers.hint('只比较已结束的日期，两个区间天数相同；未记录的日期不代表零，任务内容也可能不同。')}</section>
      <details class="review-panel review-evidence"><summary><span>查看安排明细</span><span>${taskRows.length} 项</span></summary><div class="review-task-list">${taskRows.map(({ date, task }) => `<a href="#/plan/${a(date)}" class="review-task-row"><span class="review-task-state">${task.done ? '已完成' : '未完成'}</span><span class="review-task-title">${h(task.title || '未命名安排')}</span><span class="review-task-meta">${h(date)} · ${h(M.domain(task.domain).name)} · ${M.minutesLabel(task.duration)}</span></a>`).join('')}</div></details>`;
    const reflection = `<section class="review-reflection"><h2>写下这段时间</h2>${M.views._helpers.hint('内容会自动保存到这个日期范围。')}<div class="review-question-grid">${Object.entries(fields).map(([id, label]) => `<label class="review-question"><span>${h(label)}</span><textarea rows="4" data-review-field="${id}" data-review-period="range" data-review-date="${a(key)}" data-focus-key="review-range-${a(key)}-${id}">${h(record[id] || '')}</textarea></label>`).join('')}</div></section>`;
    return M.views._helpers.shell(`<div class="custom-review-page"><header class="finance-head"><div><p class="review-kicker">REVIEW · 自选时间段</p><h1>回顾这段时间</h1></div></header>${navigation(range.start, 'range')}${rangeForm(range.start, range.end)}
      <div data-mobile-group="review" data-mobile-default="overview">${M.views._helpers.mobileSectionNav([['overview', '数据'], ['partner', '伙伴'], ['reflection', '写回顾']])}
      <div data-mobile-panel="overview">${metrics}${M.views._helpers.preview()}${details}</div><div data-mobile-panel="partner">${partner}</div><div data-mobile-panel="reflection">${reflection}</div></div></div>`, route);
  };

  M.views.reviewHistory = function (route) {
    const data = M.state.data;
    const items = new Map();
    function add(type, date, text, url, displayDate = date) {
      if (!text || !text.trim()) return;
      const key = url;
      const old = items.get(key);
      if (old) old.text += '\n' + text;
      else items.set(key, { type, date, displayDate, text, url });
    }
    for (const type of ['day', 'week', 'month', 'year']) {
      for (const [date, record] of Object.entries(data.reviews?.[type] || {})) {
        if (M.customPeriod(date, date)) add(labels[type] + '回顾', date, reflectionText(record), `#/review/${type}/${date}`);
      }
    }
    for (const [key, record] of Object.entries(data.reviews?.range || {})) {
      const parts = key.split('_');
      if (parts.length === 2 && M.customPeriod(parts[0], parts[1])) add('时间段回顾', parts[1], reflectionText(record), `#/review/range/${parts[0]}/${parts[1]}`, `${parts[0]} — ${parts[1]}`);
    }
    for (const [date, day] of Object.entries(data.days || {})) {
      if (M.customPeriod(date, date) && typeof day?.note === 'string') add('日小结', date, day.note, `#/review/day/${date}`);
    }
    for (const [date, week] of Object.entries(data.weeks || {})) {
      if (M.customPeriod(date, date) && typeof week?.note === 'string') add('周小结', date, week.note, `#/review/week/${date}`);
    }
    const rows = [...items.values()].sort((x, y) => y.date.localeCompare(x.date) || x.type.localeCompare(y.type, 'zh-CN'));
    const today = M.todayISO();
    const historicalRows = rows.filter((item) => item.date <= today);
    const dayDates = Object.entries(data.days || {}).filter(([date, day]) => date <= today && M.customPeriod(date, date) && M.hasContent(day)).map(([date]) => date);
    const dates = [...dayDates, ...historicalRows.map((item) => item.displayDate.slice(0, 10))].sort();
    const start = dates[0] || today;
    const stats = M.reviewStats(data, start, today, today);
    const evidence = M.reviewAnalysis(stats, { total: 0 }, today);
    const tasks = stats.days.flatMap(({ date, day }) => (day.tasks || []).map((task) => ({ date, task })));
    const domainRows = Object.entries(stats.byDomain).filter(([, value]) => value.count).sort((x, y) => y[1].done - x[1].done);
    const maxDomain = Math.max(1, ...domainRows.map(([, value]) => value.done));
    const domains = domainRows.map(([id, value]) => `<div class="custom-domain-row"><span>${h(M.domain(id).name)}</span><i><b style="width:${Math.min(100, value.done / maxDomain * 100)}%"></b></i><strong>${M.minutesLabel(value.done)}</strong></div>`).join('');
    const byYear = M.diffDays(start, today) > 1096;
    const buckets = new Map();
    for (const { date, stats: dayStats } of stats.days) {
      if (!dayStats.total) continue;
      const period = date.slice(0, byYear ? 4 : 7);
      const item = buckets.get(period) || { total: 0, done: 0, minutes: 0, days: 0 };
      item.total += dayStats.total; item.done += dayStats.done; item.minutes += dayStats.doneMinutes; item.days++;
      buckets.set(period, item);
    }
    const timeline = [...buckets.entries()];
    const maxCount = Math.max(1, ...timeline.map(([, value]) => value.total));
    const chart = timeline.map(([period, value]) => `<div class="history-trend-row"><span>${h(period)}</span><i><b style="width:${Math.min(100, value.done / maxCount * 100)}%"></b></i><strong>${value.done} / ${value.total} 项</strong><small>${value.days} 天有安排</small></div>`).join('');
    const sampleEven = (values, limit) => values.length <= limit ? values : Array.from({ length: limit }, (_, i) => values[Math.round(i * (values.length - 1) / (limit - 1))]);
    const sampledNotes = sampleEven([...historicalRows].reverse(), 36);
    const sampledTasks = sampleEven(tasks, 48);
    const clipped = (text, limit) => text.length > limit ? text.slice(0, limit) + '…（截取）' : text;
    const context = [
      `历史回顾范围：${start} 至 ${today}。只包含日常安排和回顾，不包含财务数据；未来日期未纳入。`,
      `完成安排 ${stats.done}/${stats.total} 项（今天仍在进行）；已完成安排预计时长 ${M.minutesLabel(stats.doneMinutes)}；${stats.daysRecorded} 个日期有日常记录；共 ${historicalRows.length} 条已写回顾。`,
      `完成安排的预计时长中位数：${evidence.completedDurationMedian === null ? '无有效时长' : evidence.completedDurationMedian + ' 分钟'}，样本 ${evidence.completedDurationCount} 项。未填写时长不视为零。`,
      M.views._helpers.focusEvidence(stats),
      `按${byYear ? '年' : '月'}汇总（仅列有安排的阶段）：${timeline.map(([period, value]) => `${period} 完成 ${value.done}/${value.total} 项，${value.days} 天有安排，完成安排预计 ${M.minutesLabel(value.minutes)}`).join('；') || '暂无安排'}。`,
      `已完成安排预计时长按领域：${domainRows.map(([id, value]) => `${M.domain(id).name} ${M.minutesLabel(value.done)}`).join('；') || '暂无'}。`,
      `以下为跨整个历史时间均匀抽取的 ${sampledNotes.length}/${historicalRows.length} 条回顾，每条最多 300 字：`,
      ...sampledNotes.map((item) => `${item.displayDate} ${item.type}：${clipped(item.text.replace(/\s+/g, ' '), 300)}`),
      `以下为跨整个历史时间均匀抽取的 ${sampledTasks.length}/${tasks.length} 项安排：`,
      ...sampledTasks.map(({ date, task }) => `${date} ${task.done ? '已完成' : '未完成'} ${M.domain(task.domain).name}：${clipped(String(task.title || '未命名安排'), 120)}`),
      '以上仅是已记录内容和抽样，未记录不代表零；任务内容和记录习惯可能变化，不能单凭相关性判断原因。'
    ].join('\n');
    const aiContext = context.length > 23950 ? context.slice(0, 23950) + '\n（参考内容过长，后续部分未列入。）' : context;
    const eligible = historicalRows.length > 0 || stats.total > 0;
    const demo = Boolean(M.state.demo);
    const ai = M.aiConfig?.current();
    const partner = `<section class="review-panel"><div class="section-head"><h2>回看这一路</h2></div>
      <div class="review-auto" data-auto-review data-review-type="history" data-review-start="all" data-auto-eligible="${eligible && !demo}">
        <div class="review-auto-heading"><strong>从过往记录中发现</strong>${ai && !demo ? '<button type="button" class="text-btn" data-auto-toggle>暂停自动分析</button>' : ''}</div>
        ${M.views._helpers.hint(demo ? '示例模式不会发送记录。' : ai ? '会使用下方可查看的历史统计与抽样记录，可能产生模型费用。' : '在设置中启用回顾伙伴后，可结合历史记录进行分析。', '关于这段分析')}
        <div class="review-auto-output ai-prose" data-auto-output aria-live="polite">${eligible ? '正在准备分析…' : '有记录后，这里会整理值得关注的变化。'}</div>
        <div class="review-auto-actions"><button type="button" class="text-btn" data-auto-preview>查看参考记录</button>${ai && !demo ? '<button type="button" class="text-btn" data-auto-refresh>重新分析</button><span data-auto-status></span>' : ''}</div>
      </div><details class="review-ai" open><summary>聊聊过去这段时间</summary>${M.views._helpers.partnerQuestions('history')}<button class="text-btn" type="button" data-ai-stop hidden>停止回答</button>
        <details class="review-ai-context"><summary>查看对话参考的记录</summary><textarea data-ai-context aria-label="对话参考的历史记录">${h(aiContext)}</textarea><button type="button" class="text-btn review-context-refresh" data-ai-refresh>恢复最新记录</button></details>
        <div class="review-conversation" data-ai-thread aria-live="polite"><div class="review-message is-assistant"><span>回顾伙伴</span><div class="review-message-body ai-prose"><p>回看过去，你想先聊什么？</p></div></div></div>
        <div class="review-chat-compose"><textarea data-ai-question rows="2" maxlength="2000" aria-label="想聊的话"></textarea><button class="btn primary small" type="button" data-ai-generate ${demo ? 'disabled' : ''}>发送</button></div><div data-ai-result role="status" aria-live="polite"></div>
      </details></section>`;
    const overview = `<div class="review-metrics review-metrics-new"><div class="metric-card"><span class="metric-label">完成安排</span><strong class="metric-value">${stats.done}<em> / ${stats.total} 项</em></strong></div><div class="metric-card"><span class="metric-label">完成预计时长</span><strong class="metric-value">${M.minutesLabel(stats.doneMinutes)}</strong></div><div class="metric-card"><span class="metric-label">有日常记录</span><strong class="metric-value">${stats.daysRecorded}<em> 天</em></strong></div><div class="metric-card"><span class="metric-label">已写回顾</span><strong class="metric-value">${historicalRows.length}<em> 条</em></strong></div></div>
      <section class="review-panel"><h2>不同阶段的安排</h2>${M.views._helpers.hint(`按${byYear ? '年' : '月'}展示已记录安排的完成项数；仅显示有安排的阶段，今天仍在进行。`)}${chart || '<p class="review-empty">还没有可统计的安排。</p>'}</section>
      <section class="review-panel"><h2>时间花在哪里</h2>${M.views._helpers.hint('已完成安排的预计时长；没有填写时长的安排不计入时长。')}${domains || '<p class="review-empty">还没有可统计的安排。</p>'}</section>
      <div class="review-caption">范围：${h(start)} 至 ${h(today)}${M.views._helpers.hint('仅反映已有记录，未记录的日期不代表没有活动；长期变化也可能受记录习惯影响。')}</div>`;
    const list = rows.map((item) => `<a class="history-review-row" href="${a(item.url)}"><div><strong>${h(item.type)}</strong><span>${h(item.displayDate)}</span></div><p>${h(item.text)}</p><span>查看</span></a>`).join('');
    return M.views._helpers.shell(`<div class="custom-review-page"><header class="finance-head"><div><p class="review-kicker">REVIEW · 历史回顾</p><h1>过去的回顾</h1></div></header>${navigation(route.anchor, 'history')}
      <div data-mobile-group="review" data-mobile-default="overview">${M.views._helpers.mobileSectionNav([['overview', '总览'], ['partner', '伙伴'], ['reflection', '已写回顾']])}
      <div data-mobile-panel="overview">${M.views._helpers.preview()}${overview}</div><div data-mobile-panel="partner">${partner}</div><div data-mobile-panel="reflection"><section class="review-panel"><div class="section-head"><h2>已写下的回顾</h2><span class="section-note">${rows.length} 条</span></div>${list || '<p class="review-empty">写下日小结或回顾后，会在这里汇集。</p>'}</section></div></div></div>`, route);
  };

  document.addEventListener('submit', (event) => {
    const form = event.target;
    if (!form.matches?.('[data-review-range-form]')) return;
    event.preventDefault();
    const start = form.elements.start.value;
    const end = form.elements.end.value;
    const error = form.querySelector('[data-review-range-error]');
    if (!M.customPeriod(start, end)) { error.textContent = '请选择有效的开始和结束日期，结束日期不能早于开始日期。'; return; }
    location.hash = `#/review/range/${start}/${end}`;
  });
})();
