(function () {
  'use strict';

  const M = window.M;
  const views = (M.views = {});
  const h = M.escapeHTML;
  const a = M.escapeAttr;

  const ICONS = {
    wallet: '<rect x="3" y="5" width="18" height="15" rx="2"/><path d="M3 9h18M16 14h2"/>',
    moon: '<path d="M20.2 15.1A8.5 8.5 0 0 1 8.9 3.8 8.5 8.5 0 1 0 20.2 15.1Z"/>',
    sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2v2.2M12 19.8V22M2 12h2.2M19.8 12H22M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M19.1 4.9l-1.6 1.6M6.5 17.5l-1.6 1.6"/>',
    pen: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/>',
    archive: '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v10h14V9M9 13h6"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    settings: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M8 14v6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    check: '<path d="m5 12.5 4.2 4.2L19 6.5"/>',
    chevronLeft: '<path d="m15 5-7 7 7 7"/>',
    chevronRight: '<path d="m9 5 7 7-7 7"/>',
    chevronUp: '<path d="m5 15 7-7 7 7"/>',
    chevronDown: '<path d="m5 9 7 7 7-7"/>',
    search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
    play: '<path d="M8 5.5v13l11-6.5Z" fill="currentColor" stroke="none"/>',
    pause: '<path d="M8 5v14M16 5v14"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5"/>',
    star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2-5.5-2.9-5.5 2.9 1-6.2L3 9.6l6.2-.9Z"/>',
    starFilled: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2-5.5-2.9-5.5 2.9 1-6.2L3 9.6l6.2-.9Z" fill="currentColor" stroke="none"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5.2l3.4 2"/>',
    note: '<path d="M5 4h14v16H5z"/><path d="M8.5 8h7M8.5 12h7M8.5 16h4"/>',
    grip: '<circle cx="9" cy="6" r="1" fill="currentColor" stroke="none"/><circle cx="15" cy="6" r="1" fill="currentColor" stroke="none"/><circle cx="9" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="15" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="9" cy="18" r="1" fill="currentColor" stroke="none"/><circle cx="15" cy="18" r="1" fill="currentColor" stroke="none"/>',
    print: '<path d="M7 9V3h10v6M7 18H5a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M7 14h10v7H7z"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5M4 21h16"/>',
    command: '<path d="M9 6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3Z"/>',
    sparkle: '<path d="M12 2.5c.6 5.1 2.9 7.4 8 8-5.1.6-7.4 2.9-8 8-.6-5.1-2.9-7.4-8-8 5.1-.6 7.4-2.9 8-8Z"/>',
    arrowRight: '<path d="M4 12h15M14 7l5 5-5 5"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="1.5"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    flame: '<path d="M12 22c4 0 6.5-2.6 6.5-6.2 0-2.9-1.7-4.8-3.1-6.5-.8-1-1.6-2-1.9-3.3-2.4 1.3-3.3 3.6-3.3 5.5 0 1.1.3 2 .8 2.8-1.1-.2-2-.9-2.6-1.8-1 1.1-1.5 2.4-1.5 3.8C7.2 19.5 9 22 12 22Z"/>',
    focus: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.5" fill="currentColor" stroke="none"/>',
    corner: '<path d="M9 18 15 12 9 6"/>',
    copy: '<rect x="8" y="8" width="12" height="13" rx="1"/><path d="M16 8V3H4v13h4"/>',
    minus: '<path d="M5 12h14"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 6.3M20 4v7h-7"/>',
    eye: '<path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6S2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.6"/>',
    eyeOff: '<path d="m3 3 18 18"/><path d="M10.6 6.2A10.7 10.7 0 0 1 12 6c6 0 9.5 6 9.5 6a16 16 0 0 1-3.1 3.7M6.3 6.8C3.9 8.4 2.5 12 2.5 12s3.5 6 9.5 6c1.4 0 2.7-.3 3.8-.8"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 8-8M16 4l3 3M14 6l2 2"/>',
    external: '<path d="M14 4h6v6M20 4l-9 9M19 14v5H5V5h5"/>'
  };

  function icon(name, cls = '') {
    return `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ''}</svg>`;
  }

  function saveInfo() {
    const s = M.state;
    if (s.demo) return { label: '示例', cls: 'demo', title: '示例模式，不会写入存档' };
    if (s.saveState === 'saving') return { label: '保存中', cls: 'saving', title: '正在写入存档' };
    if (s.saveState === 'error') return { label: '保存失败', cls: 'error', title: '保存失败，请尽快导出 JSON 备份' };
    if (M.storage.mode === 'cloud' && M.cloud) {
      if (M.cloud.state.status === 'conflict') return { label: '同步冲突', cls: 'error', title: '本机与云端均已保留，请在设置中查看。' };
      if (['pending', 'offline_pending', 'error'].includes(M.cloud.state.status)) return { label: '待同步', cls: 'saving', title: '记录保存在当前浏览器，等待连接或处理。' };
      if (M.cloud.state.status === 'offline') return { label: '离线', cls: 'local', title: '当前显示浏览器中保存的云端副本。' };
      if (M.cloud.state.status === 'remote_changed') return { label: '有新记录', cls: 'saving', title: '其他设备有更新，当前编辑结束后会再次检查。' };
      if (M.cloud.recoveries().length) return { label: '有本机副本', cls: 'saving', title: '本浏览器保留了其他未确认的修改，可在设置中查看和下载。' };
      return { label: '已同步', cls: 'saved', title: '已同步到云端。' };
    }
    if (M.storage.mode === 'local') {
      const host = window.location && window.location.hostname;
      const localHost = !host || host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
      return { label: '本地', cls: 'local', title: localHost ? '浏览器本地模式；双击“启动 MORROW.bat”启用文件存档' : '当前仅保存在本设备；点击设置并登录以使用云端同步' };
    }
    return { label: '已存', cls: 'saved', title: '已保存到 data/archive.json' };
  }

  function dateLockup(iso, options = {}) {
    const d = M.parseISO(iso);
    const idx = M.weekdayIndex(iso);
    const size = options.size || 'lg';
    return `<div class="date-lockup ${size}">
      <div class="date-num">${M.pad(d.getDate())}</div>
      <div class="date-aside">
        <div class="date-month">${M.MONTHS_EN[d.getMonth()]} <span>${d.getFullYear()}</span></div>
        <div class="date-week">${M.WEEKDAYS_FULL[idx]}<i></i>${M.WEEKDAYS_CN[idx]}</div>
      </div>
    </div>`;
  }

  function shell(content, route) {
    const s = M.state;
    const active = ['plan', 'today', 'archive', 'review', 'finance'].includes(route.name) ? route.name : 'archive';
    const nav = [
      ['plan', '今夜', 'moon', '计划明天'],
      ['today', '今日', 'sun', '执行今天'],
      ['archive', '日签', 'archive', '日签墙'],
      ['review', '回顾', 'chart', '日、周、月、年回顾'],
      ['finance', '账本', 'wallet', '独立记账与财务回顾']
    ];
    const info = saveInfo();
    const currentTheme = s.data.settings.theme;
    const themeIcon = currentTheme === 'night' ? 'sun' : currentTheme === 'auto' ? 'sparkle' : 'moon';
    const themeLabel = currentTheme === 'night' ? '切回纸本' : currentTheme === 'auto' ? '自动昼夜' : '切到夜色';

    return `<div class="shell">
      <aside class="rail no-print">
        <a class="brand" href="#/today" aria-label="MORROW 明日 · 回到今日">
          <span class="brand-letter">M</span>
          <span class="brand-dot"></span>
          <span class="brand-name">MORROW</span>
        </a>
        <nav class="rail-nav" aria-label="主导航">
          ${nav
            .map(
              ([id, label, ic, title]) => `<a class="rail-link ${active === id ? 'active' : ''}" href="#/${id}" title="${title}" ${active === id ? 'aria-current="page"' : ''}>
                ${icon(ic)}<span>${label}</span>
              </a>`
            )
            .join('')}
        </nav>
        <div class="rail-foot">
          <button class="rail-tool" data-action="toggle-theme" title="${themeLabel}" aria-label="${themeLabel}">${icon(themeIcon)}</button>
          <button class="rail-tool" data-action="open-settings" title="设置" aria-label="设置">${icon('settings')}</button>
          <button class="rail-tool" data-action="open-shortcuts" title="快捷键" aria-label="快捷键">${icon('command')}</button>
          <div class="save-indicator ${info.cls}" title="${a(info.title)}" data-role="save-indicator"><i></i><span>${info.label}</span></div>
        </div>
      </aside>

      <div class="stage">
        <header class="mobile-top no-print">
          <a class="mobile-brand" href="#/today"><span class="brand-letter">M</span><span>MORROW</span></a>
          <div class="mobile-tools">
            <button type="button" class="save-indicator ${info.cls}" data-role="save-indicator" data-action="open-settings" title="${a(info.title)}" aria-label="${a(info.title)}"><i></i><span>${info.label}</span></button>
            <button class="icon-btn" data-action="toggle-theme" aria-label="切换主题">${icon(themeIcon)}</button>
            <button class="icon-btn" data-action="open-settings" aria-label="设置">${icon('settings')}</button>
          </div>
        </header>
        ${s.demo ? `<div class="demo-banner no-print"><span>示例模式 · 这些是演示数据，不会写入你的存档</span><a href="?">退出示例</a></div>` : ''}
        ${!s.demo && M.storage.mode === 'local' && M.cloud?.useRemoteReview?.() ? `<div class="connection-strip no-print"><span>记录仅保存在此浏览器</span><button class="text-btn" data-action="open-settings" data-section="connection">登录同步 ${icon('arrowRight')}</button></div>` : ''}
        <main class="view" id="view">${content}</main>
      </div>

      <nav class="mobile-nav no-print" aria-label="移动导航">
        ${nav
          .map(
            ([id, label, ic]) => `<a class="mobile-link ${active === id ? 'active' : ''}" href="#/${id}" ${active === id ? 'aria-current="page"' : ''}>${icon(ic)}<span>${label}</span></a>`
          )
          .join('')}
      </nav>
    </div>`;
  }

  function pageHead(options) {
    const { kicker, title, sub, date, tools = '', compact = false } = options;
    return `<header class="masthead ${compact ? 'compact' : ''}">
      <div class="masthead-top">
        <div class="kicker"><span class="kicker-line"></span>${kicker}</div>
        <div class="masthead-tools">${tools}</div>
      </div>
      <div class="masthead-body ${date ? '' : 'no-date'}">
        ${date ? dateLockup(date) : ''}
        <div class="title-block">
          <h1>${title}</h1>
          ${sub ? `<p class="head-sub">${sub}</p>` : ''}
        </div>
      </div>
    </header>`;
  }

  function dateStepper(iso) {
    return `<div class="date-stepper no-print">
      <button class="icon-btn" data-action="prev-date" aria-label="前一天">${icon('chevronLeft')}</button>
      <label class="plan-date-picker"><span>选择日期</span><input type="date" data-plan-date value="${a(iso)}" aria-label="选择计划日期"></label>
      <button class="icon-btn" data-action="next-date" aria-label="后一天">${icon('chevronRight')}</button>
    </div>`;
  }

  function planTools(iso, day) {
    const tomorrow = M.addDays(M.todayISO(), 1);
    const isTomorrow = iso === tomorrow;
    const planned = Boolean(day.plannedAt);
    // Planning tomorrow can happen at noon. Only late in the evening does the
    // button get to suggest going to bed.
    const hour = new Date().getHours();
    const late = hour >= 21 || hour < 4;
    const pending = isTomorrow ? (late ? '写好了 · 去睡觉' : '明天计划写好了') : '保存这一天';
    return `${dateStepper(iso)}
      ${!isTomorrow ? `<a class="btn ghost small" href="#/plan/${tomorrow}" aria-label="回到明天" title="回到明天">${icon('refresh')}<span>回到明天</span></a>` : ''}
      <button class="btn primary ${planned ? 'is-done' : ''}" data-action="mark-planned" aria-label="${planned ? '计划已写好' : pending}">
        ${icon(planned ? 'check' : 'pen')}<span>${planned ? '计划已写好' : pending}</span>
      </button>`;
  }

  function mobileSectionNav(items) {
    return `<nav class="mobile-section-nav" aria-label="页面内容">${items.map(([id, label]) => `<button type="button" data-mobile-section="${a(id)}" aria-pressed="false">${h(label)}</button>`).join('')}</nav>`;
  }

  function domainChipSelect(task) {
    const d = M.domain(task.domain);
    return `<label class="domain-chip" style="--d:${d.color};--dn:${d.night}" title="切换领域">
      <span class="dot"></span><span>${h(d.short)}</span>
      <select data-field="domain" aria-label="领域">
        ${d.archived ? `<option value="${a(d.id)}" selected>${h(d.name)}（已移除）</option>` : ''}
        ${M.DOMAINS.map((x) => `<option value="${x.id}" ${x.id === task.domain ? 'selected' : ''}>${h(x.name)}</option>`).join('')}
      </select>
    </label><button type="button" class="text-btn task-add-domain" data-action="add-domain-inline" aria-label="为这项安排添加领域">＋</button>`;
  }

  function mainSlot(day, index) {
    const task = (day.tasks || []).find((t) => t.main === index);
    const placeholders = ['最重要的一件事', '第二件，让明天更踏实', '第三件，留一点期待'];
    if (!task) {
      return `<div class="main-slot is-empty">
        <span class="slot-index">0${index + 1}</span>
        <span class="slot-empty-dot"></span>
        <input class="slot-title main-new" data-slot="${index}" data-date="${day.date}" data-focus-key="main-${day.date}-${index}" placeholder="${placeholders[index]}" autocomplete="off" aria-label="主线 ${index + 1}">
        <span class="slot-hint">回车添加</span>
      </div>`;
    }
    const d = M.domain(task.domain);
    const title = h(task.title);
    return `<div class="main-slot has-task ${task.done ? 'is-done' : ''}" data-task-id="${task.id}" data-date="${day.date}">
      <span class="slot-index">0${index + 1}</span>
      <button class="check ${task.done ? 'checked' : ''}" data-action="toggle-task" data-id="${task.id}" data-date="${day.date}" aria-label="${task.done ? '取消完成' : '完成'}">${icon('check')}</button>
      <div class="slot-content">
        <input class="slot-title" data-field="title" data-focus-key="title-${task.id}" value="${a(title)}" placeholder="${placeholders[index]}" autocomplete="off" aria-label="主线标题">
        <div class="slot-meta">
          ${domainChipSelect(task)}
          <span class="meta-sep"></span>
          <label class="mini-field"><input type="number" min="0" max="600" step="5" data-field="duration" value="${task.duration || ''}" aria-label="时长"><span>min</span></label>
          <span class="meta-sep"></span>
          <label class="mini-field time-field"><input type="time" data-field="start" value="${a(task.start || '')}" aria-label="开始时间"><span>${task.start ? '' : '时间'}</span></label>
          <button class="quiet-btn demote" data-action="unset-main" data-id="${task.id}" data-date="${day.date}" title="移出明日主线">${icon('starFilled')}</button>
          <span class="swipe-main-actions"><button type="button" class="quiet-btn" data-action="edit-task" aria-label="编辑主线">${icon('pen')}</button><button type="button" class="quiet-btn danger" data-action="delete-task" data-id="${task.id}" data-date="${day.date}" aria-label="删除主线">${icon('trash')}</button></span>
        </div>
      </div>
    </div>`;
  }

  function taskRow(task, day, options = {}) {
    const d = M.domain(task.domain);
    const notesOpen = M.state.ui.openNotes.has(task.id) || Boolean(task.notes);
    const movable = day.tasks.filter((item) => item.main === null);
    const position = movable.findIndex((item) => item.id === task.id);
    return `<div class="task-row ${task.done ? 'is-done' : ''}" data-task-id="${task.id}" data-date="${day.date}" style="--d:${d.color};--dn:${d.night}">
      <span class="drag-handle" draggable="true" title="拖动排序">${icon('grip')}</span>
      <button class="check ${task.done ? 'checked' : ''}" data-action="toggle-task" data-id="${task.id}" data-date="${day.date}" aria-label="${task.done ? '取消完成' : '完成'}">${icon('check')}</button>
      <div class="task-body">
        <div class="task-line">
          <input class="task-title" data-field="title" data-focus-key="title-${task.id}" value="${a(task.title)}" placeholder="一件小事" autocomplete="off" aria-label="任务标题">
          <div class="task-tools">
            <button class="quiet-btn" data-action="edit-task" data-id="${task.id}" data-date="${day.date}" aria-label="编辑任务">${icon('pen')}</button>
            <button class="quiet-btn ${task.notes ? 'has-note' : ''}" data-action="toggle-note" data-id="${task.id}" title="备注" aria-label="编辑备注">${icon('note')}</button>
            <button class="quiet-btn" data-action="set-main" data-id="${task.id}" data-date="${day.date}" title="设为明日主线" aria-label="设为明日主线">${icon('star')}</button>
            <button class="quiet-btn danger" data-action="delete-task" data-id="${task.id}" data-date="${day.date}" title="删除" aria-label="删除任务">${icon('trash')}</button>
          </div>
        </div>
        <div class="task-meta">
          ${domainChipSelect(task)}
          <span class="meta-sep"></span>
          <label class="mini-field"><input type="number" min="0" max="600" step="5" data-field="duration" value="${task.duration || ''}" aria-label="时长"><span>min</span></label>
          <span class="meta-sep"></span>
          <label class="mini-field time-field"><input type="time" data-field="start" value="${a(task.start || '')}" aria-label="开始时间"><span>${task.start ? '' : '时间'}</span></label>
          ${options.hideFocus ? '' : `<button class="inline-action" data-action="start-focus" data-id="${task.id}" data-date="${day.date}">${icon('play')}专注</button>`}
          <span class="task-reorder" aria-label="调整任务顺序">
            <button type="button" class="quiet-btn" data-action="move-task-up" data-id="${task.id}" data-date="${day.date}" aria-label="上移任务" ${position <= 0 ? 'disabled' : ''}>${icon('chevronUp')}</button>
            <button type="button" class="quiet-btn" data-action="move-task-down" data-id="${task.id}" data-date="${day.date}" aria-label="下移任务" ${position < 0 || position >= movable.length - 1 ? 'disabled' : ''}>${icon('chevronDown')}</button>
          </span>
        </div>
        ${notesOpen ? `<textarea class="task-notes" data-field="notes" data-focus-key="notes-${task.id}" rows="1" placeholder="补充一点细节…">${h(task.notes)}</textarea>` : ''}
      </div>
    </div>`;
  }

  function timelineSection(day, iso) {
    const scheduled = (day.tasks || []).filter((t) => t.start).sort((x, y) => (M.toMinutes(x.start) || 0) - (M.toMinutes(y.start) || 0));
    const unscheduled = (day.tasks || []).filter((t) => !t.start && !t.done);
    const totalScheduled = scheduled.reduce((sum, t) => sum + (Number(t.duration) || 0), 0);
    return `<section class="side-section timeline-section">
      <div class="side-head">
        <h3>时间轴</h3>
        <button class="text-btn" data-action="auto-schedule" data-date="${iso}">${icon('sparkle')}自动排程</button>
      </div>
      ${
        scheduled.length
          ? `<div class="timeline-list">
              ${scheduled
                .map((t) => {
                  const d = M.domain(t.domain);
                  return `<div class="timeline-item ${t.done ? 'is-done' : ''}" style="--d:${d.color};--dn:${d.night}">
                    <span class="timeline-time">${t.start}</span>
                    <span class="timeline-dot"></span>
                    <button class="timeline-title" data-action="reveal-task" data-id="${t.id}">${h(t.title)}</button>
                    <span class="timeline-mins">${M.minutesLabel(t.duration)}</span>
                    <button class="timeline-remove" data-action="clear-time" data-id="${t.id}" data-date="${iso}" title="移出时间轴">${icon('close')}</button>
                  </div>`;
                })
                .join('')}
            </div>`
          : `<div class="timeline-empty">
              ${['09:00', '12:00', '15:00', '18:00', '21:00']
                .map(
                  (t, i) => `<div class="ghost-row" style="--i:${i}"><span>${t}</span><i></i></div>`
                )
                .join('')}
              <p>时间还没有被占用。<br>先写下三件事，再一键排程。</p>
            </div>`
      }
      <div class="timeline-foot">
        <span>${scheduled.length ? `${scheduled.length} 项已定时 · ${M.minutesLabel(totalScheduled)}` : '尚未安排时间'}</span>
        ${unscheduled.length ? `<span>${unscheduled.length} 项待排</span>` : ''}
      </div>
    </section>`;
  }

  function domainSection(iso) {
    const week = M.weekStats(M.state.data, iso);
    return `<section class="side-section domain-section">
      <div class="side-head">
        <h3>本周领域</h3>
        <span class="side-note">${M.formatWeekRange(iso)}</span>
      </div>
      <div class="domain-bars">
        ${M.DOMAINS.map((d) => {
          const done = week.byDomain[d.id].done;
          const goal = Number(M.state.data.settings.goals[d.id]) || 0;
          const pct = goal ? Math.min(100, Math.round((done / goal) * 100)) : 0;
          return `<div class="domain-bar-row" style="--d:${d.color};--dn:${d.night}">
            <span class="domain-name"><i></i>${h(d.short)}</span>
            <span class="domain-track"><i style="width:${pct}%"></i></span>
            <span class="domain-value">${M.minutesLabel(done)}<em>${goal ? `/ ${M.minutesLabel(goal)}` : ''}</em></span>
          </div>`;
        }).join('')}
      </div>
      <p class="side-footnote">目标可在设置里调整 · 只统计已完成</p>
    </section>`;
  }

  function capacitySection(day) {
    const stats = M.dayStats(day);
    const capacity = M.state.data.settings.dailyCapacity;
    const pct = Math.min(120, Math.round((stats.planned / capacity) * 100));
    const segments = M.DOMAINS.map((d) => ({
      d,
      mins: (day.tasks || []).filter((t) => t.domain === d.id).reduce((sum, t) => sum + (Number(t.duration) || 0), 0)
    })).filter((x) => x.mins > 0);
    const total = segments.reduce((sum, x) => sum + x.mins, 0) || 1;
    const quote = [
      '留白，也是计划的一部分。',
      '先做重要的，再做紧急的。',
      '明天的你，会感谢今晚的自己。',
      '把力气，留给真正想做的事。'
    ][((M.diffDays('2026-01-01', day.date) % 4) + 4) % 4];
    return `<section class="side-section capacity-section">
      <div class="side-head"><h3>明天的容量</h3><span class="side-note">${stats.total} 项</span></div>
      <div class="capacity-number"><strong>${M.minutesLabel(stats.planned)}</strong><span>计划 / ${M.minutesLabel(capacity)} 可用</span></div>
      <div class="capacity-track ${pct > 100 ? 'is-over' : ''}">
        ${segments.map(({ d, mins }) => `<i style="width:${Math.min(100, (mins / capacity) * 100)}%;background:${d.color}" title="${h(d.name)} ${M.minutesLabel(mins)}"></i>`).join('')}
      </div>
      <p class="capacity-note">${stats.planned === 0 ? '还是一片空白，慢慢来。' : pct > 100 ? '排得有点满，给自己留一点呼吸。' : `大约还能留白 ${M.minutesLabel(Math.max(0, capacity - stats.planned))}。`}</p>
      <p class="side-quote">“${quote}”</p>
    </section>`;
  }

  function carryoverPrompt(iso) {
    const previous = M.state.data.days[M.addDays(iso, -1)];
    const current = M.state.data.days[iso];
    const count = M.carryoverCandidates(previous, current).length;
    if (!count) return '';
    return `<aside class="carry-card" aria-label="延续前一天的安排">
      <span class="carry-icon">${icon('sparkle')}</span>
      <div class="carry-copy"><strong>有些事，可以留到这一天继续。</strong><span>前一天还有 ${count} 项未完成，带过来后可自由调整。</span></div>
      <button class="carry-button" data-action="carry-yesterday" data-date="${iso}">继续这些事 ${icon('arrowRight')}</button>
    </aside>`;
  }

  views.plan = function (route) {
    const iso = route.date;
    const day = M.state.data.days[iso];
    const stats = M.dayStats(day);
    const tomorrow = M.addDays(M.todayISO(), 1);
    const isTomorrow = iso === tomorrow;
    const isFuture = iso > M.todayISO();
    const kicker = isTomorrow ? 'TONIGHT · 今夜' : iso === M.todayISO() ? 'TODAY · 今日' : 'PLANNING · 计划';
    const title = isTomorrow
      ? '把明天，<em>写成一张日签</em>。'
      : iso === M.todayISO()
        ? '把今天，<em>重新安排一下</em>。'
        : isFuture
          ? '提前写下<em>这一天的计划</em>。'
          : '补写这一天的<em>计划</em>。';
    const sub = `${M.formatDateFull(iso)} · ${stats.total ? `已有 ${stats.total} 项安排，预计 ${M.minutesLabel(stats.planned)}` : '还没有安排，先写下一件最重要的事'}`;
    const content = `${pageHead({ kicker, title, sub, date: iso, tools: planTools(iso, day) })}
      <div data-mobile-group="plan" data-mobile-default="tasks">
      ${mobileSectionNav([['tasks', '安排'], ['details', '时间与领域']])}
      <div class="plan-grid">
        <div class="plan-main" data-mobile-panel="tasks">
          <section class="section main-section">
            <div class="section-head"><h2>${isTomorrow ? '明日三件事' : '这一天的主线'}</h2><span class="section-note">先定主线，再填缝隙</span></div>
            <div class="main-slots">${[0, 1, 2].map((i) => mainSlot(day, i)).join('')}</div>
          </section>

          ${carryoverPrompt(iso)}

          <section class="section tasks-section">
            <div class="section-head">
              <h2>其余安排</h2>
              <div class="section-tools">
                <span class="section-note">${stats.total - (day.tasks || []).filter((t) => t.main !== null).length} 项 · ${M.minutesLabel((day.tasks || []).filter((t) => t.main === null).reduce((sum, t) => sum + (Number(t.duration) || 0), 0))}</span>
                <button class="text-btn" data-action="copy-yesterday" data-date="${iso}" title="把昨天的安排复制到今天">${icon('copy')}套用昨天</button>
              </div>
            </div>
            <div class="task-list" data-dropzone>
              ${(day.tasks || []).filter((t) => t.main === null).map((t) => taskRow(t, day)).join('')}
            </div>
            ${
              (day.tasks || []).length === 0
                ? `<div class="quick-starts">
                    <p>从一件小事开始</p>
                    <div class="quick-chips">
                      <button data-action="quick-add" data-title="读三篇论文" data-domain="research" data-duration="60">读三篇论文</button>
                      <button data-action="quick-add" data-title="钢琴 30 分钟" data-domain="piano" data-duration="30">钢琴 30 分钟</button>
                      <button data-action="quick-add" data-title="法语听力" data-domain="french" data-duration="20">法语听力</button>
                      <button data-action="quick-add" data-title="网球训练" data-domain="tennis" data-duration="60">网球训练</button>
                    </div>
                  </div>`
                : ''
            }
            <form class="quick-add" data-role="quick-form" data-date="${iso}" autocomplete="off">
              <span class="quick-plus">${icon('plus')}</span>
              <input data-role="quick-input" data-focus-key="quick-${iso}" placeholder="添加安排，试试：钢琴 45m 20:30 哈农" aria-label="快速添加任务">
              <span class="quick-preview" data-role="quick-preview"></span>
              <button class="quick-submit" type="submit" aria-label="添加安排">添加 ${icon('arrowRight')}</button>
            </form>
            <div class="syntax-hint">快速添加：${hint('在输入框里直接写，例如「钢琴 45m 20:30 哈农」。#研究 / @钢琴 指定领域，45m / 1.5h 指定时长，20:30 指定开始时间。')}</div>
          </section>

          <section class="intention-section">
            <div class="intention-head"><span>${isTomorrow ? '给明天的一句话' : '给这一天的一句话'}</span><span class="hand-star">✳</span></div>
            <textarea class="intention-input hand" data-field="intention" data-date="${iso}" data-focus-key="intention-${iso}" rows="2" placeholder="这一天，我想……">${h(day.intention)}</textarea>
          </section>
        </div>

        <aside class="plan-side" data-mobile-panel="details">
          ${timelineSection(day, iso)}
          ${domainSection(iso)}
          ${capacitySection(day)}
        </aside>
      </div></div>`;
    return shell(content, route);
  };

  function sealStamp(iso, time, size = '') {
    const d = M.parseISO(iso);
    const date = `${d.getFullYear()}.${M.pad(d.getMonth() + 1)}.${M.pad(d.getDate())}`;
    return `<div class="seal-stamp ${size}" aria-label="已封存">
      <span class="seal-top">MORROW · 明日</span>
      <span class="seal-main">已封存</span>
      <span class="seal-date">${date}${time ? ` · ${time}` : ''}</span>
    </div>`;
  }

  function progressRing(stats) {
    const r = 43;
    const c = 2 * Math.PI * r;
    const dash = (c * stats.rate) / 100;
    return `<div class="progress-ring-wrap">
      <svg class="progress-ring" viewBox="0 0 110 110" aria-hidden="true">
        <circle class="ring-bg" cx="55" cy="55" r="${r}"></circle>
        <circle class="ring-fill" cx="55" cy="55" r="${r}" stroke-dasharray="${dash} ${c}" transform="rotate(-90 55 55)"></circle>
      </svg>
      <div class="ring-label"><strong>${stats.done}<span>/${stats.total}</span></strong><em>完成</em></div>
    </div>`;
  }

  function executionRow(task, day, compact = false) {
    const d = M.domain(task.domain);
    return `<div class="exec-row ${task.done ? 'is-done' : ''} ${compact ? 'compact' : ''}" data-task-id="${task.id}" data-date="${day.date}" style="--d:${d.color};--dn:${d.night}">
      <button class="check ${task.done ? 'checked' : ''}" data-action="toggle-task" data-id="${task.id}" data-date="${day.date}" aria-label="${task.done ? '取消完成' : '完成'}">${icon('check')}</button>
      <div class="exec-body">
        <div class="exec-title">${h(task.title)}</div>
        <div class="exec-meta">
          <span class="exec-domain"><i></i>${h(d.short)}</span>
          <span>${M.minutesLabel(task.duration)}</span>
          ${task.start ? `<span>${h(task.start)}</span>` : ''}
          ${task.notes ? `<span class="exec-note">${h(task.notes)}</span>` : ''}
        </div>
      </div>
      ${task.done ? '' : `<button class="exec-play" data-action="start-focus" data-id="${task.id}" data-date="${day.date}" title="${task.focusSession ? '继续专注' : '开始专注'}" aria-label="${task.focusSession ? '继续专注' : '开始专注'} · ${a(task.title)}">${icon('play')}</button>`}
    </div>`;
  }

  function nextTask(day) {
    return M.pickNextTask(day, M.state.ui.selectedTodayTask);
  }

  function journeySection(day, selected) {
    const tasks = day.tasks || [];
    const done = tasks.filter((task) => task.done).length;
    const ordered = [...tasks].sort((x, y) => {
      const mx = x.main == null ? 9 : x.main;
      const my = y.main == null ? 9 : y.main;
      return mx - my || (x.order || 0) - (y.order || 0);
    });
    return `<section class="journey" aria-labelledby="journey-heading">
      <div class="journey-head">
        <div><span class="journey-eyebrow">A LITTLE AT A TIME · 一步一步来</span><h2 id="journey-heading">今天的旅程</h2><p>${tasks.length ? '按自己的节奏走，点选想从哪里开始。' : '今天是空白的，想做什么都可以慢慢写下来。'}</p></div>
        <div class="journey-count"><strong>${done}</strong><span> / ${tasks.length}<small>已完成</small></span></div>
      </div>
      ${tasks.length ? `<div class="journey-track" role="progressbar" aria-label="今日完成进度" aria-valuemin="0" aria-valuemax="${tasks.length}" aria-valuenow="${done}">${ordered.map((task) => `<span class="journey-segment ${task.done ? 'is-done' : ''}" style="--journey-color:${M.domain(task.domain).color}"></span>`).join('')}</div>
      <div class="journey-steps" aria-label="选择此刻想做的事">${ordered.map((task) => {
        const d = M.domain(task.domain);
        return task.done
          ? `<span class="journey-step is-done" style="--journey-color:${d.color}">${icon('check')}<span>${h(task.title)}</span></span>`
          : `<button class="journey-step ${selected && task.id === selected.id ? 'is-current' : ''}" style="--journey-color:${d.color}" data-action="choose-today-task" data-id="${a(task.id)}" data-focus-key="journey-${a(task.id)}" aria-pressed="${Boolean(selected && task.id === selected.id)}"><i></i><span>${h(task.title)}</span></button>`;
      }).join('')}</div>` : `<a class="journey-empty-link" href="#/plan/${day.date}">写下今天的第一件事 ${icon('arrowRight')}</a>`}
    </section>`;
  }

  function taskTimeLabel(start, date) {
    if (!start) return '未定时';
    if (!/^\d{2}:\d{2}$/.test(start)) return '未定时';
    if (date && date !== M.todayISO()) return `${start} 开始`;
    const now = new Date();
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    return (M.toMinutes(start) || 0) < nowMinutes ? `${start} 已过` : `${start} 开始`;
  }

  function todayDomainSection(day) {
    const stats = M.dayStats(day);
    const rows = M.DOMAINS.map((d) => ({ d, done: stats.byDomain[d.id].done })).filter((x) => x.done > 0);
    const max = Math.max(...rows.map((x) => x.done), 1);
    return `<section class="side-section today-domain-section">
      <div class="side-head"><h3>已完成安排</h3><span class="side-note">${M.minutesLabel(stats.doneMinutes)}</span></div>
      ${
        rows.length
          ? `<div class="today-domain-list">
              ${rows
                .map(
                  ({ d, done }) => `<div class="today-domain-row" style="--d:${d.color};--dn:${d.night}">
                    <span class="domain-name"><i></i>${h(d.short)}</span>
                    <span class="today-domain-track"><i style="width:${(done / max) * 100}%"></i></span>
                    <span class="domain-value">${M.minutesLabel(done)}</span>
                  </div>`
                )
                .join('')}
            </div>`
          : `<p class="side-empty">还没有完成的投入。<br>先专注于眼前这一件。</p>`
      }
    </section>`;
  }

  function greeting() {
    const hour = new Date().getHours();
    if (hour < 5) return '夜深了';
    if (hour < 11) return '早上好';
    if (hour < 14) return '中午好';
    if (hour < 18) return '下午好';
    return '晚上好';
  }

  views.today = function (route) {
    const iso = M.todayISO();
    const day = M.state.data.days[iso];
    const stats = M.dayStats(day);
    const next = nextTask(day);
    const sealed = Boolean(day.sealed);
    const name = String(M.state.data.me.name || '').trim();
    const hello = name ? `${greeting()}，${h(name)}` : greeting();
    const title = !stats.total
      ? `${hello}。<em>今天想做点什么？</em>`
      : stats.open === 0
        ? '今天的事，<em>都做完了</em>。'
        : `${hello}。<em>按照自己的节奏来</em>。`;
    const sub = `${M.formatDateFull(iso)} · 已完成安排 ${M.minutesLabel(stats.doneMinutes)} / 计划 ${M.minutesLabel(stats.planned)}`;
    const tools = `<a class="btn ghost small" href="#/review/day/${iso}">${icon('chart')}<span>今日回顾</span></a><a class="btn ghost small" href="#/plan/${iso}" aria-label="编辑计划" title="编辑计划">${icon('pen')}<span>编辑计划</span></a>
      <button class="btn primary seal-trigger ${sealed ? 'is-done' : ''}" data-action="seal-day" data-date="${iso}" aria-label="${sealed ? '已封存' : '封存今天'}" ${!M.hasContent(day) ? 'disabled' : ''}>
        ${icon('archive')}<span>${sealed ? '已封存' : '封存今天'}</span>
      </button>`;
    const pendingFocus = next?.focusSession;
    const remaining = pendingFocus && Number.isFinite(pendingFocus.remainingMs) && Number.isFinite(pendingFocus.totalMs)
      ? M.clamp(pendingFocus.paused || !Number.isFinite(pendingFocus.startedAt) ? pendingFocus.remainingMs : pendingFocus.totalMs - (Date.now() - pendingFocus.startedAt), 0, pendingFocus.totalMs) : null;
    const nextPanel = next
      ? `<section class="now-panel">
          <div class="now-copy">
            <div class="kicker now-kicker"><span class="live-dot"></span>YOUR MOMENT · 此刻</div>
            <h2 class="now-title">${h(next.title)}</h2>
            <div class="now-meta">
              <span class="domain-static" style="--d:${M.domain(next.domain).color};--dn:${M.domain(next.domain).night}"><i></i>${h(M.domain(next.domain).name)}</span>
              <span>${remaining === null ? M.minutesLabel(next.duration) : remaining ? `还剩 ${formatTimer(remaining)}` : '本轮计时结束'}</span>
              <span>${taskTimeLabel(next.start, iso)}</span>
            </div>
            <div class="now-actions">
              <button class="btn primary" data-action="start-focus" data-id="${next.id}" data-date="${iso}">${icon('play')}${remaining === null ? '开始专注' : remaining ? '继续专注' : '查看计时'}</button>
              <button class="btn ghost" data-action="toggle-task" data-id="${next.id}" data-date="${iso}">${icon('check')}标记完成</button>
              <a class="text-link" href="#/plan/${iso}">调整计划 ${icon('arrowRight')}</a>
            </div>
          </div>
          <div class="now-side">
            ${progressRing(stats)}
            <div class="now-figures">
              <div><strong>${M.minutesLabel(stats.doneMinutes)}</strong><span>已完成安排</span></div>
              <div><strong>${stats.open}</strong><span>可继续</span></div>
            </div>
          </div>
        </section>`
      : `<section class="now-panel now-empty ${stats.total ? 'all-done' : ''}">
          <div class="now-copy">
            <div class="kicker now-kicker">${stats.total ? 'CLEAR · 清空' : 'BLANK · 空白'}</div>
            <h2 class="now-title">${stats.total ? '今天没有未完成的事了。' : '今天还没有安排。'}</h2>
            <p class="now-sub">${stats.total ? '可以合上电脑，去散个步。剩下的时间是你的。' : '可以从昨夜的计划开始，也可以现在写下第一件事。'}</p>
            <div class="now-actions">
              ${stats.total ? `<button class="btn ghost" data-action="seal-day" data-date="${iso}" ${sealed ? 'disabled' : ''}>${icon('archive')}${sealed ? '已封存' : '封存今天'}</button>` : `<a class="btn primary" href="#/plan/${iso}">${icon('pen')}现在排一下</a><button class="btn ghost" data-action="copy-yesterday" data-date="${iso}">${icon('copy')}套用昨天</button>${M.state.demo ? '' : `<a class="text-link" href="?demo=1#/today">先看看示例 ${icon('arrowRight')}</a>`}`}
            </div>
          </div>
          <div class="now-side">${progressRing(stats)}</div>
        </section>`;

    const mainTasks = (day.tasks || []).filter((t) => t.main !== null && t.main !== undefined).sort((x, y) => x.main - y.main);
    const restTasks = (day.tasks || []).filter((t) => t.main === null || t.main === undefined);

    const content = `${pageHead({ kicker: `<span class="live-clock" data-clock>${new Date().toTimeString().slice(0, 5)}</span> TODAY · 今日`, title, sub, date: iso, tools })}
      <div data-mobile-group="today" data-mobile-default="journey">
      ${mobileSectionNav([['journey', '当前'], ['tasks', '安排'], ['reflection', '小结'], ['details', '时间线']])}
      <div data-mobile-panel="journey">${nextPanel}
      ${carryoverPrompt(iso)}
      ${journeySection(day, next)}</div>

      <div class="today-grid">
        <div class="today-main">
          <div data-mobile-panel="tasks"><section class="section today-list-section">
            <div class="section-head"><h2>今日主线</h2><span class="section-note">${mainTasks.filter((t) => t.done).length}/${mainTasks.length} 完成</span></div>
            <div class="today-exec-list">
              ${mainTasks.length ? mainTasks.map((t) => executionRow(t, day)).join('') : `<div class="small-empty">还没有主线。去计划里写下最重要的三件事。</div>`}
            </div>
          </section>

          ${
            restTasks.length
              ? `<section class="section today-list-section rest-section">
                  <div class="section-head"><h2>其余安排</h2><span class="section-note">${restTasks.length} 项</span></div>
                  <div class="today-exec-list">${restTasks.map((t) => executionRow(t, day, true)).join('')}</div>
                </section>`
              : ''
          }

          <form class="quick-add today-quick" data-role="quick-form" data-date="${iso}" autocomplete="off">
            <span class="quick-plus">${icon('plus')}</span>
            <input data-role="quick-input" data-focus-key="quick-${iso}" placeholder="随手加一项…" aria-label="快速添加任务">
            <span class="quick-preview" data-role="quick-preview"></span>
            <button class="quick-submit" type="submit" aria-label="添加安排">添加 ${icon('arrowRight')}</button>
          </form>

          </div><div data-mobile-panel="reflection"><section class="daily-note-section">
            <div class="intention-head"><span>今日小结</span><span class="hand-star">✳</span></div>
            <textarea class="daily-note-input" data-field="note" data-date="${iso}" data-focus-key="note-${iso}" rows="3" placeholder="今天发生了什么？有什么想记住的？">${h(day.note)}</textarea>
          </section>

          <section class="intention-note">
            <div class="intention-head"><span>昨夜留给今天的话</span><span class="hand-star">✳</span></div>
            ${day.intention ? `<blockquote class="hand">${h(day.intention)}</blockquote>` : `<p class="intention-empty">没有留言，也没关系。今天还长。</p>`}
          </section>

          <section class="seal-zone ${sealed ? 'is-sealed' : ''}">
            <div class="seal-zone-copy">
              <div class="kicker">SEAL · 封存</div>
              <h3>${sealed ? '这一天，已经收好了。' : '把今天，收进日签墙。'}</h3>
              <p>${sealed ? '以后回看时，它会是一张完整的日签。' : '封存不会锁住这一天，只是给它一个漂亮的句点。'}</p>
            </div>
            <div class="seal-zone-action">
              ${sealed ? sealStamp(iso, day.sealedAt ? new Date(day.sealedAt).toTimeString().slice(0, 5) : '') : `<button class="seal-button" data-action="seal-day" data-date="${iso}" ${!M.hasContent(day) ? 'disabled' : ''}><span class="seal-button-inner">封存<br>今天</span></button>`}
              ${sealed ? `<button class="text-btn" data-action="print-day" data-date="${iso}">${icon('print')}打印日签</button>` : ''}
              ${sealed ? `<button class="text-btn" data-action="unseal-day" data-date="${iso}">取消封存</button>` : ''}
            </div>
          </section></div>
        </div>

        <aside class="today-side" data-mobile-panel="details">
          ${timelineSection(day, iso)}
          ${todayDomainSection(day)}
          <section class="side-section today-quote-section">
            <p class="side-quote">“慢一点，做深一点。<br>今天只需要赢一次。”</p>
          </section>
        </aside>
      </div></div>`;
    return shell(content, route);
  };

  function countLockup(count, top, bottom) {
    return `<div class="date-lockup count-lockup">
      <div class="date-num">${M.pad(count)}</div>
      <div class="date-aside">
        <div class="date-month">${top}</div>
        <div class="date-week">${bottom}</div>
      </div>
    </div>`;
  }

  function truncate(text, len = 54) {
    const s = String(text || '').replace(/\s+/g, ' ').trim();
    return s.length > len ? `${s.slice(0, len)}…` : s;
  }

  function spectrum(day, className = '') {
    const items = M.DOMAINS.map((d) => ({
      d,
      mins: (day.tasks || []).filter((t) => t.domain === d.id).reduce((sum, t) => sum + (Number(t.duration) || 0), 0)
    })).filter((x) => x.mins > 0);
    const total = items.reduce((sum, x) => sum + x.mins, 0);
    if (!total) return `<div class="spectrum ${className} is-empty"></div>`;
    return `<div class="spectrum ${className}" aria-hidden="true">
      ${items.map(({ d, mins }) => `<i style="width:${(mins / total) * 100}%;background:${d.color}" title="${h(d.name)} ${M.minutesLabel(mins)}"></i>`).join('')}
    </div>`;
  }

  function archiveCard(day, index) {
    const stats = M.dayStats(day);
    const d = M.parseISO(day.date);
    const future = day.date > M.todayISO();
    const tasks = [...(day.tasks || [])].sort((x, y) => {
      const mx = x.main === null || x.main === undefined ? 9 : x.main;
      const my = y.main === null || y.main === undefined ? 9 : y.main;
      return mx - my;
    });
    const note = day.note || day.intention;
    return `<a class="day-card ${future ? 'is-future' : ''}" href="#/day/${day.date}" style="--i:${index};animation-delay:${Math.min(index, 10) * 38}ms">
      ${spectrum(day, 'card-spectrum')}
      <div class="card-top">
        <div class="card-date">
          <span class="card-day">${M.pad(d.getDate())}</span>
          <span class="card-date-meta">${M.MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}<br>${M.WEEKDAYS_EN[M.weekdayIndex(day.date)]} · ${M.WEEKDAYS_CN[M.weekdayIndex(day.date)]}</span>
        </div>
        ${day.sealed ? `<span class="mini-seal">封</span>` : ''}
      </div>
      <div class="card-tasks">
        ${
          tasks.length
            ? tasks
                .slice(0, 3)
                .map((t) => `<div class="card-task ${t.done ? 'is-done' : ''}"><i style="--d:${M.domain(t.domain).color};--dn:${M.domain(t.domain).night}"></i><span>${h(t.title)}</span></div>`)
                .join('')
            : `<p class="card-no-task">这一天没有安排任务</p>`
        }
        ${tasks.length > 3 ? `<span class="card-more">还有 ${tasks.length - 3} 项</span>` : ''}
      </div>
      <div class="card-foot">
        ${future
          ? `<span class="card-rate">计划<em>${stats.total} 项</em></span><span class="card-time">${M.minutesLabel(stats.planned)}<em>待发生</em></span>`
          : `<span class="card-rate">${stats.total ? `${stats.rate}%` : '—'}<em>完成</em></span><span class="card-time">${M.minutesLabel(stats.doneMinutes)}<em>投入</em></span>`}
      </div>
      ${note ? `<p class="card-note">${h(truncate(note, 46))}</p>` : ''}
    </a>`;
  }

  views.archive = function (route) {
    const data = M.state.data;
    const ui = M.state.ui;
    const all = M.archiveDays(data, { search: ui.archiveSearch, filter: ui.archiveFilter });
    const sealed = M.sealedCount(data);
    const monthKey = ui.archiveMonth || '';
    const months = [...new Set(all.map(day=>day.date.slice(0,7)))].sort().reverse();
    const totalMinutes = Object.values(data.days).reduce((sum, day) => sum + M.dayStats(day).doneMinutes, 0);
    const groups = [];
    const map = new Map();
    for (const day of all) {
      const key = day.date.slice(0, 7);
      if (monthKey && key !== monthKey) continue;
      if (!map.has(key)) {
        const arr = [];
        map.set(key, arr);
        groups.push([key, arr]);
      }
      map.get(key).push(day);
    }
    let cardIndex = 0;
    const grid = groups
      .map(([key, days]) => {
        const [year, month] = key.split('-');
        return `<section class="archive-month">
          <div class="month-head"><h2>${year} 年 ${Number(month)} 月</h2><span>${days.length} 张日签</span></div>
          <div class="archive-grid">${days.map((day) => archiveCard(day, cardIndex++)).join('')}</div>
        </section>`;
      })
      .join('');
    const tools = `<label class="archive-month-choice">月份<select data-archive-month><option value="">全部月份</option>${[...new Set([...(monthKey?[monthKey]:[]),...months])].map(m=>`<option value="${a(m)}" ${m===monthKey?'selected':''}>${h(m)}</option>`).join('')}</select></label><label class="search-box">${icon('search')}<input data-bind="archive-search" data-focus-key="archive-search" value="${a(ui.archiveSearch)}" placeholder="搜索任务、笔记、日期…" aria-label="搜索日签"></label>`;
    const content = `${pageHead({
      kicker: 'ARCHIVE · 日签墙',
      title: '日子，<em>有了形状</em>。',
      sub: `${M.formatDateFull(M.todayISO())} · 已封存 ${sealed} 天，已完成安排预计 ${M.minutesLabel(totalMinutes)}`,
      date: null,
      tools
    })}
      <div class="archive-toolbar">
        ${countLockup(sealed, 'DAYS SEALED', `${groups.reduce((n,g)=>n+g[1].length,0)} DAYS`)}
        <div class="archive-filters">
          <button class="filter-chip ${ui.archiveFilter === 'all' ? 'active' : ''}" data-action="filter-archive" data-filter="all">全部</button>
          ${M.DOMAINS.map((d) => `<button class="filter-chip ${ui.archiveFilter === d.id ? 'active' : ''}" data-action="filter-archive" data-filter="${d.id}" style="--d:${d.color};--dn:${d.night}"><i></i>${h(d.short)}</button>`).join('')}
        </div>
      </div>
      ${
        groups.length
          ? `<div class="archive-body">${grid}</div>`
          : `<div class="archive-empty">
              <div class="empty-glyph">${icon('archive')}</div>
              <h2>${monthKey || ui.archiveSearch || ui.archiveFilter !== 'all' ? '没有找到这一张。' : '日签墙还空着。'}</h2>
              <p>${monthKey || ui.archiveSearch || ui.archiveFilter !== 'all' ? '换一个关键词，或者看看全部日签。' : '从今晚开始，写下明天。一天一天，墙就会满起来。'}</p>
              ${monthKey || ui.archiveSearch || ui.archiveFilter !== 'all' ? `<button class="btn ghost" data-action="clear-archive-filter">清除筛选</button>` : `<a class="btn primary" href="#/plan">${icon('pen')}去写今夜的计划</a>`}
            </div>`
      }
      ${all.length ? `<footer class="archive-foot">共 ${all.length} 张日签 · 数据存在你自己的电脑里</footer>` : ''}`;
    return shell(content, route);
  };

  function posterTask(task) {
    const d = M.domain(task.domain);
    return `<div class="poster-task ${task.done ? 'is-done' : ''}" style="--d:${d.color};--dn:${d.night}">
      <span class="poster-check">${task.done ? icon('check') : ''}</span>
      <div class="poster-task-body">
        <span class="poster-task-title">${h(task.title)}</span>
        <span class="poster-task-meta">${h(d.name)}${task.duration ? ` · ${M.minutesLabel(task.duration)}` : ''}${task.start ? ` · ${h(task.start)}` : ''}</span>
        ${task.notes ? `<span class="poster-task-note">${h(task.notes)}</span>` : ''}
      </div>
    </div>`;
  }

  views.day = function (route) {
    const iso = route.date;
    const day = M.state.data.days[iso];
    const exists = day && M.hasContent(day);
    const d = M.parseISO(iso);
    const toolbar = `<div class="detail-toolbar no-print">
      <a class="text-link back-link" href="#/archive">${icon('chevronLeft')}日签墙</a>
      <div class="detail-actions">
        <a class="btn ghost small" href="#/review/day/${iso}">${icon('chart')}<span>回顾这天</span></a>
        <a class="btn ghost small" href="#/plan/${iso}" aria-label="编辑这天" title="编辑这天">${icon('pen')}<span>编辑这天</span></a>
        <button class="btn ghost small" data-action="print-day" data-date="${iso}" aria-label="打印这天" title="打印这天">${icon('print')}<span>打印</span></button>
      </div>
    </div>`;

    if (!exists) {
      const content = `${toolbar}
        <div class="day-missing">
          <span class="missing-date">${M.pad(d.getDate())}</span>
          <p class="kicker">${M.MONTHS_EN[d.getMonth()]} ${d.getFullYear()} · ${M.WEEKDAYS_CN[M.weekdayIndex(iso)]}</p>
          <h1>这一天，还是空白。</h1>
          <p>没有安排也没关系。你可以补写它，或者直接回到今天。</p>
          <div class="missing-actions"><a class="btn primary" href="#/plan/${iso}">${icon('pen')}补写这一天</a><a class="btn ghost" href="#/today">回到今天</a></div>
        </div>`;
      return shell(content, route);
    }

    const stats = M.dayStats(day);
    const mainTasks = (day.tasks || []).filter((t) => t.main !== null && t.main !== undefined).sort((x, y) => x.main - y.main);
    const restTasks = (day.tasks || []).filter((t) => t.main === null || t.main === undefined);
    const sealedTime = day.sealedAt ? new Date(day.sealedAt).toTimeString().slice(0, 5) : '';
    const isFuture = iso > M.todayISO();
    const domains = M.DOMAINS.map((dm) => ({ dm, done: stats.byDomain[dm.id].done })).filter((x) => x.done > 0);
    const maxDone = Math.max(...domains.map((x) => x.done), 1);

    const content = `${toolbar}
      <article class="day-poster" data-date="${iso}">
        <header class="poster-head">
          <div class="poster-date">
            <span class="poster-day">${M.pad(d.getDate())}</span>
            <div class="poster-date-meta">
              <span class="poster-month">${M.MONTHS_EN[d.getMonth()]}</span>
              <span class="poster-year">${d.getFullYear()}</span>
              <span class="poster-week">${M.WEEKDAYS_FULL[M.weekdayIndex(iso)]} · ${M.WEEKDAYS_CN[M.weekdayIndex(iso)]}</span>
            </div>
          </div>
          <div class="poster-status">
            ${day.sealed ? sealStamp(iso, sealedTime) : `<span class="status-live"><i></i>${iso > M.todayISO() ? '计划中' : '进行中'}</span>`}
          </div>
        </header>
        ${spectrum(day, 'poster-spectrum')}
        <div class="poster-grid">
          <div class="poster-main">
            ${mainTasks.length ? `<section class="poster-section"><h2>主线</h2>${mainTasks.map(posterTask).join('')}</section>` : ''}
            ${restTasks.length ? `<section class="poster-section"><h2>其余安排</h2>${restTasks.map(posterTask).join('')}</section>` : ''}
            ${!mainTasks.length && !restTasks.length ? `<p class="poster-empty">这一天没有安排任务，但留下了一些文字。</p>` : ''}
          </div>
          <aside class="poster-side">
            <div class="poster-stats">
              <div><strong>${isFuture ? '—' : `${stats.rate}%`}</strong><span>${isFuture ? '尚未发生' : '完成率'}</span></div>
               <div><strong>${M.minutesLabel(stats.doneMinutes)}</strong><span>已完成安排时长</span></div>
              <div><strong>${M.minutesLabel(stats.planned)}</strong><span>计划时长</span></div>
              <div><strong>${stats.done}/${stats.total}</strong><span>完成任务</span></div>
            </div>
            ${
              domains.length
                ? `<div class="poster-domains">
                    <h3>领域投入</h3>
                    ${domains
                      .map(
                        ({ dm, done }) => `<div class="poster-domain" style="--d:${dm.color};--dn:${dm.night}">
                          <span><i></i>${dm.name}</span><em>${M.minutesLabel(done)}</em>
                          <div class="poster-domain-track"><i style="width:${(done / maxDone) * 100}%"></i></div>
                        </div>`
                      )
                      .join('')}
                  </div>`
                : ''
            }
          </aside>
        </div>
        ${day.intention ? `<blockquote class="poster-intention"><span>给这一天的话</span>“${h(day.intention)}”</blockquote>` : ''}
        ${day.note ? `<section class="poster-note"><h2>今日小结</h2><p>${h(day.note).replace(/\n/g, '<br>')}</p></section>` : ''}
        <footer class="poster-footer"><span>MORROW · 明日</span><span>${day.sealed ? `封存于 ${day.sealedAt ? new Date(day.sealedAt).toLocaleString('zh-CN') : ''}` : '一张仍在生长的日签'}</span></footer>
      </article>`;
    return shell(content, route);
  };

  views.review = function (route) {
    if (route.period === 'range') return M.views.reviewCustom(route);
    if (route.period === 'history') return M.views.reviewHistory(route);
    const data = M.state.data;
    const type = route.period || 'week';
    const labels = { day: '日', week: '周', month: '月', year: '年' };
    const previousLabels = { day: '前一天', week: '上周', month: '上个月', year: '上一年' };
    const prompts = {
      day: ['今天原本想做什么，实际发生了什么？', '今天有什么值得珍惜或肯定？', '哪里遇到了阻碍，背后可能是什么原因？', '明天想尝试的一个具体行动是什么？'],
      week: ['这一周发生了什么，和原本的计划有哪些变化？', '哪些进展、体验或支持值得记住？', '哪些事情消耗了精力，原因是什么？', '下周想保留什么，或尝试改变哪一件事？'],
      month: ['这个月的重要事件与变化是什么？', '哪些收获或时刻对你有意义？', '反复出现的困难或规律是什么？', '下个月最值得尝试的调整是什么？'],
      year: ['这一年的重要阶段和转折是什么？', '哪些成长、关系或经历值得珍藏？', '这一年让你更了解自己的哪些需求？', '下一年想投入什么，又想为生活留出什么空间？']
    };
    const today = M.todayISO();
    const range = M.reviewPeriod(type, route.date || today);
    const stats = M.reviewStats(data, range.start, range.end, today);
    const previousRange = M.reviewPeriod(type, range.previous);
    const current = range.start <= today && today <= range.end;
    const future = range.start > today;
    const completedDays = current ? M.diffDays(range.start, today) : 0;
    const comparisonDays = current ? Math.min(completedDays, M.diffDays(previousRange.start, previousRange.end) + 1) : 0;
    const canCompareDates = !future && (!current || comparisonDays > 0);
    const previousEnd = current && comparisonDays ? M.addDays(previousRange.start, comparisonDays - 1) : previousRange.end;
    const comparisonEnd = current && comparisonDays ? M.addDays(range.start, comparisonDays - 1) : range.end;
    const emptyStats = { total: 0, done: 0, doneMinutes: 0, days: [], byDomain: {} };
    const comparisonStats = canCompareDates ? (current ? M.reviewStats(data, range.start, comparisonEnd, today) : stats) : emptyStats;
    const previous = canCompareDates ? M.reviewStats(data, previousRange.start, previousEnd, today) : emptyStats;
    const analysis = M.reviewAnalysis(stats, previous, today);
    const comparisonAnalysis = current ? M.reviewAnalysis(comparisonStats, previous, today) : analysis;
    const records = data.reviews || {};
    const reflection = (records[type] && records[type][range.start]) || {};
    const previousReflection = (records[type] && records[type][previousRange.start]) || {};
    const periodName = type === 'day' ? M.formatDateFull(range.start)
      : type === 'week' ? `${M.formatDateFull(range.start)} — ${M.formatDateFull(range.end)}`
      : type === 'month' ? `${M.parseISO(range.start).getFullYear()}年${M.parseISO(range.start).getMonth() + 1}月`
      : `${M.parseISO(range.start).getFullYear()}年`;
    const change = (value, old, formatter) => {
      if (future) return '未来周期暂不比较';
      if (!canCompareDates) return '暂无完整日期可比较';
      if (!comparisonStats.total) return '同期暂无任务记录';
      if (!previous.total) return '上一周期暂无任务记录';
      const diff = value - old;
      if (!diff) return current ? '同期与上一周期持平' : '与上一周期持平';
      return `${current ? '同期较上一周期' : '较上一周期'}${diff > 0 ? '增加' : '减少'} ${formatter(Math.abs(diff))}`;
    };
    const tools = `<div class="review-navigation">
      <div class="week-switcher">
        <button class="icon-btn" data-action="review-previous" aria-label="上一${labels[type]}">${icon('chevronLeft')}</button>
        <span class="week-switch-label">${h(periodName)}</span>
        <button class="icon-btn" data-action="review-next" aria-label="下一${labels[type]}">${icon('chevronRight')}</button>
      </div>
      <label class="review-date-picker">选择日期 <input type="date" data-review-date value="${a(route.anchor || range.start)}" aria-label="选择回顾日期"></label>
      ${!current ? `<a class="text-btn" href="#/review/${type}/${today}">回到当前${labels[type]}</a>` : ''}
    </div>`;
    const tabs = `<nav class="review-tabs" aria-label="回顾周期">${Object.entries(labels).map(([key, label]) =>
      `<a href="#/review/${key}/${route.anchor || range.start}" ${key === type ? 'aria-current="page"' : ''}>${label}回顾</a>`).join('')}</nav>`;
    const more = `<div class="range-shortcuts"><a href="#/review/range/${range.start}/${range.end}">自选时间段</a><a href="#/review/history">历史回顾</a></div>`;
    const metrics = `<div class="review-metrics review-metrics-new">
      <div class="metric-card"><span class="metric-label">完成的安排</span><strong class="metric-value">${stats.done}<em> / ${stats.total} 项</em></strong><span class="metric-delta">${stats.total ? `完成率 ${Number((stats.done * 100 / stats.total).toFixed(1))}%` : '还没有任务记录'}</span></div>
      <div class="metric-card"><span class="metric-label">完成安排的预计时长</span><strong class="metric-value">${M.minutesLabel(stats.doneMinutes)}</strong><span class="metric-delta">${change(comparisonStats.doneMinutes, previous.doneMinutes, M.minutesLabel)}</span></div>
      <div class="metric-card"><span class="metric-label">尚未完成</span><strong class="metric-value">${stats.open}<em> 项</em></strong><span class="metric-delta">可从下方查看具体安排</span></div>
      <div class="metric-card"><span class="metric-label">有内容的日子</span><strong class="metric-value">${stats.daysRecorded}<em> 天</em></strong><span class="metric-delta">按日签、安排与日回顾统计</span></div>
    </div>`;
    const percentageValue = (part, total) => total ? Math.max(0, Math.min(100, part * 100 / total)) : 0;
    const percentage = (part, total) => total ? `${Number(percentageValue(part, total).toFixed(1))}%` : '—';
    const minutesMedian = (value) => value === null ? '无记录' : `${Number(value.toFixed(1))} 分钟`;
    const chartRow = (label, value, detail, width, color = 'var(--red)') => `<div class="review-chart-row">
      <span class="review-chart-name">${h(label)}</span>
      <span class="review-chart-track ${width === null ? 'is-missing' : ''}" aria-hidden="true"><i style="width:${width === null ? 0 : Math.max(0, Math.min(100, width))}%;background:${color}"></i></span>
      <span class="review-chart-value"><strong>${h(value)}</strong>${detail ? `<small>${h(detail)}</small>` : ''}</span>
    </div>`;
    const displayedCurrent = canCompareDates ? comparisonStats : stats;
    const currentLabel = current && canCompareDates ? '本期可比日期' : '本期';
    const completionRow = (label, item) => chartRow(label,
      item.total ? `${item.done} / ${item.total} 项` : '无记录',
      item.total ? percentage(item.done, item.total) : '',
      item.total ? percentageValue(item.done, item.total) : null);
    const comparisonDifference = comparisonAnalysis.completionDifference;
    const comparisonLabel = comparisonDifference === null ? '' : comparisonDifference === 0 ? '与上期持平'
      : `较上期 ${comparisonDifference > 0 ? '+' : '−'}${Math.abs(comparisonDifference)} 个百分点`;
    const dateRange = (start, end) => start === end ? start : `${start} 至 ${end}`;
    const comparisonMethod = future ? '未来周期暂不比较。' : current
      ? (canCompareDates ? `本期 ${dateRange(range.start, comparisonEnd)}；上期 ${dateRange(previousRange.start, previousEnd)}。今天仍在进行，不纳入这组比较。` : '今天尚在进行，没有完整日期可用于同期比较。')
      : `本期 ${dateRange(range.start, range.end)}；上期 ${dateRange(previousRange.start, previousEnd)}。完整周期天数可能不同。`;
    const completionChart = `<article class="review-visual-card"><div class="review-visual-heading"><div><h3>完成情况</h3><p>${comparisonLabel || (future ? '未来周期暂无记录' : canCompareDates ? '按已记录的安排统计' : '当前周期还在进行')}</p></div><span>数量与比例</span></div>
      <div class="review-chart-rows">${completionRow(currentLabel, displayedCurrent)}${canCompareDates ? completionRow(current ? '上期相同天数' : '上一周期', previous) : ''}</div>
      <details class="review-chart-help"><summary>比较范围</summary><p>${h(comparisonMethod)} 未记录的活动不计入；每条安排分别统计。</p></details></article>`;
    const unfinished = [...analysis.pastOpen, ...analysis.todayOpen];
    const unfinishedTotal = unfinished.length;
    const pendingRow = (label, count) => chartRow(label, `${count} 项`, '', unfinishedTotal ? percentageValue(count, unfinishedTotal) : 0, 'var(--ink-2)');
    const unfinishedEvidence = unfinishedTotal ? `<details class="review-chart-help review-chart-drilldown"><summary>查看 ${unfinishedTotal} 项未完成安排</summary><div class="review-chart-task-list">${unfinished.map(({ date, task }) => `<a href="#/plan/${date}"><span>${h(task.title || '未命名安排')}</span><small>${date} · ${h(M.domain(task.domain).name)}</small></a>`).join('')}</div></details>` : '<p class="review-chart-hint">本周期没有未完成的已记录安排。</p>';
    const pendingChart = `<article class="review-visual-card"><div class="review-visual-heading"><div><h3>未完成安排</h3><p>按安排所属日期区分</p></div><span>${unfinishedTotal} 项</span></div>
      <div class="review-chart-rows">${pendingRow('过去日期', analysis.pastOpen.length)}${current ? pendingRow('今天', analysis.todayOpen.length) : ''}</div>
      ${unfinishedEvidence}<details class="review-chart-help"><summary>统计口径</summary><p>过去日期的安排按当前完成状态统计。今天可能仍在进行，未完成的原因需要结合实际情况判断。</p></details></article>`;
    const domainItems = Object.entries(stats.byDomain).filter(([, values]) => values.count > 0)
      .sort((a, b) => b[1].done - a[1].done || b[1].count - a[1].count);
    const timeRows = domainItems.map(([id, values]) => {
      const domain = M.domain(id);
      return chartRow(domain.name, M.minutesLabel(values.done), percentage(values.done, stats.doneMinutes), stats.doneMinutes ? percentageValue(values.done, stats.doneMinutes) : null, domain.color);
    });
    const timeChart = `<article class="review-visual-card"><div class="review-visual-heading"><div><h3>时间与领域</h3><p>已完成安排的预计时长</p></div><span>${M.minutesLabel(stats.doneMinutes)}</span></div>
      ${timeRows.length ? `<div class="review-chart-rows">${timeRows.slice(0, 5).join('')}</div>${timeRows.length > 5 ? `<details class="review-chart-help"><summary>查看其他 ${timeRows.length - 5} 个领域</summary><div class="review-chart-rows">${timeRows.slice(5).join('')}</div></details>` : ''}` : '<p class="review-chart-hint">完成安排后显示领域分布。</p>'}
      <details class="review-chart-help"><summary>统计口径</summary><p>百分比以已完成安排中填写的预计时长之和为分母。${stats.done - analysis.completedDurationCount > 0 ? `有 ${stats.done - analysis.completedDurationCount} 项已完成安排未填写正数时长。` : ''}没有可用时长时不计算占比。</p></details></article>`;
    const medianMax = Math.max(analysis.completedDurationMedian || 0, analysis.openDurationMedian || 0);
    const medianRow = (label, value, count) => chartRow(label, minutesMedian(value), `${count} 项`, value === null || !medianMax ? null : value / medianMax * 100, 'var(--green)');
    const durationChart = `<article class="review-visual-card"><div class="review-visual-heading"><div><h3>任务时长中位数</h3><p>已填写的预计时长</p></div><span>分钟</span></div>
      <div class="review-chart-rows">${medianRow('已完成', analysis.completedDurationMedian, analysis.completedDurationCount)}${medianRow('过去未完成', analysis.openDurationMedian, analysis.openDurationCount)}</div>
      <details class="review-chart-help"><summary>如何理解</summary><p>每行仅包含填写正数时长的安排。中位数是排序后的中间值，样本少时容易波动；两组可能来自不同任务，不能据此推断原因。</p></details></article>`;
    const completionDomains = Object.entries(analysis.domainCounts).sort((a, b) => b[1].total - a[1].total || M.domain(a[0]).name.localeCompare(M.domain(b[0]).name, 'zh-CN'));
    const domainCompletionRows = completionDomains.map(([id, counts]) => {
      const domain = M.domain(id);
      return chartRow(domain.name, `${counts.done} / ${counts.total} 项`, percentage(counts.done, counts.total), percentageValue(counts.done, counts.total), domain.color);
    });
    const domainCompletion = `<article class="review-visual-card is-wide"><div class="review-visual-heading"><div><h3>各领域完成情况</h3><p>每个领域已完成 / 已记录的安排</p></div><span>按项数统计</span></div>
      ${domainCompletionRows.length ? `<div class="review-chart-rows">${domainCompletionRows.slice(0, 6).join('')}</div>${domainCompletionRows.length > 6 ? `<details class="review-chart-help"><summary>查看其他 ${domainCompletionRows.length - 6} 个领域</summary><div class="review-chart-rows">${domainCompletionRows.slice(6).join('')}</div></details>` : ''}` : '<p class="review-chart-hint">有安排后显示各领域的完成情况。</p>'}
      <details class="review-chart-help"><summary>如何理解</summary><p>比例按每个领域已完成项数除以该领域总项数计算。每个领域的任务不同，记录较少时比例波动较大${current ? '，今天的安排仍在进行' : ''}。</p></details></article>`;
    const focusedTasks = stats.days.flatMap(({ day }) => (day.tasks || []).filter((task) => task.focusSession && Number.isFinite(task.focusSession.totalMs) && task.focusSession.totalMs > 0 && Number.isFinite(task.focusSession.remainingMs)));
    const focusedMinutes = Math.round(focusedTasks.reduce((sum, task) => {
      const session = task.focusSession;
      const remaining = session.paused || !Number.isFinite(session.startedAt) ? session.remainingMs : Math.max(0, session.totalMs - (Date.now() - session.startedAt));
      return sum + M.clamp(session.totalMs - remaining, 0, session.totalMs);
    }, 0) / 60000);
    const focusChart = `<article class="review-visual-card"><div class="review-visual-heading"><div><h3>实际专注</h3><p>专注计时中累计的时间</p></div><span>${M.minutesLabel(focusedMinutes)}</span></div><p class="review-chart-hint">${focusedTasks.length ? `来自 ${focusedTasks.length} 项有计时记录的安排，包含已完成和未完成。` : '开始专注后，这里会显示实际计时时长。'}</p></article>`;
    const observations = `<section class="review-analysis" aria-labelledby="review-analysis-title">
      <div class="review-analysis-head"><div><p class="review-kicker">基于记录自动计算</p><h2 id="review-analysis-title">一眼看懂这一${labels[type]}</h2></div><span>可展开说明与明细</span></div>
      <div class="review-visual-grid">${completionChart}${pendingChart}${timeChart}${focusChart}${durationChart}${domainCompletion}</div>
    </section>`;
    const evidence = M.reviewPeriodEvidence(data, type, range.start, range.end, today);
    const periodTitles = { day: current ? '今天的重点与负荷' : '这一天的重点与负荷', week: '这一周的每日节奏', month: '这个月的每周节奏', year: '这一年的每月节奏' };
    const periodDescriptions = { day: '安排中的主线与预计工作量', week: '每天已完成安排的预计时长', month: '每周有时长记录的完成日中位数', year: '每月有时长记录的完成日中位数' };
    const bucketLabel = (bucket) => type === 'week' ? M.formatMonthDay(bucket.start) : type === 'month' ? `${M.formatMonthDay(bucket.start)}—${M.formatMonthDay(bucket.end)}` : `${M.parseISO(bucket.start).getMonth() + 1}月`;
    const bucketMax = Math.max(1, ...evidence.buckets.map((bucket) => bucket.value || 0));
    const bucketRows = evidence.buckets.map((bucket) => {
      const value = bucket.value === null ? (bucket.future ? '未来' : bucket.recordedDays ? '无时长' : '无记录') : `${Number(bucket.value.toFixed(1))} 分钟`;
      const detail = bucket.recordedDays ? (type === 'week' ? `${bucket.done}/${bucket.total} 项` : `${bucket.timedDays} 个有时长的完成日${bucket.missingDurations ? ` · 缺时长 ${bucket.missingDurations} 项` : ''}`) : '';
      return chartRow(bucketLabel(bucket), value, detail, bucket.value === null ? null : bucket.value / bucketMax * 100, 'var(--green)');
    });
    const dayMain = evidence.mainTotal ? `${evidence.mainDone} / ${evidence.mainTotal} 项` : '未设置主线';
    const dayBaseline = evidence.baselineMedian !== null && !current ? `${Number(evidence.baselineMedian.toFixed(1))} 分钟` : '暂不比较';
    const periodDetails = `<section class="review-panel review-period-panel"><div class="section-head"><div><h2>${periodTitles[type]}${hint(`${periodDescriptions[type]}。${evidence.description}`, '计算口径')}</h2></div><span class="section-note">${type === 'day' ? (current ? '今天仍在进行' : '按这一天的记录') : `有任务记录 ${evidence.taskDays} / ${evidence.elapsedDays} 天`}</span></div>
      ${type === 'day' ? `<div class="review-period-facts"><div><span>主线完成</span><strong>${dayMain}</strong></div><div><span>预计安排 / 当前参考容量</span><strong>${M.minutesLabel(evidence.plannedMinutes)} / ${M.minutesLabel(evidence.capacity)}</strong></div><div><span>前 7 天完成日中位数</span><strong>${dayBaseline}</strong><small>${evidence.baselineDays} 个有时长的完成日${evidence.baselineMissingDurations ? `，其中缺时长 ${evidence.baselineMissingDurations} 项` : ''}${current ? '；今天暂不比较' : ''}</small></div></div>` : `<div class="review-chart-rows review-period-rows">${bucketRows.join('')}</div>`}
      <details class="review-chart-help"><summary>怎么看这些数字</summary><p>${h(evidence.description)} ${type === 'day' ? '参考容量来自当前设置，并非历史容量；前 7 天只统计有正数时长的完成日，至少 3 天才显示中位数。' : type === 'week' ? '未记录的日期与未来日期不会作为零；完成但未填写正数时长的安排不会贡献时长。' : '只对有正数时长的完成日计算中位数，未记录日期不会当作零。每行注明可用天数，样本少时容易波动。'}${evidence.missingDoneDurations ? ` 本期有 ${evidence.missingDoneDurations} 项已完成安排缺少正数时长。` : ''}</p></details></section>`;
    // These are observations and possible next steps, not claims about causes.
    const insightItems = [];
    if (analysis.pastOpen.length) {
      const names = analysis.topPending.map((id) => M.domain(id).name).join('、');
      insightItems.push({ title: `有 ${analysis.pastOpen.length} 项安排还留在过去的日子里`, text: `涉及较多的是${names}（${analysis.topPending.length > 1 ? "各 " : ""}${analysis.pendingMax} 项）。可以从明细里挑一件还想继续的，其他的先放一放。` });
    }
    if (stats.doneMinutes > 0 && analysis.completedDurationCount >= 3 && analysis.maxMinutes / stats.doneMinutes >= 0.5) {
      const names = analysis.topDomains.map((id) => M.domain(id).name).join('、');
      insightItems.push({ title: `时间主要集中在${names}`, text: `该领域占已记录完成预计时长的 ${percentage(analysis.maxMinutes, stats.doneMinutes)}。对照自己的优先事项，看看是否要为其他重要领域预留时间。` });
    }
    if (comparisonDifference !== null && comparisonStats.total >= 5 && previous.total >= 5 && Math.abs(comparisonDifference) >= 10) {
      insightItems.push({ title: `完成率较上期${comparisonDifference > 0 ? '提高' : '降低'} ${Math.abs(comparisonDifference)} 个百分点`, text: `本期 ${comparisonStats.done}/${comparisonStats.total}，上期 ${previous.done}/${previous.total}。两期任务可能不同，可回看任务规模和安排变化，再判断是否需要调整。` });
    }
    if (stats.total && insightItems.length < 3) {
      insightItems.push({ title: `从 ${stats.daysRecorded} 个有记录的日子回看节奏`, text: '优先观察自己想保留的安排，以及反复推迟的事情。记录不完整时，暂不把空白日期解释为没有行动。' });
    }
    if (!stats.total) insightItems.push({ title: '先积累一些安排', text: '有任务和完成记录后，这里会结合你的情况给出可核对的观察与下一步建议。' });
    const insights = insightItems.slice(0, 3).map((item) => `<article class="review-insight"><strong>${h(item.title)}</strong><p>${h(item.text)}</p></article>`).join('');
    const aiTasks = stats.days.flatMap(({ date, day }) => (day.tasks || []).map((task) => `${date} | ${task.done ? '已完成' : '未完成'} | ${M.domain(task.domain).name} | ${Number(task.duration) || 0}分钟预计 | ${task.title || '未命名安排'}`));
    const aiNotes = stats.days.filter(({ day }) => typeof day.note === 'string' && day.note.trim()).map(({ date, day }) => `${date} 日小结：${day.note}`);
    const aiDailyReviews = Object.entries(records.day || {}).filter(([date]) => date >= range.start && date <= range.end && date <= today).sort(([a], [b]) => a.localeCompare(b)).map(([date, review]) => {
      const text = ['events', 'bright', 'learn', 'next'].filter((key) => review && typeof review[key] === 'string' && review[key].trim()).map((key) => `${{ events: '经历', bright: '收获', learn: '困难', next: '下一步' }[key]}：${review[key]}`).join('；');
      return text ? `${date} 日回顾：${text}` : '';
    }).filter(Boolean);
    const aiReflection = ['events', 'bright', 'learn', 'next'].filter((key) => typeof reflection[key] === 'string' && reflection[key].trim()).map((key) => `${{ events: '经历', bright: '收获', learn: '困难与需要', next: '下一步' }[key]}：${reflection[key]}`);
    const follow = !future && typeof previousReflection.next === 'string' ? previousReflection.next.trim().slice(0,600) : '';
    const aiContextFull = [
      `回顾周期：${periodName}（统计至 ${today}，未来不计）`,
      `完成 ${stats.done}/${stats.total} 项；已完成安排预计时长 ${M.minutesLabel(stats.doneMinutes)}；有内容的日子 ${stats.daysRecorded} 天。`,
      focusedTasks.length ? `实际专注计时共 ${focusedMinutes} 分钟，来自 ${focusedTasks.length} 项安排，含未完成项。不要与预计时长相加。` : '没有专注计时记录，不代表没有投入时间。',
      focusEvidence(stats),
      ...aiReflection.map(line=>line.length>900 ? line.slice(0,900)+'…' : line),
      ...(type==='week' && data.weeks[range.start]?.note && !future ? [`本周小结：${String(data.weeks[range.start].note).slice(0,800)}`] : []),
      `领域预计时长：${domainItems.map(([id, v]) => `${M.domain(id).name} ${M.minutesLabel(v.done)}`).join('；') || '无'}`,
      canCompareDates ? `同期比较：本期 ${dateRange(range.start, current ? comparisonEnd : range.end)} 完成 ${comparisonStats.done}/${comparisonStats.total}；上期 ${dateRange(previousRange.start, previousEnd)} 完成 ${previous.done}/${previous.total}。` : '没有可用的完整周期比较。',
      `周期分析方法：${evidence.description} 有任务记录 ${evidence.taskDays}/${evidence.elapsedDays} 天；已完成但没有正数时长 ${evidence.missingDoneDurations} 项。`,
      ...(type === 'day' ? [`当天主线 ${dayMain}；预计安排 ${M.minutesLabel(evidence.plannedMinutes)}；当前设置参考容量 ${M.minutesLabel(evidence.capacity)}；前七天有时长完成日 ${evidence.baselineDays} 天，其中缺时长 ${evidence.baselineMissingDurations} 项，中位数 ${evidence.baselineMedian === null ? '样本不足' : `${evidence.baselineMedian} 分钟`}。`] : evidence.buckets.map((bucket) => `${bucketLabel(bucket)}：${bucket.future ? '未来' : bucket.recordedDays ? `记录 ${bucket.recordedDays} 天，完成 ${bucket.done}/${bucket.total} 项，有时长完成日 ${bucket.timedDays} 天，${type === 'week' ? '完成预计时长' : '有时长完成日中位数'} ${bucket.value === null ? '不可计算' : `${bucket.value} 分钟`}，缺正数时长 ${bucket.missingDurations} 项` : '无记录'}`)),
      '本期文字摘录（长记录节选）：',
      ...sampleLines(aiNotes, 18, 160), ...(type==='day' ? [] : sampleLines(aiDailyReviews, 18, 160)),
      '以下是本周期安排（已完成时长均为预计值）：', ...sampleLines(aiTasks, 100, 95)
    ].join('\n');
    const aiContext = aiContextFull.length > 23970 ? `${aiContextFull.slice(0, 23970)}\n（内容过长，后续部分未列入。）` : aiContextFull;
    const autoEligible = !future && Boolean(stats.total || stats.daysRecorded || Object.values(reflection).some((value) => typeof value === 'string' && value.trim()));
    const ai = M.aiConfig ? M.aiConfig.current() : null;
    const demo = Boolean(M.state.demo);
    const aiReady = Boolean(ai);
    const aiUsable = aiReady && !demo;
    const aiName = ai ? ai.providerName : '你自己的 AI';
    const aiLabel = ai ? `${ai.providerName} · ${ai.model}` : '尚未配置';
    const analysisPanel = `<section class="review-panel" aria-labelledby="review-insight-title"><div class="section-head"><h2 id="review-insight-title">为你主动回顾</h2><span class="section-note">统计与记录一起分析</span></div>
      <div class="review-auto" data-auto-review data-review-type="${a(type)}" data-review-start="${a(range.start)}" data-auto-eligible="${autoEligible && !demo}">
        <div class="review-auto-heading"><strong>${labels[type]}回顾 · 个人观察</strong>${aiUsable ? '<button type="button" class="text-btn" data-auto-toggle>暂停自动分析</button>' : ''}</div>
        ${hint(demo ? '示例模式只预览界面，不会把记录发送给任何 AI。' : aiReady ? `进入回顾后会自动将所选周期的参考记录发给 ${aiName}，可能产生费用；同一周期自动更新至少间隔 5 分钟。结果只保留在当前页面会话中。` : '在设置中连接回顾伙伴后，就可以结合这段时间的记录主动回顾。', '关于自动分析')}
        <div class="review-auto-output ai-prose" data-auto-output aria-live="polite">${demo ? '示例模式不会发起 AI 请求。' : !aiReady ? '还没有连接 AI。配置后，这里会自动出现一段个人观察。' : autoEligible ? '正在准备分析…' : '有记录后，我会在这里主动帮你回顾。'}</div>
        <div class="review-auto-actions">${aiUsable ? '<button type="button" class="text-btn" data-auto-refresh>重新分析</button><button type="button" class="text-btn" data-auto-preview>查看参考记录</button><span data-auto-status></span>' : `<button type="button" class="text-btn" data-auto-preview>查看参考记录</button>${!aiReady && !demo ? '<button type="button" class="text-btn" data-action="open-settings" data-section="connection">连接回顾伙伴</button>' : ''}`}</div>
      </div>
      <details class="review-local-insights"><summary>查看统计观察</summary><div class="review-insight-list">${insights}</div></details>
      <details class="review-ai" open><summary>和我聊聊这段时间</summary>
        ${hint(demo ? '示例模式不会发送对话；退出示例后，就能用你自己的 AI 聊这段时间。' : aiReady ? `想聊聊最近的节奏、卡住的事情，或者下一步怎么安排？我会结合你选择的记录陪你一起梳理。发送后，记录和对话会交给 ${aiName} 处理，可能产生费用。` : '先填入你自己的 API Key，就能和回顾伙伴聊聊最近的节奏、卡住的事情，或者下一步怎么安排。', '关于对话')}
        <details class="review-ai-context"><summary>查看这次对话会参考的记录</summary><p>你可以先编辑记录；对话暂时只保留在当前页面。</p><textarea data-ai-context aria-label="对话参考的记录">${h(aiContext)}</textarea><button type="button" class="text-btn review-context-refresh" data-ai-refresh>恢复最新记录</button></details>
        <div class="review-conversation" data-ai-thread aria-live="polite"><div class="review-message is-assistant"><span>回顾伙伴</span><div class="review-message-body ai-prose"><p>我在。你想先聊聊什么？也可以直接让我帮你看看这段时间。</p></div></div></div>
        ${follow ? `<div class="partner-follow"><strong>上次你想试试</strong><p>${h(follow)}</p><button type="button" class="text-btn" data-partner-prompt="${a(`我在 ${previousRange.start} 那一期写过「${follow}」。这次记录里有哪些线索？没写到的部分，先问问我。`)}">带上这句话聊聊 →</button></div>` : ''}
        ${partnerQuestions(type)}
        <div class="review-chat-compose"><textarea data-ai-question rows="2" maxlength="2000" aria-label="想聊的话" placeholder="例如：最近哪些安排值得调整？"></textarea><button class="btn primary small" type="button" data-ai-generate ${demo ? 'disabled' : ''}>发送</button></div>
        <button class="text-btn" type="button" data-ai-stop hidden>停止回答</button>
        <div class="review-ai-status" data-ai-result role="status" aria-live="polite"></div>
        <details class="review-ai-context"><summary>对话设置</summary><div class="review-model-row"><span>当前模型</span><strong>${h(aiLabel)}</strong><button type="button" class="text-btn" data-action="open-settings">${aiReady ? '更改' : '去设置'}</button></div><input type="hidden" data-ai-model value="${a(ai ? ai.model : '')}"></details>
      </details></section>`;
    let trend = '';
    if (type !== 'day') {
      const bucketType = type === 'year' ? 'month' : 'day';
      let cursor = range.start;
      const buckets = [];
      const bucketCount = type === 'year' ? 12 : M.diffDays(range.start, range.end) + 1;
      for (let index = 0; index < bucketCount; index += 1) {
        const bucket = M.reviewPeriod(bucketType, cursor);
        const end = bucket.end > range.end ? range.end : bucket.end;
        const entry = M.reviewStats(data, cursor, end, today);
        const date = M.parseISO(cursor);
        buckets.push({ date: cursor, end, stats: entry, future: cursor > today, label: type === 'year' ? `${date.getMonth() + 1}月` : `${date.getDate()}日` });
        cursor = bucket.next;
      }
      const max = Math.max(1, ...buckets.map((bucket) => bucket.stats.doneMinutes));
      const unitWord = type === 'year' ? '个月' : '天';
      const counted = buckets.filter((bucket) => !bucket.future);
      const totalMinutes = counted.reduce((sum, bucket) => sum + bucket.stats.doneMinutes, 0);
      const recorded = counted.filter((bucket) => bucket.stats.total > 0).length;
      const peak = counted.reduce((best, bucket) => (best === null || bucket.stats.doneMinutes > best.stats.doneMinutes ? bucket : best), null);
      trend = `<section class="review-panel review-trend-panel"><div class="section-head"><h2>${type === 'year' ? '每月' : '每天'}的节奏</h2><span class="section-note">选择柱状图可查看对应回顾</span></div>
        <div class="review-trend" role="list">${buckets.map((bucket) => {
          const shown = bucket.future || !bucket.stats.total ? '·' : String(bucket.stats.doneMinutes);
          const label = bucket.future ? '未来' : bucket.stats.total ? `完成 ${bucket.stats.done} 项，预计 ${M.minutesLabel(bucket.stats.doneMinutes)}` : '没有记录';
          return `<a role="listitem" class="review-trend-item ${bucket.future ? 'is-future' : ''}" href="#/review/${bucketType}/${bucket.date}" aria-label="${a(bucket.label)}，${label}" title="${a(bucket.date)} · ${label}"><span class="review-trend-value">${h(shown)}</span><span class="review-trend-track"><i style="height:${bucket.stats.doneMinutes ? Math.max(4, bucket.stats.doneMinutes / max * 100) : 0}%"></i></span><span>${bucket.label}</span></a>`;
        }).join('')}</div>
        <div class="review-caption">合计 ${M.minutesLabel(totalMinutes)} · 有记录的 ${recorded} ${unitWord}${peak && peak.stats.doneMinutes ? ` · 最高 ${peak.label} ${M.minutesLabel(peak.stats.doneMinutes)}` : ''}${hint(`柱上的数字是${type === 'year' ? '当月' : '当天'}已完成安排的预计时长（分钟）。· 表示没有记录，不当作零；未来日期不计入。`)}</div></section>`;
    }
    const fieldTitles = ['回看发生了什么', '值得记住的事', '理解困难与需要', '下一步的尝试'];
    const hasText = (name) => typeof reflection[name] === 'string' && reflection[name].trim().length > 0;
    const questionField = (field, index, rows) => `<label class="review-question"><span>${fieldTitles[index]}</span><small>${prompts[type][index]}</small><textarea rows="${rows}" data-review-field="${field}" data-review-period="${type}" data-review-date="${range.start}" data-focus-key="review-${type}-${range.start}-${field}" placeholder="想写多少都可以">${h(typeof reflection[field] === 'string' ? reflection[field] : '')}</textarea></label>`;
    // One box is enough for most days. The guided questions stay available but
    // folded away, so opening 写回顾 never means reading four prompts first.
    const detailed = ['bright', 'learn', 'next'].some(hasText);
    const form = `<section class="review-reflection"><div class="review-reflection-head"><div><p class="review-kicker">写给自己的回顾</p><h2>从经历中，看见自己的节奏</h2></div><p>内容会自动保存。</p></div>
      ${previousReflection.next ? `<div class="review-previous-action"><span>${previousLabels[type]}留下的尝试</span><p>${h(previousReflection.next)}</p></div>` : ''}
      <div class="review-question-grid review-question-main">${questionField('events', 0, 8)}</div>
      <details class="review-guidance"${detailed ? ' open' : ''}><summary>想写细一点：另外三个引导问题${hint('只写上面那一栏也够用。展开的问题和主栏一起进入回顾伙伴的参考记录。')}</summary><div class="review-question-grid">${questionField('bright', 1, 3)}${questionField('learn', 2, 3)}${questionField('next', 3, 3)}</div></details>
    </section>`;
    const legacyNote = type === 'day' ? ((data.days[range.start] && data.days[range.start].note) || '') : type === 'week' ? ((data.weeks[range.start] && data.weeks[range.start].note) || '') : '';
    const oldNote = type !== 'day' && type !== 'week' ? '' : !legacyNote ? '' : type === 'day'
      ? `<section class="review-legacy"><h2>这一天的小结</h2><p>这里与“今日”页面的小结同步。</p><textarea rows="3" data-review-day-note="${range.start}" data-focus-key="review-legacy-day-${range.start}" placeholder="今天想记住什么？">${h(legacyNote)}</textarea></section>`
      : `<section class="review-legacy"><h2>本周小结</h2><p>之前写过的周小结仍在这里。</p><textarea rows="3" data-week-note="${range.start}" data-focus-key="review-legacy-week-${range.start}" placeholder="想补充什么，都可以写在这里。">${h(legacyNote)}</textarea></section>`;
    const goals = type === 'week' ? `<section class="review-panel"><div class="section-head"><h2>本周领域目标</h2><span class="section-note">目标可在设置中调整</span></div><div class="review-goal-grid">${M.DOMAINS.map((domain) => {
      const done = stats.byDomain[domain.id]?.done || 0;
      const goal = Number(data.settings.goals[domain.id]) || 0;
      const percentage = goal ? Math.round(done / goal * 100) : 0;
      return `<div class="review-goal" style="--d:${domain.color};--dn:${domain.night}"><div class="review-goal-top"><span><i></i>${h(domain.name)}</span><em>${M.minutesLabel(done)}${goal ? ` / ${M.minutesLabel(goal)}` : ''}</em></div><div class="review-goal-track"><i style="width:${Math.min(100, percentage)}%"></i></div><span class="review-goal-pct">${goal ? `${percentage}%` : '未设目标'}</span></div>`;
    }).join('')}</div></section>` : '';
    const taskRows = stats.days.flatMap(({ date, day }) => (day.tasks || []).map((task) => ({ date, task })));
    const taskList = `<details class="review-panel review-evidence"><summary><span>查看安排明细</span><span>${stats.done} 项完成 · ${stats.open} 项未完成</span></summary>
      ${taskRows.length ? `<div class="review-task-list">${taskRows.map(({ date, task }) => `<a href="#/plan/${date}" class="review-task-row"><span class="review-task-state ${task.done ? 'done' : ''}">${task.done ? '已完成' : '未完成'}</span><span class="review-task-title">${h(task.title || '未命名安排')}</span><span class="review-task-meta">${M.formatMonthDay(date)} · ${h(M.domain(task.domain).name)} · ${M.minutesLabel(task.duration)}</span></a>`).join('')}</div>` : '<p class="review-empty">这里会显示这一周期内的安排。</p>'}</details>`;
    const isDateKey = (date) => /^\d{4}-\d{2}-\d{2}$/.test(date) && M.isoLocal(M.parseISO(date)) === date;
    const dayDates = new Set([...stats.days.map(({ date }) => date), ...Object.keys(records.day || {})]);
    const dayNotes = [...dayDates].sort().filter((date) => isDateKey(date) && date >= range.start && date <= range.end && date <= today).map((date) => {
      const day = data.days[date] || {};
      const review = (records.day && records.day[date]) || {};
      return { date, text: day.note || review.bright || review.events || review.learn || review.next };
    }).filter((entry) => typeof entry.text === 'string' && entry.text.trim());
    const weekKeys = new Set([...Object.keys(data.weeks || {}), ...Object.keys(records.week || {})]);
    const weekNotes = type === 'month' || type === 'year' ? [...weekKeys].sort().filter((key) => isDateKey(key) && M.addDays(key, 6) >= range.start && key <= range.end && key <= today).map((key) => {
      const review = (records.week && records.week[key]) || {};
      return { key, text: (data.weeks[key] && data.weeks[key].note) || review.bright || review.events || review.learn || review.next };
    }).filter((entry) => typeof entry.text === 'string' && entry.text.trim()) : [];
    const monthNotes = type === 'year' ? Object.keys(records.month || {}).sort().filter((key) => isDateKey(key) && key >= range.start && key <= range.end && key <= today).map((key) => {
      const review = records.month[key] || {};
      return { key, text: review.bright || review.events || review.learn || review.next };
    }).filter((entry) => typeof entry.text === 'string' && entry.text.trim()) : [];
    const traces = type === 'day' ? '' : `<section class="review-panel"><div class="section-head"><h2>回顾线索</h2><span class="section-note">日记录与相交周期的回顾</span></div>
      ${dayNotes.length || weekNotes.length || monthNotes.length ? `<div class="review-traces">${dayNotes.map(({ date, text }) => `<a href="#/review/day/${date}"><span>${M.formatDateCN(date)}</span><p>${h(text)}</p></a>`).join('')}${weekNotes.map(({ key, text }) => `<a href="#/review/week/${key}"><span>${M.formatWeekRange(key)} · 周回顾</span><p>${h(text)}</p></a>`).join('')}${monthNotes.map(({ key, text }) => `<a href="#/review/month/${key}"><span>${M.parseISO(key).getMonth() + 1}月 · 月回顾</span><p>${h(text)}</p></a>`).join('')}</div>` : '<p class="review-empty">写下日小结或周小结后，可以在这里回看。</p>'}</section>`;
    const content = `${pageHead({ kicker: `REVIEW · ${labels[type]}回顾`, title: `${labels[type]}回顾，<em>留一点时间给自己</em>。`, sub: h(periodName), tools })}
      ${tabs}
      ${more}
      <div data-mobile-group="review" data-mobile-default="overview">
      ${mobileSectionNav([['overview', '数据'], ['partner', '伙伴'], ['reflection', '写回顾']])}
      <div data-mobile-panel="overview">${future ? '<p class="review-explanation">这是未来的周期。等日子到来后，记录会逐渐汇集在这里。</p>' : hint(`统计依据各日期目前保存的安排与完成状态，未记录的活动不会计入。跨日延续的安排按各日期分别计数。时长来自安排时填写的预计时长。${current ? '比较时排除尚在进行的今天，并使用相同天数。' : ''}`, '统计口径')}
      ${metrics}${preview()}
      ${future ? '' : `<div class="review-glance"><div><strong>${h(insightItems[0].title)}</strong><p>${h(insightItems[0].text)}</p></div><button class="text-btn" data-mobile-section="partner">一起看看 ${icon('arrowRight')}</button></div>`}</div><div data-mobile-panel="partner">${analysisPanel}</div>
      <div data-mobile-panel="overview">${periodDetails}${trend}<details class="review-fold"><summary>完成情况、专注与领域分布</summary>${observations}${goals}</details>${traces ? `<details class="review-fold"><summary>回看这段时间写下的内容</summary>${traces}</details>` : ''}</div>
      <div data-mobile-panel="reflection">${form}${oldNote}</div><div data-mobile-panel="overview">${taskList}</div></div>`;
    return shell(content, route);
  };

  function modalShell(options) {
    return `<div class="modal-backdrop" data-action="modal-backdrop">
      <div class="modal ${options.cls || ''}" role="dialog" aria-modal="true" aria-label="${a(options.title)}">
        <header class="modal-head">
          <div><p class="kicker">${options.kicker || 'MORROW'}</p><h2>${options.title}</h2></div>
          <button class="icon-btn close" data-action="close-modal" aria-label="关闭">${icon('close')}</button>
        </header>
        <div class="modal-body">${options.body}</div>
      </div>
    </div>`;
  }

  function aiSettingsSection() {
    const ai = M.aiConfig;
    if (!ai) return '';
    ai.syncScope();
    const state = ai.state;
    const selected = ai.provider(state.selected || state.provider);
    const family = selected.family || selected.id;
    const regions = ai.regions(selected);
    const saved = state.configured;
    const sameProvider = saved && state.provider === selected.id;
    const draftDiff = saved && (!sameProvider || (state.selectedModel && state.selectedModel !== state.model));
    const modelValue = state.selectedModel || (sameProvider ? state.model : selected.defaultModel);
    const keyPlaceholder = sameProvider ? `已保存 ${state.keyHint} · 留空不修改` : '粘贴 API Key';
    const mode = ai.isCloud() ? '云端账号' : '这台电脑';
    const demo = M.state.demo;
    const loading = state.loading && !state.loaded;
    const messageClass = state.error || state.testState === 'error' ? 'is-error' : state.testState === 'ok' ? 'is-ok' : '';
    const message = state.error || state.testMessage || state.message || '';
    const statusTitle = loading ? '正在读取配置' : draftDiff ? `正在设置 ${h(selected.name)}` : saved ? `${h(state.providerName)} 已配置` : '尚未连接 AI';
    const statusDetail = loading ? '请稍候' : draftDiff ? `保存后从 ${h(state.providerName)} 切换过来` : saved ? `${ai.provider(state.provider).region ? h(ai.provider(state.provider).region) + ' · ' : ''}${h(state.model)} · ${h(state.keyHint)}` : `选择 ${h(selected.name)}，填入 Key 即可开始`;
    const statusClass = loading ? '' : saved && !draftDiff ? 'is-on' : draftDiff ? 'is-draft' : '';
    return `<section class="settings-section ai-settings-section">
      <div class="settings-head"><h3>AI 回顾伙伴${hint('使用你自己的 API Key 驱动自动回顾和对话；填一次就会记住。Key 不会出现在导出、日签或同步记录里。')}</h3></div>
      <div class="ai-config" style="--ai:${selected.color};--ai-night:${selected.night || selected.color};--ai-soft:${selected.soft}">
        <div class="ai-status-line ${statusClass}">
          <span class="ai-status-dot"></span>
          <strong>${statusTitle}</strong>
          <span class="ai-status-detail">${statusDetail}</span>
          <span class="ai-status-mode">${demo ? '示例' : mode}</span>
        </div>

        <div class="ai-provider-tabs" role="group" aria-label="选择大模型服务商">
          ${ai.providers.map((provider) => `<button type="button" class="ai-provider-tab ${provider.id === family ? 'is-selected' : ''}" data-action="ai-provider" data-provider="${a(ai.provider(state.provider).family === provider.id ? state.provider : provider.id)}" aria-pressed="${provider.id === family}" ${state.busy || loading ? 'disabled' : ''} style="--ai:${provider.color};--ai-night:${provider.night || provider.color}">
            <span class="ai-provider-mark">${h(provider.mark)}</span><span>${h(provider.name)}</span>
          </button>`).join('')}
        </div>

        ${regions.length ? `<label class="ai-region">密钥所属地区 <select data-ai-region aria-label="密钥所属地区" ${state.busy || loading ? 'disabled' : ''}>${regions.map((item) => `<option value="${a(item.id)}" ${selected.id === item.id ? 'selected' : ''}>${h(item.region)}</option>`).join('')}</select></label>` : ''}
        <div class="ai-fields">
          <label class="ai-field ai-field-key">
            <span>API Key <a class="ai-key-link" href="${a(selected.consoleUrl)}" target="_blank" rel="noopener noreferrer">获取 Key ${icon('external')}</a></span>
            <div class="ai-secret">
              <input type="password" data-ai-key placeholder="${a(keyPlaceholder)}" autocomplete="new-password" spellcheck="false" aria-label="${a(selected.name)} API Key">
              <button type="button" class="ai-eye" data-action="ai-toggle-key" aria-label="显示或隐藏 API Key">${icon('eye')}</button>
            </div>
          </label>
          <label class="ai-field">
            <span>模型 / 接入点 ID</span>
            <input type="text" data-ai-model-input value="${a(modelValue)}" placeholder="${a(selected.defaultModel)}" autocomplete="off" spellcheck="false" aria-label="模型或接入点 ID">
          </label>
        </div>
        <p class="ai-hint">${h(selected.note)}</p>

        <div class="ai-footer">
          <div class="ai-actions">
            <button type="button" class="btn primary small" data-action="ai-save" ${state.busy || demo || loading ? 'disabled' : ''}>${icon('check')}保存并启用</button>
            <button type="button" class="btn ghost small" data-action="ai-test" ${state.busy || demo || loading ? 'disabled' : ''}>${icon('sparkle')}测试连接</button>
          </div>
          ${saved && !demo ? `<button type="button" class="text-btn ai-remove" data-action="ai-clear">移除配置</button>` : ''}
        </div>
        ${message ? `<p class="ai-message ${messageClass}" data-ai-message role="status">${h(message)}</p>` : `<p class="ai-message" data-ai-message role="status"></p>`}
        <p class="ai-privacy">${demo ? '示例模式只预览界面，不会保存 API Key。' : `Key 会加密保存在${mode}，不写入手帐，也不会出现在 JSON 导出中。`}</p>
      </div>
    </section>`;
  }

  function settingsModal() {
    const s = M.state;
    const data = s.data;
    const storage = M.storage;
    const demo = s.demo;
    const modeLabel = demo ? '示例模式 · 不会保存' : storage.mode === 'cloud' ? '云端账号已连接' : storage.mode === 'server' ? '文件存档已连接' : '浏览器本地模式';
    const modeNote = demo
      ? '这些是演示数据。退出示例后，才是你自己的手帐。'
      : storage.mode === 'cloud'
        ? '云端记录与本机原有存档分开保存；离线时保留本机副本。'
      : storage.mode === 'server'
        ? '每次修改都会写入 data/archive.json，并在 archive/ 生成按天的 Markdown。'
        : M.cloud?.useRemoteReview?.() ? '记录仅保存在这个浏览器。需要换设备时，在连接里登录同一账号。' : '当前没有连接到本地服务。数据保存在浏览器里；双击“启动 MORROW.bat”即可启用文件存档。';
    const themes = [
      ['paper', '晨光纸本', '暖白 · 墨黑 · 钢笔墨水'],
      ['night', '午夜墨色', '深色 · 暖光 · 夜间护眼'],
      ['auto', '自动昼夜', '白天纸本，晚上墨色']
    ];
    const cloud = M.cloud && M.cloud.state;
    const recoveryCount = M.cloud ? M.cloud.recoveries().length : 0;
    const originals = [];
    if (!demo && storage.mode !== 'cloud') {
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (/^morrow\.damaged\.v1\.\d{13}$/.test(key)) originals.push(key);
        }
      } catch { /* storage unavailable */ }
    }
    const cloudSection = demo ? '' : `<section class="settings-section cloud-settings">
      <div class="settings-head"><h3>多设备同步${hint('使用同一账号，在电脑、手机和平板查看记录。此浏览器会保留离线副本。')}</h3></div>
      ${!cloud || cloud.phase === 'signed_out' ? `<label class="field wide"><span>邮箱</span><input type="email" data-cloud-email autocomplete="username" placeholder="输入邮箱"></label>
        <label class="field wide"><span>密码</span><input type="password" data-cloud-password autocomplete="current-password" placeholder="输入密码"></label>
        <div class="data-actions"><button type="button" class="btn primary small" data-cloud-action="login">登录</button><button type="button" class="btn ghost small" data-cloud-action="register">注册账号</button></div>`
        : cloud.phase === 'choose' ? `<p class="cloud-note">${h(cloud.email)} · 云端还没有记录。请选择如何开始；本机原有存档会保留。</p>
        <div class="data-actions"><button type="button" class="btn primary small" data-cloud-action="upload">上传本机记录</button><button type="button" class="btn ghost small" data-cloud-action="empty">从空白开始</button><button type="button" class="btn ghost small" data-cloud-action="logout">退出</button></div>`
        : cloud.phase === 'active' ? `<p class="cloud-note">${h(cloud.email)} · ${cloud.status === 'synced' ? '已同步' : cloud.status === 'conflict' ? '存在同步冲突，本机和云端版本均已保留' : cloud.status === 'offline' ? '离线：正在使用本机副本' : cloud.status === 'remote_changed' ? '其他设备有更新，等待当前编辑结束' : '本机有记录等待同步'}</p>
        ${cloud.error ? `<p class="cloud-warning">${h(cloud.error)}</p>` : ''}
        ${M.cloud.hasLocalServer() ? `<div class="cloud-note">本机 AI 配置${hint('登录后可以把本机的 AI 配置加密同步到你的云端账号，手机和平板也能继续使用同一个回顾伙伴。Key 不会通过接口返回给网页。')}</div><button type="button" class="btn ghost small" data-cloud-action="enable-ai">同步 AI 配置到云端</button>` : ''}
        <div class="data-actions"><button type="button" class="btn ghost small" data-cloud-action="sync">立即同步</button>${cloud.status === 'conflict' ? `<button type="button" class="btn primary small" data-cloud-action="merge">合并不冲突的修改</button><button type="button" class="btn ghost small" data-cloud-action="use-remote">使用云端并保留本机副本</button>` : ''}<button type="button" class="btn ghost small" data-cloud-action="logout">退出账号</button>${['conflict', 'pending', 'offline_pending', 'error'].includes(cloud.status) ? `<button type="button" class="btn ghost small" data-cloud-action="logout-preserve">退出并保留本机副本</button>` : ''}</div>`
        : `<p class="cloud-note">${h(cloud.email)} · 尚未连接记录</p><div class="data-actions"><button type="button" class="btn ghost small" data-cloud-action="connect">重试连接</button><button type="button" class="btn ghost small" data-cloud-action="logout">退出</button></div>`}
      ${recoveryCount ? `<p class="cloud-warning">本设备有 ${recoveryCount} 份尚待确认的恢复副本。</p><div class="data-actions">${Array.from({ length: recoveryCount }, (_, index) => `<button type="button" class="btn ghost small" data-cloud-action="download-recovery" data-recovery-index="${index}">下载副本 ${index + 1}</button>`).join('')}</div>` : ''}
      <p class="cloud-message" data-cloud-message role="status" aria-live="polite">${cloud && cloud.phase !== 'active' && cloud.error ? h(cloud.error) : ''}</p>
    </section>`;
    const body = `<div class="settings-sections" data-mobile-group="settings" data-mobile-default="connection">
      ${mobileSectionNav([['connection', '连接'], ['preferences', '偏好'], ['domains', '领域'], ['storage', '存档']])}
      <div data-mobile-panel="connection">
      ${cloudSection}
      ${aiSettingsSection()}</div>
      <div data-mobile-panel="preferences">
      <section class="settings-section">
        <div class="settings-head"><h3>称呼</h3><p>只用于页面上的问候，可以不填。</p></div>
        <label class="field wide"><span>你的名字</span><input data-setting="name" data-focus-key="setting-name" value="${a(data.me.name || '')}" placeholder="怎么称呼你？" maxlength="20"></label>
      </section>

      <section class="settings-section">
        <div class="settings-head"><h3>主题</h3><p>纸本是白天的样子，墨色是夜晚的样子。</p></div>
        <div class="theme-grid">
          ${themes
            .map(
              ([id, label, desc]) => `<button class="theme-card ${data.settings.theme === id ? 'active' : ''}" data-action="set-theme" data-theme="${id}">
                <span class="theme-swatch ${id}"><i></i><i></i><i></i></span>
                <strong>${label}</strong><span>${desc}</span>
              </button>`
            )
            .join('')}
        </div>
      </section>

      <section class="settings-section">
        <div class="settings-head"><h3>打开时${hint('选择进入手帐后先看到的页面。已有页面链接仍会直接打开对应页面。')}</h3></div>
        <label class="field wide"><span>起始页面</span><select class="start-page-select" data-setting="start-page" aria-label="起始页面">
          <option value="auto" ${data.settings.startPage === 'auto' ? 'selected' : ''}>随时间切换：白天看今日，19 点后计划明天</option>
          <option value="today" ${data.settings.startPage === 'today' ? 'selected' : ''}>今日</option>
          <option value="plan" ${data.settings.startPage === 'plan' ? 'selected' : ''}>计划明天</option>
        </select></label>
      </section>

      <section class="settings-section">
        <div class="settings-head"><h3>一天的节奏${hint('为计划设置一个参考容量，计划页会据此提示留白。它不会限制你排多少。')}</h3></div>
        <label class="field wide"><span>每日计划容量（小时）</span><input type="number" min="0.5" max="24" step="0.5" data-setting="daily-capacity" data-focus-key="daily-capacity" value="${M.hoursValue(data.settings.dailyCapacity)}"></label>
      </section></div>

      <div data-mobile-panel="domains">
      <section class="settings-section">
        <div class="settings-head"><h3>领域与每周目标${hint('修改名称或添加领域，按小时填写每周目标。填 0 表示不设目标。移除领域不会改动已有的安排。')}</h3></div>
        <div class="goal-grid">
          ${M.DOMAINS.map(
            (d) => `<div class="goal-field" style="--d:${d.color};--dn:${d.night}">
              <label class="domain-name-edit"><span>领域名称</span><input data-setting="domain-name" data-domain="${a(d.id)}" value="${a(d.name)}" maxlength="24" aria-label="领域名称"></label>
              <div><input type="number" min="0" max="80" step="0.5" data-setting="goal" data-domain="${d.id}" data-focus-key="goal-${d.id}" value="${M.hoursValue(data.settings.goals[d.id])}" aria-label="每周目标小时"><em>h / 周</em><button type="button" class="text-btn" data-action="remove-domain" data-domain="${a(d.id)}" ${M.DOMAINS.length <= 1 ? 'disabled title="至少保留一个领域"' : ''}>移除</button></div>
            </div>`
          ).join('')}
        </div>
        <button class="btn ghost small add-fixed" data-action="add-domain">${icon('plus')}添加领域</button>
        ${Object.values(M.DOMAIN_MAP).some((d) => d.archived) ? `<details><summary>已移除的领域</summary>${Object.values(M.DOMAIN_MAP).filter((d) => d.archived).map((d) => `<p>${h(d.name)} <button type="button" class="text-btn" data-action="restore-domain" data-domain="${a(d.id)}">恢复</button></p>`).join('')}</details>` : ''}
      </section>

      <section class="settings-section">
        <div class="settings-head"><h3>每日固定${hint('每次打开新的一天，这些习惯会自动出现。适合音阶、听力、运动这类日常。')}</h3></div>
        <div class="fixed-list">
          ${
            data.settings.fixed.length
              ? data.settings.fixed
                  .map(
                    (f) => `<div class="fixed-row" data-fixed-id="${f.id}">
                      <input data-setting="fixed-title" data-focus-key="fixed-${f.id}" value="${a(f.title || '')}" placeholder="例如：音阶 15 分钟" aria-label="固定习惯名称">
              <select data-setting="fixed-domain" aria-label="领域">${M.domain(f.domain).archived ? `<option value="${a(f.domain)}" selected>${h(M.domain(f.domain).name)}（已移除）</option>` : ''}${M.DOMAINS.map((d) => `<option value="${d.id}" ${d.id === f.domain ? 'selected' : ''}>${h(d.short)}</option>`).join('')}</select>
                      <label class="fixed-min"><input type="number" min="5" max="300" step="5" data-setting="fixed-duration" value="${f.duration || 30}" aria-label="时长"><span>min</span></label>
                      <input type="time" data-setting="fixed-time" value="${a(f.time || '')}" aria-label="默认时间">
                      <button class="quiet-btn danger" data-action="remove-fixed" data-id="${f.id}" title="删除">${icon('trash')}</button>
                    </div>`
                  )
                  .join('')
              : `<p class="settings-empty">还没有固定习惯。</p>`
          }
        </div>
        <button class="btn ghost small add-fixed" data-action="add-fixed">${icon('plus')}添加固定习惯</button>
      </section>

      </div><div data-mobile-panel="storage"><section class="settings-section data-section">
        <div class="settings-head"><h3>数据与存档</h3><p>${modeNote}</p></div>
        ${originals.map(key => `<button class="btn ghost small" data-action="download-original" data-copy="${a(key)}">下载异常存档原文 · ${new Date(Number(key.split('.').pop())).toLocaleString('zh-CN')}</button>`).join('')}
        <div class="storage-status ${demo ? 'demo' : storage.mode}">
          <span class="status-dot"></span>
          <div><strong>${modeLabel}</strong><span>${demo ? '?demo=1 · 刷新即回到你自己的手帐' : storage.mode === 'server' ? `data/archive.json${storage.lastSaved ? ` · ${new Date(storage.lastSaved).toLocaleString('zh-CN')}` : ''}` : storage.mode === 'cloud' ? '云端同步 · 本地保留离线副本' : 'localStorage · 每日自动保存'}</span></div>
        </div>
        <div class="data-actions">
          ${demo ? '' : `<button class="btn ghost small" data-action="backup-now">${icon('download')}立即备份</button>`}
          <button class="btn ghost small" data-action="export-json">${icon('download')}导出 JSON</button>
          <label class="btn ghost small file-btn">${icon('upload')}导入 JSON<input type="file" accept="application/json,.json" id="import-file" data-role="import-file"></label>
        </div>
        ${demo ? '<p class="settings-fine">退出示例：把地址栏里的 ?demo=1 删掉，或点顶部“退出示例”。</p>' : hint('导入会替换当前全部数据，请先备份。导出的 JSON 可以放回 data/archive.json。账本、储蓄账户余额和分类都在这一份 JSON 里。', '关于导入导出')}
      </section>

      <section class="settings-section about-section">
        <div class="about-mark">M<span>·</span></div>
        <div><strong>MORROW · 明日</strong><p>本地优先，按需连接你的账号与云端。</p></div>
        <span class="version">v1.0</span>
      </section></div>
    </div>`;
    return modalShell({ kicker: 'SETTINGS · 设置', title: '把这里调成你的样子。', body, cls: 'settings-modal' });
  }

  function shortcutsModal() {
    const rows = [
      ['N', '新建一项安排'],
      ['F', '专注当前任务'],
      ['T', '回到今天'],
      ['S', '封存今天'],
      ['1 / 2 / 3 / 4 / 5', '今夜 / 今日 / 日签 / 回顾 / 账本'],
      ['← / →', '前一天 / 后一天'],
      ['Ctrl / ⌘ + K', '打开命令面板'],
      ['?', '打开这张快捷键表'],
      ['Esc', '关闭弹层 / 退出专注'],
      ['空格', '专注模式中暂停 / 继续']
    ];
    const body = `<div class="shortcut-list">${rows.map(([key, label]) => `<div><kbd>${key}</kbd><span>${label}</span></div>`).join('')}</div>
      <p class="shortcut-note">在输入框里时，除了 Esc 与 Ctrl/⌘ K，其余快捷键会暂时让位给文字。</p>`;
    return modalShell({ kicker: 'KEYS · 键盘流', title: '少一点鼠标，多一点心流。', body, cls: 'shortcuts-modal' });
  }

  function confirmModal() {
    const c = M.state.ui.confirm || {};
    const body = `<p class="confirm-message">${h(c.message || '')}</p>
      <div class="confirm-actions">
        <button class="btn ghost" data-action="confirm-no">${h(c.cancelLabel || '再等等')}</button>
        <button class="btn primary ${c.tone === 'danger' ? 'danger' : ''}" data-action="confirm-yes">${h(c.confirmLabel || '确定')}</button>
      </div>`;
    return modalShell({ kicker: c.kicker || 'CONFIRM · 确认', title: c.title || '确定吗？', body, cls: 'confirm-modal' });
  }

  views.overlay = function () {
    const ui = M.state.ui;
    if (ui.focus) return views.focus();
    if (ui.confirm) return confirmModal();
    if (ui.modal === 'settings') return settingsModal();
    if (ui.modal === 'shortcuts') return shortcutsModal();
    if (ui.palette) return views.palette();
    return '';
  };

  function commandList() {
    return M.commands ? M.commands() : [];
  }

  views.palette = function () {
    const ui = M.state.ui;
    const query = String(ui.paletteQuery || '').trim().toLowerCase();
    const all = commandList();
    const filtered = all.filter((cmd) => `${cmd.label} ${cmd.hint || ''} ${cmd.keywords || ''}`.toLowerCase().includes(query));
    const active = M.clamp(ui.paletteIndex || 0, 0, Math.max(0, filtered.length - 1));
    return `<div class="palette-backdrop" data-action="close-palette">
      <div class="palette" role="dialog" aria-modal="true" aria-label="命令面板">
        <div class="palette-input-wrap">${icon('search')}<input id="palette-input" data-bind="palette" value="${a(ui.paletteQuery || '')}" placeholder="输入命令，或搜索动作…" autocomplete="off"><kbd>ESC</kbd></div>
        <div class="palette-list">
          ${
            filtered.length
              ? filtered
                  .map(
                    (cmd, i) => `<button class="palette-item ${i === active ? 'active' : ''}" data-command="${cmd.id}">
                      ${icon(cmd.icon || 'corner')}<span>${h(cmd.label)}</span>${cmd.hint ? `<kbd>${h(cmd.hint)}</kbd>` : ''}
                    </button>`
                  )
                  .join('')
              : `<p class="palette-empty">没有找到这个动作。</p>`
          }
        </div>
        <div class="palette-foot"><span><kbd>↑</kbd><kbd>↓</kbd> 选择</span><span><kbd>↵</kbd> 执行</span><span>MORROW COMMAND</span></div>
      </div>
    </div>`;
  };

  function formatTimer(ms) {
    const total = Math.max(0, Math.ceil(ms / 1000));
    return `${M.pad(Math.floor(total / 60))}:${M.pad(total % 60)}`;
  }

  views.focus = function () {
    const f = M.state.ui.focus;
    if (!f) return '';
    const d = M.domain(f.task.domain);
    const pct = f.totalMs ? M.clamp((1 - f.remainingMs / f.totalMs) * 100, 0, 100) : 0;
    return `<div class="focus-screen" style="--d:${d.color};--dn:${d.night}">
      <div class="focus-glow"></div>
      <header class="focus-top">
        <span class="focus-brand">MORROW <i>FOCUS</i></span>
        <button class="focus-exit" data-action="focus-close">${icon('close')}<span>退出</span></button>
      </header>
      <main class="focus-main">
        <div class="kicker focus-kicker"><span class="live-dot"></span>FOCUS · 只做这一件</div>
        <h1 class="focus-title">${h(f.task.title)}</h1>
        <div class="focus-meta"><span class="domain-static" style="--d:${d.color};--dn:${d.night}"><i></i>${h(d.name)}</span><span>计划 ${M.minutesLabel(f.task.duration)} · 计时 ${M.minutesLabel(Math.round(f.totalMs / 60000))}</span>${f.task.start ? `<span>${taskTimeLabel(f.task.start, f.date)}</span>` : ''}</div>
        <div class="focus-timer" id="focus-time">${formatTimer(f.remainingMs)}</div>
        <div class="focus-progress"><i id="focus-progress" style="width:${pct}%"></i></div>
        <div class="focus-controls">
          <button class="focus-btn" data-action="focus-pause">${icon(f.paused ? 'play' : 'pause')}<span>${!f.remainingMs ? '再专注 5 分钟' : f.paused ? '继续' : '暂停'}</span></button>
          <button class="focus-btn primary" data-action="focus-finish">${icon('check')}<span>完成</span></button>
          <button class="focus-btn" data-action="focus-plus">${icon('plus')}<span>加 5 分钟</span></button>
        </div>
        <p class="focus-hint">退出时暂停并保留进度，下次可以继续。</p>
      </main>
      <footer class="focus-foot"><span>${M.formatDateCN(f.date || M.todayISO())}</span><span>空格 暂停 · Esc 退出</span></footer>
    </div>`;
  };

  // Long explanations belong behind a tap, not in the flow of a page. One
  // control, one behaviour, everywhere.
  function hint(text, label = '说明') {
    if (!text) return '';
    return `<details class="inline-hint"><summary aria-label="${a(label)}" title="${a(label)}">?</summary><div class="inline-hint-body">${typeof text === 'string' ? h(text) : text}</div></details>`;
  }

  // Sample across the full period and reserve space for personal reflections.
  function sampleLines(values, limit, width) {
    const n = Math.min(values.length, limit);
    const result = Array.from({length:n}, (_,i) => {
      const line = values[Math.round(i*(values.length-1)/Math.max(1,n-1))];
      return line.length > width ? line.slice(0,width)+'…' : line;
    });
    if (n < values.length) result.unshift(`按时间均匀抽取 ${n}/${values.length} 条，不能据此推断频次。`);
    return result;
  }
  function focusEvidence(stats) {
    const byDay = [];
    for (const {day,date} of stats.days) {
      const timed = (day.tasks || []).filter(t => t.focusSession && Number.isFinite(t.focusSession.totalMs) && t.focusSession.totalMs > 0 && Number.isFinite(t.focusSession.remainingMs));
      if (!timed.length) continue;
      let elapsed = 0;
      for (const {focusSession:f} of timed) elapsed += M.clamp(f.paused || !Number.isFinite(f.startedAt) ? f.totalMs-f.remainingMs : Date.now()-f.startedAt,0,f.totalMs);
      byDay.push({date,elapsed,n:timed.length});
    }
    const counts = byDay.map(row=>row.elapsed).sort((a,b)=>a-b);
    const n = counts.length;
    if (!n) return '没有专注计时记录，无法判断实际投入。';
    const median = (counts[Math.floor((n-1)/2)]+counts[Math.floor(n/2)])/2;
    const peak = byDay.find(row=>row.elapsed===counts[n-1]);
    return `有计时的 ${n} 天，合计 ${Math.round(byDay.reduce((s,row)=>s+row.elapsed,0)/60000)} 分钟，计时日中位数 ${Math.round(median/60000)} 分钟。${n>1 ? `最长记录在 ${peak.date}，${Math.round(peak.elapsed/60000)} 分钟（${peak.n} 项）。` : ''}不外推到未计时的日子。`;
  }
  function preview() {
    return `<button class="partner-peek" type="button" data-mobile-section="partner" data-partner-peek hidden><strong>伙伴的观察</strong><span></span><b>接着聊 →</b></button>`;
  }
  function partnerQuestions(type) {
    const primary = {
      day: ['今天就聊一件事', '从这一天的记录里，帮我找一件值得记住的小事。'],
      week: ['这周的节奏', '这一周哪两天最不一样？用具体记录说说，别猜原因。'],
      month: ['哪些变化值得留意', '哪些变化在不同周都出现过？也说说哪些还看不准。'],
      year: ['回看这一年', '按记录帮我找出一两个转折点，带上月份和依据。'],
      history: ['反复出现的心愿', '过去的回顾里，有哪些事我不止一次提起？能举出日期吗？'],
      range: ['对照前一段', '和前一段等长时间相比，哪些变化有足够记录支持？']
    };
    const options = [primary[type], ['再看深一点', '接着刚才的观察，哪些具体记录支持它？还有什么别的解释？如果信息不够，请直接告诉我。'], ['先听我说', '我现在只想聊聊，不用急着给建议。请从我写下的话里，问我一个你想了解的问题。'], ['找一个小起点', '结合我的安排，帮我找一件十分钟内就能开始的小事。']];
    return `<div class="partner-prompts">${options.map(([label, prompt]) => `<button type="button" data-partner-prompt="${a(prompt)}">${h(label)}</button>`).join('')}</div>${type === 'history' ? '' : `<details class="partner-intention"><summary>给下次回顾留一句话</summary><label>想试试什么？<textarea rows="2" maxlength="600" data-partner-intent placeholder="例如，下周挑两个晚上，给自己留半小时散步。"></textarea></label><button class="btn ghost small" type="button" data-partner-save>追加到本期「下一步」</button><span role="status" data-partner-saved></span></details>`}`;
  }

  views._helpers = { partnerQuestions, sampleLines, focusEvidence, preview, icon, shell, pageHead, dateLockup, taskRow, timelineSection, domainSection, saveInfo, dateStepper, sealStamp, executionRow, spectrum, countLockup, mobileSectionNav, hint };
})();
