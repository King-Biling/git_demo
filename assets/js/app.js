(function () {
  'use strict';

  const M = window.M;
  const app = document.getElementById('app');
  const overlay = document.getElementById('overlay-root');
  const toastRoot = document.getElementById('toast-root');

  const S = (M.state = {
    data: null,
    route: { name: 'plan', date: M.addDays(M.todayISO(), 1) },
    planDate: M.addDays(M.todayISO(), 1),
    demo: false,
    saveState: 'idle',
    lastSaved: null,
    dirty: new Set(),
    undo: null,
    ui: {
      openNotes: new Set(),
      archiveSearch: '',
      archiveFilter: 'all',
      modal: null,
      confirm: null,
      palette: false,
      paletteQuery: '',
      paletteIndex: 0,
      selectedTodayTask: null,
      focus: null
    },
    _today: M.todayISO()
  });

  let saveTimer = null;
  let savePromise = null;
  let savePending = false;
  let changeVersion = 0;
  let composing = false;
  let searchTimer = null;
  let toastTimer = null;
  let lastRouteKey = '';
  let focusNotified = false;
  const mobileSections = new Map();

  function updateMobileSections(root) {
    if (!root || typeof root.querySelectorAll !== 'function') return;
    root.querySelectorAll('[data-mobile-group]').forEach((group) => {
      const name = group.dataset.mobileGroup;
      const preferred = mobileSections.get(name);
      const selected = preferred && [...group.querySelectorAll('[data-mobile-section]')].some(button => button.dataset.mobileSection === preferred) ? preferred : group.dataset.mobileDefault;
      group.dataset.mobileActive = selected;
      group.querySelectorAll('[data-mobile-panel]').forEach((panel) => {
        panel.classList.toggle('mobile-panel-inactive', !panel.dataset.mobilePanel.split(/\s+/).includes(selected));
      });
      group.querySelectorAll('[data-mobile-section]').forEach((button) => {
        button.setAttribute('aria-pressed', String(button.dataset.mobileSection === selected));
      });
    });
  }

  M.selectMobileSection = function (group, section) {
    mobileSections.set(group, section);
  };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function parseRoute() {
    let raw = '';
    try {
      raw = decodeURIComponent(location.hash.replace(/^#/, ''));
    } catch {
      raw = location.hash.replace(/^#/, '');
    }
    const parts = raw.split('/').filter(Boolean);
    const preference = S.data && S.data.settings.startPage || 'auto';
    const home = preference === 'auto' ? (new Date().getHours() >= 19 ? 'plan' : 'today') : preference;
    const name = parts[0] || home;
    const date = /^\d{4}-\d{2}-\d{2}$/.test(parts[1] || '') && M.isoLocal(M.parseISO(parts[1])) === parts[1] ? parts[1] : null;
    if (name === 'today') return { name: 'today', date: M.todayISO() };
    if (name === 'archive') return { name: 'archive' };
    if (name === 'finance') {
      if (parts[1] === 'all') return { name: 'finance', period: 'all', anchor: M.todayISO(), date: M.todayISO() };
      if (parts[1] === 'range') {
        const today = M.todayISO();
        const range = M.customPeriod(parts[2], parts[3]) || M.customPeriod(M.addDays(today, -6), today);
        return { name: 'finance', period: 'range', anchor: range.start, date: range.start, end: range.end };
      }
      const period = ['day', 'week', 'month', 'year'].includes(parts[1]) ? parts[1] : 'month';
      const candidate = parts[2];
      const anchor = /^\d{4}-\d{2}-\d{2}$/.test(candidate || '') && M.isoLocal(M.parseISO(candidate)) === candidate ? candidate : M.todayISO();
      return { name: 'finance', period, anchor, date: M.reviewPeriod(period, anchor).start };
    }
    if (name === 'review') {
      if (parts[1] === 'history') return { name: 'review', period: 'history', date: M.todayISO(), anchor: M.todayISO() };
      if (parts[1] === 'range') {
        const today = M.todayISO();
        const range = M.customPeriod(parts[2], parts[3]) || M.customPeriod(M.addDays(today, -6), today);
        return { name: 'review', period: 'range', date: range.start, anchor: range.start, end: range.end };
      }
      const period = ['day', 'week', 'month', 'year'].includes(parts[1]) ? parts[1] : 'week';
      const candidate = period === 'week' && date ? date : parts[2];
      const valid = /^\d{4}-\d{2}-\d{2}$/.test(candidate || '') && M.isoLocal(M.parseISO(candidate)) === candidate;
      const anchor = valid ? candidate : M.todayISO();
      return { name: 'review', period, anchor, date: M.reviewPeriod(period, anchor).start };
    }
    if (name === 'day' && date) return { name: 'day', date };
    if (name === 'plan') return { name: 'plan', date: date || S.planDate || M.addDays(M.todayISO(), 1) };
    return { name: 'plan', date: S.planDate || M.addDays(M.todayISO(), 1) };
  }

  function go(hash) {
    if (location.hash === hash) render({ scrollTop: false });
    else location.hash = hash;
  }

  function activeDate() {
    if (S.route.name === 'today') return M.todayISO();
    if (S.route.name === 'plan' || S.route.name === 'day') return S.route.date;
    if (S.route.name === 'review') return S.route.date;
    return M.todayISO();
  }

  function getDay(date) {
    return S.data && S.data.days ? S.data.days[date] : null;
  }

  function findTask(date, id) {
    const day = getDay(date);
    return day ? (day.tasks || []).find((t) => t.id === id) : null;
  }

  function ensureRouteDay(route) {
    if (!S.data) return;
    if (route.name !== 'plan' && route.name !== 'today') return;
    const date = route.name === 'today' ? M.todayISO() : route.date;
    const existed = Boolean(S.data.days[date]);
    const day = M.ensureDay(S.data, date, { seed: date >= M.todayISO() });
    if (!existed) {
      M.touchDay(day);
      markDirty(date);
    }
  }

  function effectiveTheme() {
    const pref = S.data.settings.theme;
    if (pref !== 'auto') return pref;
    const hour = new Date().getHours();
    return hour >= 19 || hour < 7 ? 'night' : 'paper';
  }

  function applyTheme() {
    if (!S.data) return;
    const theme = effectiveTheme();
    document.documentElement.dataset.theme = theme;
    const meta = $('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'night' ? '#141310' : '#f3eee4');
    S.ui.effectiveTheme = theme;
  }

  function captureFocus() {
    const el = document.activeElement;
    if (!el || (!app.contains(el) && !overlay.contains(el))) return null;
    const key = el.dataset.focusKey || el.id;
    if (!key) return null;
    const spec = { key, start: null, end: null };
    if (typeof el.selectionStart === 'number') {
      try {
        spec.start = el.selectionStart;
        spec.end = el.selectionEnd;
      } catch {
        /* textarea/input only */
      }
    }
    return spec;
  }

  function restoreFocus(spec) {
    if (!spec) return;
    const esc = window.CSS && CSS.escape ? CSS.escape(spec.key) : String(spec.key).replace(/"/g, '\\"');
    const el = $(`[data-focus-key="${esc}"]`) || document.getElementById(spec.key);
    if (!el) return;
    try {
      el.focus({ preventScroll: true });
      if (spec.start !== null && typeof el.setSelectionRange === 'function') {
        el.setSelectionRange(spec.start, spec.end);
      }
    } catch {
      /* ignore */
    }
  }

  function syncBodyClasses() {
    const hasOverlay = Boolean(overlay.innerHTML.trim());
    document.body.classList.toggle('modal-open', hasOverlay && !S.ui.focus);
    document.body.classList.toggle('focus-open', Boolean(S.ui.focus));
    document.body.classList.toggle('is-demo', S.demo);
  }

  function renderOverlay(options = {}) {
    const focusSpec = captureFocus();
    const oldBody = overlay.querySelector('.modal-body');
    const oldScroll = oldBody ? oldBody.scrollTop : null;
    overlay.innerHTML = M.views.overlay();
    updateMobileSections(overlay);
    const newBody = overlay.querySelector('.modal-body');
    if (newBody && oldScroll) newBody.scrollTop = oldScroll;
    syncBodyClasses();
    if (options.focusPalette && S.ui.palette) {
      const input = $('#palette-input');
      if (input) {
        input.focus({ preventScroll: true });
        const len = input.value.length;
        try {
          input.setSelectionRange(len, len);
        } catch {
          /* ignore */
        }
      }
    } else {
      restoreFocus(focusSpec);
    }
  }

  function render(options = {}) {
    if (!S.data) return;
    const route = parseRoute();
    S.route = route;
    if (route.name === 'plan') S.planDate = route.date;
    ensureRouteDay(route);
    const spec = captureFocus();
    const routeKey = JSON.stringify([route.name, route.period, route.date, route.end]);
    const changed = routeKey !== lastRouteKey;
    const html = M.views[route.name] ? M.views[route.name](route) : M.views.plan(route);
    app.innerHTML = html;
    overlay.innerHTML = M.views.overlay();
    updateMobileSections(app);
    updateMobileSections(overlay);
    applyTheme();
    syncBodyClasses();
    if (changed && options.scrollTop !== false) window.scrollTo(0, 0);
    restoreFocus(spec);
    if (S.ui.palette) {
      const input = $('#palette-input');
      if (input) {
        input.focus({ preventScroll: true });
        const len = input.value.length;
        try {
          input.setSelectionRange(len, len);
        } catch {
          /* ignore */
        }
      }
    }
    const titles = {
      plan: `${M.formatMonthDay(route.date)} ${M.WEEKDAYS_CN[M.weekdayIndex(route.date)]} · 今夜`,
      today: `今日 · ${M.formatMonthDay(M.todayISO())}`,
      archive: '日签墙',
      finance: '账本',
      review: '回顾',
      day: `${M.formatMonthDay(route.date)} ${M.WEEKDAYS_CN[M.weekdayIndex(route.date)]} · 日签`
    };
    document.title = `${titles[route.name] || '明日'} — MORROW`;
    lastRouteKey = routeKey;
    if (typeof M.onReviewRendered === 'function') M.onReviewRendered(route);
    if (typeof M.onFinanceRendered === 'function') M.onFinanceRendered(route);
    updateSaveUI();
    if (changed) {
      const view = $('.view');
      if (view) {
        view.classList.add('is-entering');
        window.setTimeout(() => view.classList.remove('is-entering'), 720);
      }
    }
  }

  function updateSaveUI() {
    const info = M.views._helpers.saveInfo();
    $$('[data-role="save-indicator"]').forEach((el) => {
      el.className = `save-indicator ${info.cls}`;
      el.setAttribute('title', info.title);
      el.setAttribute('aria-label', info.title);
      el.innerHTML = `<i></i><span>${info.label}</span>`;
    });
  }

  function updateSealAvailability() {
    const day = getDay(M.todayISO());
    if (!day) return;
    const disabled = !M.hasContent(day);
    $$('[data-action="seal-day"]').forEach((btn) => {
      if (btn.dataset.date === M.todayISO()) btn.disabled = disabled;
    });
  }

  function markDirty(date) {
    if (!S.data) return;
    changeVersion += 1;
    S.data.updatedAt = new Date().toISOString();
    if (date) S.dirty.add(date);
    if (S.demo) {
      S.saveState = 'demo';
      updateSaveUI();
      return;
    }
    S.saveState = 'saving';
    updateSaveUI();
    scheduleSave();
  }

  function scheduleSave() {
    if (S.demo) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 520);
  }

  async function saveNow() {
    if (S.demo || !S.data) return null;
    if (savePromise) {
      savePending = true;
      return savePromise;
    }
    if (!S.dirty.size && S.saveState === 'saved') return null;
    const dates = Array.from(S.dirty);
    const savingVersion = changeVersion;
    S.dirty.clear();
    S.saveState = 'saving';
    updateSaveUI();
    savePromise = (async () => {
      try {
        const result = await M.storage.save(S.data, dates);
        S.saveState = changeVersion === savingVersion ? 'saved' : 'saving';
        S.lastSaved = result.savedAt || M.storage.lastSaved || new Date().toISOString();
      } catch (err) {
        dates.forEach((d) => S.dirty.add(d));
        S.saveState = 'error';
        showToast('保存失败，请先导出 JSON 备份。');
        console.error(err);
        return false;
      } finally {
        savePromise = null;
        updateSaveUI();
        if (savePending || (S.saveState === 'saving' && changeVersion !== savingVersion)) {
          savePending = false;
          scheduleSave();
        }
      }
      return true;
    })();
    return savePromise;
  }

  function flush() {
    if (S.demo || !S.data) return;
    if (M.storage.mode === 'cloud') {
      if (S.saveState !== 'saved' || S.dirty.size) { try { M.cloud.prepareCache(S.data); } catch { /* keep current page data for export */ } }
      return;
    }
    try {
      localStorage.setItem('morrow.data.v1', JSON.stringify(S.data));
      localStorage.setItem('morrow.savedAt', new Date().toISOString());
    } catch {
      /* ignore */
    }
    if (M.storage.mode === 'server' && S.saveState !== 'saved' && navigator.sendBeacon) {
      try {
        const dates = Array.from(S.dirty);
        if (!dates.length) dates.push('__settings__');
        const blob = new Blob([JSON.stringify({ data: S.data, dates })], { type: 'application/json' });
        navigator.sendBeacon('/api/data', blob);
      } catch {
        /* ignore */
      }
    }
  }

  function showToast(message, options = {}) {
    clearTimeout(toastTimer);
    const undo = options.undo || null;
    toastRoot.innerHTML = `<div class="toast">
      <span>${M.escapeHTML(message)}</span>
      ${undo ? `<button data-action="toast-undo">撤销</button>` : ''}
    </div>`;
    if (undo) S.undo = undo;
    requestAnimationFrame(() => {
      const el = $('.toast', toastRoot);
      if (el) el.classList.add('show');
    });
    toastTimer = setTimeout(() => {
      const el = $('.toast', toastRoot);
      if (el) el.classList.remove('show');
      window.setTimeout(() => {
        if (!toastRoot.querySelector('.toast.show')) toastRoot.innerHTML = '';
      }, 260);
    }, 3800);
  }

  function undoLast() {
    const undo = S.undo;
    S.undo = null;
    if (!undo) return;
    if (undo.type === 'seal') {
      unsealDay(undo.date, undo.previous, false);
      return;
    }
    if (undo.type !== 'delete-task') return;
    const day = getDay(undo.date);
    if (!day) return;
    if (!day.tasks.some((t) => t.id === undo.task.id)) {
      if (undo.task.main !== null && undo.task.main !== undefined && day.tasks.some((t) => t.main === undo.task.main)) {
        undo.task.main = null;
      }
      day.tasks.splice(Math.min(undo.index, day.tasks.length), 0, undo.task);
      day.tasks.forEach((t, i) => (t.order = i));
      M.touchDay(day);
      markDirty(undo.date);
      saveSoon();
      render({ scrollTop: false });
      showToast('已恢复。');
    }
  }

  function saveSoon() {
    scheduleSave();
  }

  function addTask(date, partial) {
    const day = M.ensureDay(S.data, date, { seed: false });
    const task = M.newTask({
      ...partial,
      order: day.tasks.length,
      duration: partial.duration || S.data.settings.defaultDuration
    });
    if (task.main !== null && task.main !== undefined && day.tasks.some((t) => t.main === task.main)) {
      task.main = null;
    }
    day.tasks.push(task);
    M.touchDay(day);
    markDirty(date);
    saveSoon();
    return task;
  }

  function addQuickTask(date, text) {
    const parsed = M.parseQuickAdd(text);
    if (!parsed.title) {
      showToast('写点什么，再回车。');
      return null;
    }
    return addTask(date, {
      title: parsed.title,
      domain: parsed.domain,
      duration: parsed.duration || S.data.settings.defaultDuration,
      start: parsed.start,
      main: null
    });
  }

  function addMainTask(date, slot, text) {
    const day = getDay(date);
    if (!day) return;
    if (day.tasks.some((t) => t.main === slot)) return;
    const parsed = M.parseQuickAdd(text);
    const title = parsed.title || String(text || '').trim();
    if (!title) return;
    addTask(date, {
      title,
      domain: parsed.domain,
      duration: parsed.duration || S.data.settings.defaultDuration,
      start: parsed.start,
      main: slot
    });
    render({ scrollTop: false });
    window.setTimeout(() => {
      const next = document.querySelector(`[data-focus-key="main-${date}-${slot + 1}"]`) || document.querySelector('[data-role="quick-input"]');
      if (next) next.focus();
    }, 30);
  }

  function toggleTask(date, id) {
    const task = findTask(date, id);
    if (!task) return;
    task.done = !task.done;
    task.doneAt = task.done ? new Date().toISOString() : null;
    const day = getDay(date);
    M.touchDay(day);
    markDirty(date);
    saveSoon();
    render({ scrollTop: false });
    if (task.done) {
      const stats = M.dayStats(day);
      if (stats.open === 0 && stats.total > 0) showToast('今天清零了。去封存这一天吧。');
    }
  }

  function deleteTask(date, id) {
    const day = getDay(date);
    if (!day) return;
    const index = day.tasks.findIndex((t) => t.id === id);
    if (index < 0) return;
    const [task] = day.tasks.splice(index, 1);
    day.tasks.forEach((t, i) => (t.order = i));
    M.touchDay(day);
    markDirty(date);
    saveSoon();
    render({ scrollTop: false });
    showToast('已删除。', { undo: { type: 'delete-task', date, task, index } });
  }

  function moveTask(date, id, direction) {
    const day = getDay(date);
    if (!day) return;
    const from = day.tasks.findIndex((task) => task.id === id && task.main === null);
    if (from < 0) return;
    let to = from + direction;
    while (to >= 0 && to < day.tasks.length && day.tasks[to].main !== null) to += direction;
    if (to < 0 || to >= day.tasks.length) return;
    [day.tasks[from], day.tasks[to]] = [day.tasks[to], day.tasks[from]];
    day.tasks.forEach((task, index) => (task.order = index));
    M.touchDay(day);
    markDirty(date);
    saveSoon();
    render({ scrollTop: false });
  }

  function setMain(date, id) {
    const day = getDay(date);
    const task = findTask(date, id);
    if (!day || !task) return;
    const used = new Set(day.tasks.filter((t) => t.id !== id && t.main !== null).map((t) => t.main));
    const slot = [0, 1, 2].find((i) => !used.has(i));
    if (slot === undefined) {
      showToast('三条主线已经满了，先移出一条。');
      return;
    }
    task.main = slot;
    M.touchDay(day);
    markDirty(date);
    saveSoon();
    render({ scrollTop: false });
    showToast('已放进明日主线。');
  }

  function unsetMain(date, id) {
    const day = getDay(date);
    const task = findTask(date, id);
    if (!day || !task) return;
    task.main = null;
    M.touchDay(day);
    markDirty(date);
    saveSoon();
    render({ scrollTop: false });
  }

  function autoSchedule(date) {
    const day = getDay(date);
    if (!day) return;
    const tasks = day.tasks.filter((t) => !t.start && !t.done);
    if (!tasks.length) {
      showToast('没有待排的任务了。');
      return;
    }
    let windows = [
      [8 * 60 + 30, 12 * 60],
      [13 * 60 + 30, 18 * 60],
      [19 * 60 + 30, 22 * 60 + 30]
    ];
    if (date === M.todayISO()) {
      const now = new Date();
      const nowMin = Math.ceil((now.getHours() * 60 + now.getMinutes() + 5) / 5) * 5;
      windows = windows.map(([start, end]) => [Math.max(start, nowMin), end]).filter(([start, end]) => start + 15 <= end);
    }
    if (!windows.length) {
      showToast('今天剩下的时间不多了，先做眼前这一件吧。');
      return;
    }
    const occupied = day.tasks
      .filter((t) => t.start)
      .map((t) => ({ start: M.toMinutes(t.start), end: (M.toMinutes(t.start) || 0) + (Number(t.duration) || 0) + 10 }))
      .filter((x) => Number.isFinite(x.start))
      .sort((a, b) => a.start - b.start);
    const ordered = tasks.slice().sort((a, b) => {
      const ma = a.main === null || a.main === undefined ? 9 : a.main;
      const mb = b.main === null || b.main === undefined ? 9 : b.main;
      if (ma !== mb) return ma - mb;
      return a.order - b.order;
    });
    let placed = 0;
    for (const task of ordered) {
      const duration = Number(task.duration) || 45;
      let startAt = null;
      for (const [ws, we] of windows) {
        let cursor = ws;
        const inWindow = occupied.filter((x) => x.start < we && x.end > ws).sort((a, b) => a.start - b.start);
        for (const block of inWindow) {
          if (cursor + duration + 10 <= block.start) break;
          cursor = Math.max(cursor, block.end);
        }
        if (cursor + duration <= we) {
          startAt = cursor;
          break;
        }
      }
      if (startAt !== null) {
        task.start = M.fromMinutes(startAt);
        occupied.push({ start: startAt, end: startAt + duration + 10 });
        occupied.sort((a, b) => a.start - b.start);
        placed += 1;
      }
    }
    M.touchDay(day);
    markDirty(date);
    saveSoon();
    render({ scrollTop: false });
    const left = ordered.length - placed;
    showToast(left ? `已排入 ${placed} 项，还有 ${left} 项没放下。` : `已排入 ${placed} 项，时间轴排好了。`);
  }

  function copyYesterday(date) {
    const source = getDay(M.addDays(date, -1));
    const sourceTasks = source ? source.tasks.filter((t) => !t.fixedId) : [];
    if (!sourceTasks.length) {
      showToast('昨天没有留下可以搬过来的安排。');
      return;
    }
    const day = M.ensureDay(S.data, date, { seed: false });
    const existingMain = new Set(day.tasks.filter((t) => t.main !== null).map((t) => t.main));
    sourceTasks.forEach((t, i) => {
      day.tasks.push(
        M.newTask({
          title: t.title,
          domain: t.domain,
          duration: t.duration,
          start: t.start,
          notes: t.notes,
          main: t.main !== null && !existingMain.has(t.main) ? t.main : null,
          order: day.tasks.length
        })
      );
      if (t.main !== null && t.main !== undefined) existingMain.add(t.main);
    });
    M.touchDay(day);
    markDirty(date);
    saveSoon();
    render({ scrollTop: false });
    showToast('已把昨天的安排搬过来，完成状态已清空。');
  }

  function carryYesterday(date) {
    const source = getDay(M.addDays(date, -1));
    const day = M.ensureDay(S.data, date, { seed: false });
    const copies = M.carryoverTasks(source, day);
    if (!copies.length) {
      showToast('没有需要继续的安排。');
      return;
    }
    day.tasks.push(...copies);
    M.touchDay(day);
    markDirty(date);
    saveSoon();
    render({ scrollTop: false });
    showToast(`已带来 ${copies.length} 项，时间留给你重新决定。`);
  }

  // Sealing is a two-second decision, so it must be reversible. The toast carries
  // an undo, and a sealed day also offers "取消封存" whenever it is opened again.
  function unsealDay(date, previous = null, notify = true) {
    const day = getDay(date);
    if (!day || !day.sealed) return;
    day.sealed = false;
    day.sealedAt = null;
    if (previous) {
      if ('plannedAt' in previous) day.plannedAt = previous.plannedAt;
    } else {
      day.plannedAt = null;
    }
    M.touchDay(day);
    S.ui.confirm = null;
    markDirty(date);
    saveSoon();
    render({ scrollTop: false });
    if (notify) showToast('已取消封存，这一天又能改了。');
  }

  function sealDay(date, force = false) {
    const day = getDay(date);
    if (!day) return;
    if (day.sealed) {
      showToast('这一天已经封存了。');
      return;
    }
    if (!M.hasContent(day)) {
      showToast('先写点什么，再封存。');
      return;
    }
    const stats = M.dayStats(day);
    if (!force && stats.open > 0) {
      S.ui.confirm = {
        type: 'seal',
        date,
        kicker: 'SEAL · 封存',
        title: '还有几件事没完成。',
        message: `还有 ${stats.open} 项没有完成。封存不是失败，只是先给今天一个句点。以后想补，也可以再打开。`,
        confirmLabel: '仍然封存',
        cancelLabel: '再等等'
      };
      renderOverlay();
      return;
    }
    const previous = { plannedAt: day.plannedAt };
    day.sealed = true;
    day.sealedAt = new Date().toISOString();
    if (!day.plannedAt) day.plannedAt = day.sealedAt;
    M.touchDay(day);
    S.ui.confirm = null;
    markDirty(date);
    saveSoon();
    render({ scrollTop: false });
    showToast('这一天，已经收进日签墙。', { undo: { type: 'seal', date, previous } });
  }

  function openFocus(date, id) {
    const task = findTask(date, id);
    if (!task) return;
    const saved = task.focusSession;
    const valid = saved && Number.isFinite(saved.totalMs) && saved.totalMs > 0 && Number.isFinite(saved.remainingMs);
    const totalMs = valid ? saved.totalMs : Math.max(1, Number(task.duration) || 25) * 60000;
    S.ui.focus = {
      task: { ...task },
      date,
      totalMs,
      remainingMs: valid ? Math.max(0, Math.min(saved.remainingMs, totalMs)) : totalMs,
      startedAt: valid && !saved.paused && Number.isFinite(saved.startedAt) ? saved.startedAt : Date.now(),
      paused: valid ? Boolean(saved.paused) : false
    };
    S.ui.modal = null;
    S.ui.palette = false;
    focusNotified = false;
    renderOverlay();
    tickFocus();
    persistFocus();
  }

  function persistFocus() {
    const f = S.ui.focus;
    const task = f && findTask(f.date, f.task.id);
    if (!task) return;
    task.focusSession = { totalMs: f.totalMs, remainingMs: f.remainingMs, startedAt: f.startedAt, paused: f.paused };
    M.touchDay(getDay(f.date));
    markDirty(f.date);
    saveSoon();
  }

  function closeFocus() {
    const f = S.ui.focus;
    if (f) {
      tickFocus();
      f.paused = true;
      persistFocus();
    }
    S.ui.focus = null;
    focusNotified = false;
    if (f && S.route.name === 'today' && location.hash === '#/today') render({ scrollTop: false });
    else renderOverlay();
  }

  function formatTimer(ms) {
    const total = Math.max(0, Math.ceil(ms / 1000));
    return `${M.pad(Math.floor(total / 60))}:${M.pad(total % 60)}`;
  }

  function tickFocus() {
    const f = S.ui.focus;
    if (!f) return;
    if (!f.paused) {
      f.remainingMs = M.clamp(f.totalMs - (Date.now() - f.startedAt), 0, f.totalMs);
      if (f.remainingMs <= 0 && !focusNotified) {
        f.paused = true;
        focusNotified = true;
        renderOverlay();
        showToast('时间到了。完成，或者再给自己五分钟。');
        persistFocus();
      }
    }
    const timeEl = document.getElementById('focus-time');
    if (timeEl) timeEl.textContent = formatTimer(f.remainingMs);
    const bar = document.getElementById('focus-progress');
    if (bar) {
      const elapsed = f.totalMs ? 1 - f.remainingMs / f.totalMs : 0;
      bar.style.width = `${M.clamp(elapsed * 100, 0, 100)}%`;
    }
  }

  function toggleFocusPause() {
    const f = S.ui.focus;
    if (!f) return;
    if (f.remainingMs <= 0) {
      f.totalMs += 5 * 60000;
      f.remainingMs += 5 * 60000;
      f.paused = false;
      f.startedAt = Date.now() - (f.totalMs - f.remainingMs);
      focusNotified = false;
      renderOverlay();
      tickFocus();
      persistFocus();
      return;
    }
    if (f.paused) {
      f.paused = false;
      f.startedAt = Date.now() - (f.totalMs - f.remainingMs);
    } else {
      f.remainingMs = M.clamp(f.totalMs - (Date.now() - f.startedAt), 0, f.totalMs);
      f.paused = true;
    }
    renderOverlay();
    tickFocus();
    persistFocus();
  }

  function extendFocus() {
    const f = S.ui.focus;
    if (!f) return;
    tickFocus();
    f.totalMs += 5 * 60000;
    f.remainingMs += 5 * 60000;
    focusNotified = false;
    if (!f.paused) f.startedAt = Date.now() - (f.totalMs - f.remainingMs);
    renderOverlay();
    tickFocus();
    persistFocus();
  }

  function finishFocus() {
    const f = S.ui.focus;
    if (!f) return;
    const task = findTask(f.date, f.task.id);
    if (task && !task.done) {
      tickFocus();
      f.paused = true;
      task.focusSession = { totalMs: f.totalMs, remainingMs: f.remainingMs, startedAt: f.startedAt, paused: true };
      task.focusActualMs = Math.max(0, f.totalMs - f.remainingMs);
      task.done = true;
      task.doneAt = new Date().toISOString();
      const day = getDay(f.date);
      M.touchDay(day);
      markDirty(f.date);
      saveSoon();
    }
    S.ui.focus = null;
    focusNotified = false;
    render({ scrollTop: false });
    showToast('完成了。把这一刻收下。');
  }

  function toggleTheme() {
    const current = S.data.settings.theme;
    S.data.settings.theme = current === 'night' ? 'paper' : 'night';
    markDirty(null);
    saveSoon();
    render({ scrollTop: false });
  }

  function setTheme(theme) {
    if (!['paper', 'night', 'auto'].includes(theme)) return;
    S.data.settings.theme = theme;
    markDirty(null);
    saveSoon();
    render({ scrollTop: false });
  }

  function openSettings() {
    S.ui.modal = 'settings';
    S.ui.palette = false;
    S.ui.confirm = null;
    renderOverlay();
    if (M.aiConfig) {
      M.aiConfig.load(true).then(() => {
        const active = document.activeElement;
        const typingAI = active && typeof active.matches === 'function' && active.matches('[data-ai-key], [data-ai-model-input]');
        if (S.ui.modal === 'settings' && !S.ui.confirm && !typingAI && !active?.matches?.('input, textarea, select') && !$('[data-cloud-email]')?.value && !$('[data-cloud-password]')?.value) renderOverlay();
      });
    }
  }

  function renderAIForm(scope, form, keepDraft) {
    if (S.ui.modal !== 'settings' || scope !== M.aiConfig.syncScope() || form.provider !== M.aiConfig.state.selected) return;
    const currentKey = $('[data-ai-key]');
    const currentModel = $('[data-ai-model-input]');
    if ((currentKey && currentKey.value.trim() !== form.key) || (currentModel && currentModel.value.trim() !== form.model)) return;
    renderOverlay();
    if (keepDraft) {
      const input = $('[data-ai-key]');
      const model = $('[data-ai-model-input]');
      if (input) input.value = form.key;
      if (model) model.value = form.model;
    }
  }

  async function saveAIConfig() {
    if (!M.aiConfig || M.aiConfig.state.busy) return;
    const scope = M.aiConfig.syncScope();
    const form = M.aiConfig.readForm();
    try {
      await M.aiConfig.save(form);
      if (scope === M.aiConfig.syncScope()) showToast(M.aiConfig.state.message || 'AI 配置已保存并启用。');
      renderAIForm(scope, form, false);
    } catch (error) {
      if (scope === M.aiConfig.syncScope()) showToast(error.message || 'AI 配置保存失败。');
      renderAIForm(scope, form, true);
    }
  }

  async function testAIConfig() {
    if (!M.aiConfig || M.aiConfig.state.busy) return;
    const scope = M.aiConfig.syncScope();
    const form = M.aiConfig.readForm();
    try {
      const message = await M.aiConfig.test(form);
      if (scope === M.aiConfig.syncScope()) showToast(message || '连接成功。');
    } catch (error) {
      if (scope === M.aiConfig.syncScope()) showToast(error.message || '连接测试失败，请稍后重试。');
    }
    renderAIForm(scope, form, true);
  }

  async function clearAIConfig() {
    if (!M.aiConfig) return;
    S.ui.confirm = null;
    renderOverlay();
    try {
      await M.aiConfig.clear();
      showToast('AI 配置已移除。');
    } catch (error) {
      showToast(error.message || '移除 AI 配置失败。');
    }
    renderOverlay();
  }

  function openShortcuts() {
    S.ui.modal = 'shortcuts';
    S.ui.palette = false;
    S.ui.confirm = null;
    renderOverlay();
  }

  function closeModal() {
    const wasSettings = S.ui.modal === 'settings';
    S.ui.modal = null;
    S.ui.confirm = null;
    renderOverlay();
    if (wasSettings) render({ scrollTop: false });
  }

  function openPalette() {
    S.ui.palette = true;
    S.ui.paletteQuery = '';
    S.ui.paletteIndex = 0;
    S.ui.modal = null;
    S.ui.confirm = null;
    renderOverlay({ focusPalette: true });
    window.setTimeout(() => {
      const input = $('#palette-input');
      if (input) input.focus();
    }, 20);
  }

  function closePalette() {
    S.ui.palette = false;
    S.ui.paletteQuery = '';
    renderOverlay();
  }

  function focusQuickInput() {
    if (S.route.name !== 'plan' && S.route.name !== 'today') {
      go(`#/plan/${M.addDays(M.todayISO(), 1)}`);
      window.setTimeout(() => {
        const input = $('[data-role="quick-input"]');
        if (input) input.focus();
      }, 160);
      return;
    }
    const input = $('[data-role="quick-input"]');
    if (input) input.focus();
  }

  function focusNextTask() {
    const date = S.route.name === 'today' ? M.todayISO() : activeDate();
    const day = getDay(date);
    if (!day) return;
    const next = M.pickNextTask(day, S.route.name === 'today' ? S.ui.selectedTodayTask : null);
    if (!next) {
      showToast('没有未完成的任务了。');
      return;
    }
    openFocus(date, next.id);
  }

  function downloadText(name, text, type = 'application/json') {
    const blob = new Blob([text], { type });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function exportJSON(silent = false) {
    downloadText(`morrow-backup-${M.todayISO()}.json`, JSON.stringify(S.data, null, 2));
    if (!silent) showToast('JSON 备份已导出。');
  }

  async function backupNow() {
    if (M.storage.mode !== 'server') {
      exportJSON();
      showToast(M.storage.mode === 'cloud' ? '已导出当前云端记录的 JSON 备份。' : '当前是本地模式，已导出 JSON 备份。');
      return;
    }
    try {
      const result = await M.storage.backup();
      showToast(`已备份：${result.file || 'data/backups'}`);
    } catch (err) {
      showToast('备份失败，可以先用“导出 JSON”。');
      console.error(err);
    }
  }

  function printDay(date) {
    if (date) {
      if (S.route.name !== 'day' || S.route.date !== date) {
        go(`#/day/${date}`);
        window.setTimeout(() => window.print(), 550);
        return;
      }
    }
    window.print();
  }

  function settingsFixed(id) {
    return (S.data.settings.fixed || []).find((f) => f.id === id);
  }

  function addFixed() {
    const fixed = S.data.settings.fixed;
    const item = { id: M.uid('f'), title: '', domain: 'study', duration: 30, time: null };
    fixed.push(item);
    markDirty(null);
    saveSoon();
    renderOverlay();
    window.setTimeout(() => {
      const row = $(`[data-fixed-id="${item.id}"]`);
      const input = row ? row.querySelector('[data-setting="fixed-title"]') : null;
      if (input) input.focus();
    }, 30);
  }

  function removeFixed(id) {
    S.data.settings.fixed = S.data.settings.fixed.filter((f) => f.id !== id);
    markDirty(null);
    saveSoon();
    renderOverlay();
  }

  function importFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed || !parsed.days || typeof parsed.days !== 'object') throw new Error('不是 MORROW 的存档');
        S.ui.confirm = {
          type: 'import',
          data: parsed,
          kicker: 'IMPORT · 导入',
          title: '用这份备份替换现在吗？',
          message: '导入会覆盖当前全部数据。如果现在的内容也重要，请先导出一份 JSON 备份。',
          confirmLabel: '确认导入',
          cancelLabel: '取消',
          tone: 'danger'
        };
        renderOverlay();
      } catch (err) {
        showToast(`导入失败：${err.message}`);
      }
    };
    reader.readAsText(file);
  }

  function confirmYes() {
    const c = S.ui.confirm;
    if (!c) return;
    if (c.type === 'seal') {
      S.ui.confirm = null;
      sealDay(c.date, true);
      return;
    }
    if (c.type === 'ai-clear') {
      clearAIConfig();
      return;
    }
    if (c.type === 'import') {
      const hadPendingSave = Boolean(savePromise);
      S.ui.confirm = null;
      S.ui.modal = null;
      S.data = M.normalize(c.data);
      changeVersion += 1;
      S.dirty = new Set(Object.keys(S.data.days));
      S.saveState = 'saving';
      render();
      saveImportedData(hadPendingSave)
        .then((saved) => {
          if (S.demo) showToast('已导入示例预览，退出后不会保留。');
          else if (saved) showToast('导入完成。');
        })
        .catch((err) => {
          console.error(err);
          showToast('导入后的文件写入失败，已保存在浏览器。');
        });
    }
  }

  async function saveImportedData(hadPendingSave) {
    if (S.demo) return null;
    const saved = await saveNow();
    if (!saved) return false;
    // A previous save may have been in flight before the import began.
    // Wait for the imported data itself to be written before reporting success.
    if (hadPendingSave || S.dirty.size || S.saveState !== 'saved') {
      S.saveState = 'saving';
      return Boolean(await saveNow());
    }
    return true;
  }

  function confirmNo() {
    S.ui.confirm = null;
    renderOverlay();
  }

  function executeCommand(id) {
    closePalette();
    const cmd = (M.commands ? M.commands() : []).find((c) => c.id === id);
    if (!cmd) return;
    switch (cmd.action) {
      case 'nav':
        go(cmd.hash);
        break;
      case 'new-task':
        if (S.route.name === 'plan' || S.route.name === 'today') {
          window.setTimeout(focusQuickInput, 80);
        } else {
          go(`#/plan/${M.addDays(M.todayISO(), 1)}`);
          window.setTimeout(focusQuickInput, 180);
        }
        break;
      case 'focus':
        focusNextTask();
        break;
      case 'seal':
        sealDay(M.todayISO());
        break;
      case 'auto':
        autoSchedule(S.route.name === 'plan' ? S.route.date : M.todayISO());
        break;
      case 'theme':
        toggleTheme();
        break;
      case 'settings':
        openSettings();
        break;
      case 'shortcuts':
        openShortcuts();
        break;
      case 'export':
        exportJSON();
        break;
      case 'backup':
        backupNow();
        break;
      case 'print':
        printDay(S.route.name === 'day' ? S.route.date : M.todayISO());
        break;
      case 'archive-search':
        go('#/archive');
        window.setTimeout(() => {
          const input = $('[data-bind="archive-search"]');
          if (input) input.focus();
        }, 180);
        break;
      default:
        break;
    }
  }

  function commands() {
    return [
      { id: 'go-plan', label: '去今夜 · 计划明天', hint: '1', icon: 'moon', action: 'nav', hash: '#/plan', keywords: 'plan tonight' },
      { id: 'go-today', label: '去今日 · 执行今天', hint: '2', icon: 'sun', action: 'nav', hash: '#/today', keywords: 'today' },
      { id: 'go-archive', label: '去日签墙', hint: '3', icon: 'archive', action: 'nav', hash: '#/archive', keywords: 'archive days' },
      { id: 'go-review', label: '打开回顾', hint: '4', icon: 'chart', action: 'nav', hash: '#/review', keywords: 'review week month year 回顾' },
      { id: 'go-finance', label: '打开账本', hint: '5', icon: 'wallet', action: 'nav', hash: '#/finance', keywords: 'finance money ledger 账本 收支' },
      { id: 'new-task', label: '新建一项安排', hint: 'N', icon: 'plus', action: 'new-task', keywords: 'add new task' },
      { id: 'focus', label: '开始专注当前任务', hint: 'F', icon: 'focus', action: 'focus', keywords: 'focus timer' },
      { id: 'seal', label: '封存今天', hint: 'S', icon: 'archive', action: 'seal', keywords: 'seal archive today' },
      { id: 'auto', label: '一键自动排程', icon: 'sparkle', action: 'auto', keywords: 'schedule auto timeline' },
      { id: 'archive-search', label: '搜索日签', icon: 'search', action: 'archive-search', keywords: 'search find' },
      { id: 'theme', label: '切换纸本 / 夜色', icon: 'moon', action: 'theme', keywords: 'dark light theme' },
      { id: 'settings', label: '打开设置', icon: 'settings', action: 'settings', keywords: 'settings goals fixed' },
      { id: 'shortcuts', label: '查看快捷键', hint: '?', icon: 'command', action: 'shortcuts', keywords: 'keys keyboard help' },
      { id: 'backup', label: '立即备份存档', icon: 'download', action: 'backup', keywords: 'backup save' },
      { id: 'export', label: '导出 JSON', icon: 'download', action: 'export', keywords: 'export json' },
      { id: 'print', label: '打印日签', icon: 'print', action: 'print', keywords: 'print pdf paper' }
    ];
  }

  function onQuickInput(input) {
    const preview = input.closest('form') ? input.closest('form').querySelector('[data-role="quick-preview"]') : null;
    if (!preview) return;
    const text = input.value.trim();
    if (!text) {
      preview.innerHTML = '';
      return;
    }
    const parsed = M.parseQuickAdd(text);
    if (!parsed.title) {
      preview.innerHTML = '';
      return;
    }
    const bits = [];
    if (parsed.domain) {
      const d = M.domain(parsed.domain);
      bits.push(`<span class="preview-domain" style="--d:${d.color};--dn:${d.night}"><i></i>${M.escapeHTML(d.short)}</span>`);
    }
    if (parsed.duration) bits.push(`<span>${M.minutesLabel(parsed.duration)}</span>`);
    if (parsed.start) bits.push(`<span>${parsed.start}</span>`);
    preview.innerHTML = bits.join('');
  }

  function onInput(event) {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    composing = Boolean(event.isComposing);
    if (target.matches('[data-role="quick-input"]')) {
      onQuickInput(target);
      return;
    }
    if (target.matches('[data-bind="palette"]')) {
      S.ui.paletteQuery = target.value;
      S.ui.paletteIndex = 0;
      if (!event.isComposing) renderOverlay({ focusPalette: true });
      return;
    }
    if (target.matches('[data-bind="archive-search"]')) {
      S.ui.archiveSearch = target.value;
      clearTimeout(searchTimer);
      if (!event.isComposing) {
        searchTimer = setTimeout(() => render({ scrollTop: false }), 220);
      }
      return;
    }
    if (target.matches('[data-field="title"]')) {
      const row = target.closest('[data-task-id]');
      const date = row && row.dataset.date;
      const task = row && findTask(date, row.dataset.taskId);
      if (!task) return;
      task.title = target.value;
      const day = getDay(date);
      M.touchDay(day);
      markDirty(date);
      saveSoon();
      const timelineTitle = $(`.timeline-title[data-id="${task.id}"]`);
      if (timelineTitle) timelineTitle.textContent = task.title;
      if (date === M.todayISO()) updateSealAvailability();
      return;
    }
    if (target.matches('[data-field="notes"]')) {
      const row = target.closest('[data-task-id]');
      const date = row && row.dataset.date;
      const task = row && findTask(date, row.dataset.taskId);
      if (!task) return;
      task.notes = target.value;
      M.touchDay(getDay(date));
      markDirty(date);
      saveSoon();
      return;
    }
    if (target.matches('[data-field="intention"]')) {
      const date = target.dataset.date;
      const day = getDay(date);
      if (!day) return;
      day.intention = target.value;
      M.touchDay(day);
      markDirty(date);
      saveSoon();
      return;
    }
    if (target.matches('[data-field="note"]')) {
      const date = target.dataset.date;
      const day = getDay(date);
      if (!day) return;
      day.note = target.value;
      M.touchDay(day);
      markDirty(date);
      saveSoon();
      if (date === M.todayISO()) updateSealAvailability();
      return;
    }
    if (target.matches('[data-week-note]')) {
      const key = target.dataset.weekNote;
      if (!S.data.weeks[key]) S.data.weeks[key] = {};
      S.data.weeks[key].note = target.value;
      markDirty(null);
      saveSoon();
      return;
    }
    if (target.matches('[data-review-field]')) {
      const { reviewPeriod: period, reviewDate: date, reviewField: field } = target.dataset;
      if (!['day', 'week', 'month', 'year', 'range'].includes(period) || !['events', 'bright', 'learn', 'next'].includes(field)) return;
      const rangeParts = period === 'range' ? String(date || '').split('_') : [];
      if (period === 'range' ? rangeParts.length !== 2 || !M.customPeriod(rangeParts[0], rangeParts[1]) : !/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return;
      if (!S.data.reviews) S.data.reviews = {};
      if (!S.data.reviews[period]) S.data.reviews[period] = {};
      if (!S.data.reviews[period][date] || typeof S.data.reviews[period][date] !== 'object') S.data.reviews[period][date] = {};
      S.data.reviews[period][date][field] = target.value;
      markDirty(null);
      return;
    }
    if (target.matches('[data-review-day-note]')) {
      const date = target.dataset.reviewDayNote;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '') || M.isoLocal(M.parseISO(date)) !== date) return;
      const day = getDay(date) || M.ensureDay(S.data, date, { seed: false });
      day.note = target.value;
      M.touchDay(day);
      markDirty(date);
      return;
    }
    if (target.matches('[data-ai-region]') && M.aiConfig && !M.aiConfig.state.loading && !M.aiConfig.state.busy) {
      M.aiConfig.choose(target.value);
      renderOverlay();
      $('[data-ai-region]')?.focus();
      return;
    }
    if (target.matches('[data-ai-model-input]')) {
      if (M.aiConfig) M.aiConfig.state.selectedModel = target.value;
      return;
    }
    if (target.matches('[data-setting="name"]')) {
      S.data.me.name = target.value;
      markDirty(null);
      saveSoon();
      return;
    }
    if (target.matches('[data-setting="fixed-title"]')) {
      const row = target.closest('[data-fixed-id]');
      const fixed = row && settingsFixed(row.dataset.fixedId);
      if (!fixed) return;
      fixed.title = target.value;
      markDirty(null);
      saveSoon();
    }
  }

  function onChange(event) {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    if (target.matches('[data-archive-month]') && S.route.name === 'archive') {
      S.ui.archiveMonth = target.value;
      render({scrollTop:false});
      return;
    }
    if (target.matches('input[data-plan-date]')) {
      const date = target.value;
      if (S.route.name === 'plan' && /^\d{4}-\d{2}-\d{2}$/.test(date) && M.isoLocal(M.parseISO(date)) === date) {
        go(`#/plan/${date}`);
      } else if (S.route.name === 'plan') {
        target.value = S.route.date;
      }
      return;
    }
    if (target.matches('input[data-review-date]')) {
      const date = target.value;
      if (/^\d{4}-\d{2}-\d{2}$/.test(date) && M.isoLocal(M.parseISO(date)) === date) go(`#/review/${S.route.period}/${date}`);
      return;
    }
    if (target.matches('#import-file')) {
      const file = target.files && target.files[0];
      target.value = '';
      importFile(file);
      return;
    }
    if (target.matches('[data-setting="domain-name"]')) {
      const id = target.dataset.domain;
      const name = target.value.trim().slice(0, 24);
      if (!name) {
        target.value = M.domain(id).name;
        showToast('领域名称不能为空。');
        return;
      }
      if (M.DOMAINS.some((d) => d.id !== id && d.name === name)) {
        target.value = M.domain(id).name;
        showToast('这个领域名称已经存在。');
        return;
      }
      S.data.domains = S.data.domains || [];
      const item = S.data.domains.find((d) => d.id === id);
      if (item) item.name = name;
      else S.data.domains.push({ id, name });
      M.configureDomains(S.data);
      Object.keys(S.data.days).forEach(markDirty);
      markDirty(null);
      saveSoon();
      render({ scrollTop: false });
      renderOverlay();
      return;
    }
    if (target.matches('[data-field="domain"]')) {
      const row = target.closest('[data-task-id]');
      const date = row && row.dataset.date;
      const task = row && findTask(date, row.dataset.taskId);
      if (!task) return;
      task.domain = M.normalizeDomain(target.value);
      M.touchDay(getDay(date));
      markDirty(date);
      saveSoon();
      render({ scrollTop: false });
      return;
    }
    if (target.matches('[data-field="duration"]')) {
      const row = target.closest('[data-task-id]');
      const date = row && row.dataset.date;
      const task = row && findTask(date, row.dataset.taskId);
      if (!task) return;
      const value = Number(target.value);
      task.duration = Number.isFinite(value) ? M.clamp(Math.round(value), 0, 600) : 0;
      M.touchDay(getDay(date));
      markDirty(date);
      saveSoon();
      render({ scrollTop: false });
      return;
    }
    if (target.matches('[data-field="start"]')) {
      const row = target.closest('[data-task-id]');
      const date = row && row.dataset.date;
      const task = row && findTask(date, row.dataset.taskId);
      if (!task) return;
      task.start = target.value || null;
      M.touchDay(getDay(date));
      markDirty(date);
      saveSoon();
      render({ scrollTop: false });
      return;
    }
    if (target.matches('[data-setting="goal"]')) {
      const id = target.dataset.domain;
      const value = Number(target.value);
      S.data.settings.goals[id] = Number.isFinite(value) ? M.clamp(Math.round(value * 60), 0, 4800) : 0;
      markDirty(null);
      saveSoon();
      return;
    }
    if (target.matches('[data-setting="daily-capacity"]')) {
      const value = Number(target.value);
      S.data.settings.dailyCapacity = Number.isFinite(value) && value > 0 ? M.clamp(Math.round(value * 60), 30, 1440) : 480;
      target.value = M.hoursValue(S.data.settings.dailyCapacity);
      markDirty(null);
      saveSoon();
      return;
    }
    if (target.matches('[data-setting="start-page"]')) {
      S.data.settings.startPage = ['auto', 'today', 'plan'].includes(target.value) ? target.value : 'auto';
      markDirty(null);
      saveSoon();
      return;
    }
    if (target.matches('[data-setting="fixed-domain"]')) {
      const row = target.closest('[data-fixed-id]');
      const fixed = row && settingsFixed(row.dataset.fixedId);
      if (!fixed) return;
      fixed.domain = M.normalizeDomain(target.value);
      markDirty(null);
      saveSoon();
      return;
    }
    if (target.matches('[data-setting="fixed-duration"]')) {
      const row = target.closest('[data-fixed-id]');
      const fixed = row && settingsFixed(row.dataset.fixedId);
      if (!fixed) return;
      fixed.duration = M.clamp(Number(target.value) || 30, 5, 300);
      markDirty(null);
      saveSoon();
      return;
    }
    if (target.matches('[data-setting="fixed-time"]')) {
      const row = target.closest('[data-fixed-id]');
      const fixed = row && settingsFixed(row.dataset.fixedId);
      if (!fixed) return;
      fixed.time = target.value || null;
      markDirty(null);
      saveSoon();
      return;
    }
  }

  function onSubmit(event) {
    const form = event.target;
    if (!(form instanceof HTMLElement) || !form.matches('[data-role="quick-form"]')) return;
    event.preventDefault();
    const input = form.querySelector('[data-role="quick-input"]');
    const date = form.dataset.date;
    if (!input) return;
    const task = addQuickTask(date, input.value);
    if (!task) return;
    render({ scrollTop: false });
    window.setTimeout(() => {
      const nextInput = document.querySelector(`[data-role="quick-input"]`);
      if (nextInput) nextInput.focus();
    }, 20);
  }

  function openPaletteListAction() {
    const input = $('#palette-input');
    if (!input) return;
    S.ui.paletteQuery = input.value;
    const all = commands();
    const q = S.ui.paletteQuery.trim().toLowerCase();
    const filtered = all.filter((cmd) => `${cmd.label} ${cmd.hint || ''} ${cmd.keywords || ''}`.toLowerCase().includes(q));
    if (!filtered.length) return;
    const index = M.clamp(S.ui.paletteIndex, 0, filtered.length - 1);
    executeCommand(filtered[index].id);
  }

  function onKeyDown(event) {
    const key = event.key;
    const meta = event.ctrlKey || event.metaKey;
    const target = event.target;
    const typing = target instanceof HTMLElement && (target.matches('input, textarea, select') || target.isContentEditable);

    if (key === 'Enter' && !event.isComposing && !composing && typing) {
      if (target.matches('[data-cloud-password]')) {
        event.preventDefault();
        target.closest('.cloud-settings')?.querySelector('[data-cloud-action="login"]')?.click();
        return;
      }
      if (meta && target.matches('[data-ai-question]')) {
        event.preventDefault();
        target.closest('.review-ai')?.querySelector('[data-ai-generate]')?.click();
        return;
      }
    }
    if (meta && key.toLowerCase() === 'k') {
      event.preventDefault();
      if (S.ui.palette) closePalette();
      else openPalette();
      return;
    }

    if (key === 'Escape') {
      if (S.ui.focus) {
        closeFocus();
        event.preventDefault();
        return;
      }
      if (S.ui.palette) {
        closePalette();
        event.preventDefault();
        return;
      }
      if (S.ui.confirm) {
        S.ui.confirm = null;
        renderOverlay();
        event.preventDefault();
        return;
      }
      if (S.ui.modal) {
        closeModal();
        event.preventDefault();
        return;
      }
      if (typing) {
        if (target.matches('.main-new')) target.value = '';
        target.blur();
        event.preventDefault();
        return;
      }
    }

    if (S.ui.palette) {
      const q = S.ui.paletteQuery.trim().toLowerCase();
      const filtered = commands().filter((cmd) => `${cmd.label} ${cmd.hint || ''} ${cmd.keywords || ''}`.toLowerCase().includes(q));
      if (key === 'ArrowDown') {
        event.preventDefault();
        S.ui.paletteIndex = Math.min(filtered.length - 1, (S.ui.paletteIndex || 0) + 1);
        renderOverlay({ focusPalette: true });
        return;
      }
      if (key === 'ArrowUp') {
        event.preventDefault();
        S.ui.paletteIndex = Math.max(0, (S.ui.paletteIndex || 0) - 1);
        renderOverlay({ focusPalette: true });
        return;
      }
      if (key === 'Enter') {
        event.preventDefault();
        openPaletteListAction();
        return;
      }
      if (key === 'Escape') return;
      if (typing) return;
    }

    if (S.ui.focus) {
      if (key === ' ') {
        event.preventDefault();
        toggleFocusPause();
      }
      return;
    }

    if (typing) {
      if (target.matches('.main-new') && key === 'Enter') {
        event.preventDefault();
        const text = target.value;
        if (text.trim()) addMainTask(target.dataset.date, Number(target.dataset.slot), text);
        return;
      }
      if (target.matches('[data-field="title"]') && key === 'Enter') {
        event.preventDefault();
        target.blur();
        return;
      }
      return;
    }

    if (S.ui.modal || S.ui.confirm) return;

    if (key === '?') {
      event.preventDefault();
      openShortcuts();
      return;
    }
    if (key.toLowerCase() === 'n') {
      event.preventDefault();
      focusQuickInput();
      return;
    }
    if (key.toLowerCase() === 'f') {
      event.preventDefault();
      focusNextTask();
      return;
    }
    if (key.toLowerCase() === 't') {
      event.preventDefault();
      go('#/today');
      return;
    }
    if (key.toLowerCase() === 's') {
      event.preventDefault();
      sealDay(M.todayISO());
      return;
    }
    if (key === '1') {
      event.preventDefault();
      go('#/plan');
      return;
    }
    if (key === '2') {
      event.preventDefault();
      go('#/today');
      return;
    }
    if (key === '3') {
      event.preventDefault();
      go('#/archive');
      return;
    }
    if (key === '4') {
      event.preventDefault();
      go('#/review');
      return;
    }
    if (key === '5') {
      event.preventDefault();
      go('#/finance');
      return;
    }
    if (key === 'ArrowLeft' && (S.route.name === 'plan' || S.route.name === 'day')) {
      event.preventDefault();
      go(`#/${S.route.name}/${M.addDays(S.route.date, -1)}`);
      return;
    }
    if (key === 'ArrowRight' && (S.route.name === 'plan' || S.route.name === 'day')) {
      event.preventDefault();
      go(`#/${S.route.name}/${M.addDays(S.route.date, 1)}`);
    }
  }

  function onClick(event) {
    const target = event.target;
    if (!(target instanceof Element)) return;

    const sectionButton = target.closest('[data-mobile-section]');
    if (sectionButton) {
      const group = sectionButton.closest('[data-mobile-group]');
      if (group) {
        event.preventDefault();
        M.selectMobileSection(group.dataset.mobileGroup, sectionButton.dataset.mobileSection);
        updateMobileSections(group.parentElement);
        const modalBody = group.closest?.('.modal-body');
        if (modalBody) modalBody.scrollTop = 0;
        else if (group.getBoundingClientRect?.().top < 0) group.scrollIntoView?.({ block: 'start' });
      }
      return;
    }

    const command = target.closest('[data-command]');
    if (command) {
      event.preventDefault();
      executeCommand(command.dataset.command);
      return;
    }

    const actionEl = target.closest('[data-action]');
    if (!actionEl) return;
    const action = actionEl.dataset.action;
    if (actionEl instanceof HTMLButtonElement && actionEl.disabled) return;

    if (action === 'modal-backdrop') {
      if (event.target !== actionEl) return;
      closeModal();
      return;
    }
    if (action === 'close-palette') {
      if (event.target !== actionEl && !target.closest('.palette')) return;
      if (event.target === actionEl) closePalette();
      return;
    }
    if (action === 'toast-undo') {
      undoLast();
      toastRoot.innerHTML = '';
      return;
    }

    event.preventDefault();
    const date = actionEl.dataset.date || activeDate();
    const id = actionEl.dataset.id;

    switch (action) {
      case 'edit-task': {
        const row = actionEl.closest('[data-task-id]');
        row?.querySelector('[data-field="title"]')?.focus();
        break;
      }
      case 'add-domain-inline': {
        const row = actionEl.closest('[data-task-id]');
        const task = row && findTask(row.dataset.date, row.dataset.taskId);
        if (!task) break;
        const value = window.prompt('新领域叫什么名字？');
        if (value === null) break;
        const name = value.trim().slice(0, 24);
        if (!name) { showToast('请输入领域名称。'); break; }
        if (Object.values(M.DOMAIN_MAP).some((item) => item.name === name)) { showToast('这个领域名称已经存在。'); break; }
        const domainId = `custom_${M.uid('d')}`;
        S.data.domains = S.data.domains || [];
        S.data.domains.push({ id: domainId, name });
        M.configureDomains(S.data);
        task.domain = domainId;
        M.touchDay(getDay(row.dataset.date));
        markDirty(row.dataset.date);
        saveSoon();
        render({ scrollTop: false });
        break;
      }
      case 'prev-date':
        if (S.route.name === 'plan' || S.route.name === 'day') go(`#/${S.route.name}/${M.addDays(S.route.date, -1)}`);
        break;
      case 'next-date':
        if (S.route.name === 'plan' || S.route.name === 'day') go(`#/${S.route.name}/${M.addDays(S.route.date, 1)}`);
        break;
      case 'prev-week':
        go(`#/review/${M.addDays(S.route.name === 'review' ? S.route.date : M.todayISO(), -7)}`);
        break;
      case 'next-week':
        go(`#/review/${M.addDays(S.route.name === 'review' ? S.route.date : M.todayISO(), 7)}`);
        break;
      case 'review-previous':
      case 'review-next': {
        const period = S.route.period || 'week';
        const range = M.reviewPeriod(period, S.route.date);
        go(`#/review/${period}/${action === 'review-previous' ? range.previous : range.next}`);
        break;
      }
      case 'mark-planned': {
        const day = getDay(date);
        if (!day) break;
        if (day.plannedAt) {
          showToast('明天的计划已经写好了。去睡吧。');
          break;
        }
        day.plannedAt = new Date().toISOString();
        M.touchDay(day);
        markDirty(date);
        saveSoon();
        render({ scrollTop: false });
        showToast(
          date === M.todayISO()
            ? '今天也来得及。'
            : date === M.addDays(M.todayISO(), 1)
              ? '明天见。晚安。'
              : '这一天，提前写好了。'
        );
        break;
      }
      case 'toggle-task':
        toggleTask(date, id);
        break;
      case 'choose-today-task': {
        const task = findTask(M.todayISO(), id);
        if (task && !task.done) {
          S.ui.selectedTodayTask = task.id;
          render({ scrollTop: false });
        }
        break;
      }
      case 'delete-task':
        deleteTask(date, id);
        break;
      case 'move-task-up':
      case 'move-task-down':
        moveTask(date, id, action === 'move-task-up' ? -1 : 1);
        break;
      case 'set-main':
        setMain(date, id);
        break;
      case 'unset-main':
        unsetMain(date, id);
        break;
      case 'toggle-note': {
        if (S.ui.openNotes.has(id)) S.ui.openNotes.delete(id);
        else S.ui.openNotes.add(id);
        render({ scrollTop: false });
        window.setTimeout(() => {
          const textarea = $(`[data-task-id="${id}"] [data-field="notes"]`);
          if (textarea) textarea.focus();
        }, 30);
        break;
      }
      case 'clear-time': {
        const task = findTask(date, id);
        if (!task) break;
        task.start = null;
        M.touchDay(getDay(date));
        markDirty(date);
        saveSoon();
        render({ scrollTop: false });
        break;
      }
      case 'auto-schedule':
        autoSchedule(date);
        break;
      case 'reveal-task': {
        const row = $(`[data-task-id="${id}"]`);
        if (row) {
          row.scrollIntoView({ behavior: 'smooth', block: 'center' });
          row.classList.add('flash');
          window.setTimeout(() => row.classList.remove('flash'), 900);
          const input = row.querySelector('[data-field="title"]');
          if (input) window.setTimeout(() => input.focus({ preventScroll: true }), 320);
        }
        break;
      }
      case 'quick-add':
        addTask(date, {
          title: actionEl.dataset.title,
          domain: actionEl.dataset.domain,
          duration: Number(actionEl.dataset.duration) || S.data.settings.defaultDuration
        });
        render({ scrollTop: false });
        break;
      case 'start-focus':
        openFocus(date, id);
        break;
      case 'seal-day':
        sealDay(date);
        break;
      case 'unseal-day':
        unsealDay(date);
        break;
      case 'copy-yesterday':
        copyYesterday(date);
        break;
      case 'carry-yesterday':
        carryYesterday(date);
        break;
      case 'print-day':
        printDay(actionEl.dataset.date);
        break;
      case 'focus-close':
        closeFocus();
        break;
      case 'focus-pause':
        toggleFocusPause();
        break;
      case 'focus-plus':
        extendFocus();
        break;
      case 'focus-finish':
        finishFocus();
        break;
      case 'toggle-theme':
        toggleTheme();
        break;
      case 'set-theme':
        setTheme(actionEl.dataset.theme);
        break;
      case 'ai-provider':
        if (M.aiConfig && !M.aiConfig.state.loading && !M.aiConfig.state.busy && actionEl.dataset.provider) {
          M.aiConfig.choose(actionEl.dataset.provider);
          renderOverlay();
        }
        break;
      case 'ai-toggle-key': {
        const input = $('[data-ai-key]');
        if (!input) break;
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        actionEl.innerHTML = M.views._helpers.icon(show ? 'eyeOff' : 'eye');
        actionEl.setAttribute('aria-label', show ? '隐藏 API Key' : '显示 API Key');
        input.focus();
        break;
      }
      case 'ai-save':
        saveAIConfig();
        break;
      case 'ai-test':
        testAIConfig();
        break;
      case 'ai-clear':
        S.ui.confirm = {
          type: 'ai-clear',
          kicker: 'AI · 移除配置',
          title: '要移除 AI 连接吗？',
          message: '移除后，回顾页的自动分析和对话会停止，直到你重新填写 API Key。已经写下的回顾记录不会受影响。',
          confirmLabel: '移除配置',
          cancelLabel: '保留',
          tone: 'danger'
        };
        renderOverlay();
        break;
      case 'open-settings':
        if (['connection', 'storage'].includes(actionEl.dataset.section)) M.selectMobileSection('settings', actionEl.dataset.section);
        openSettings();
        if (actionEl.dataset.section === 'storage') document.querySelector('[data-mobile-panel="storage"]')?.scrollIntoView?.({block:'start'});
        break;
      case 'open-shortcuts':
        openShortcuts();
        break;
      case 'open-palette':
        openPalette();
        break;
      case 'close-modal':
        closeModal();
        break;
      case 'filter-archive':
        S.ui.archiveFilter = actionEl.dataset.filter || 'all';
        render({ scrollTop: false });
        break;
      case 'clear-archive-filter':
        S.ui.archiveMonth = '';
        S.ui.archiveFilter = 'all';
        S.ui.archiveSearch = '';
        render({ scrollTop: false });
        break;
      case 'add-fixed':
        addFixed();
        break;
      case 'add-domain': {
        let name = '新领域';
        let suffix = 2;
        while (M.DOMAINS.some((d) => d.name === name)) name = `新领域 ${suffix++}`;
        const id = `custom_${M.uid('d')}`;
        S.data.domains = S.data.domains || [];
        S.data.domains.push({ id, name });
        M.configureDomains(S.data);
        markDirty(null);
        saveSoon();
        render({ scrollTop: false });
        renderOverlay();
        const input = document.querySelector(`[data-setting="domain-name"][data-domain="${id}"]`);
        if (input) { input.focus(); input.select(); }
        break;
      }
      case 'remove-domain':
      case 'restore-domain': {
        const domain = M.DOMAIN_MAP[actionEl.dataset.domain];
        if (!domain || (action === 'remove-domain' && M.DOMAINS.length <= 1)) break;
        S.data.domains = S.data.domains || [];
        let saved = S.data.domains.find((item) => item.id === domain.id);
        if (!saved) { saved = { id: domain.id, name: domain.name }; S.data.domains.push(saved); }
        saved.archived = action === 'remove-domain';
        M.configureDomains(S.data);
        markDirty(null);
        saveSoon();
        render({ scrollTop: false });
        renderOverlay();
        showToast(saved.archived ? '领域已移除，历史安排仍保留原领域。' : '领域已恢复。');
        break;
      }
      case 'remove-fixed':
        removeFixed(actionEl.dataset.id);
        break;
      case 'backup-now':
        backupNow();
        break;
      case 'download-original': {
        const key = actionEl.dataset.copy;
        if (S.demo || M.storage.mode === 'cloud' || !/^morrow\.damaged\.v1\.\d{13}$/.test(key)) break;
        const raw = localStorage.getItem(key);
        if (raw !== null) downloadText(`morrow-original-${key.split('.').pop()}.json`, raw);
        else showToast('找不到这份本地副本。');
        break;
      }
      case 'export-json':
        exportJSON();
        break;
      case 'confirm-yes':
        confirmYes();
        break;
      case 'confirm-no':
        confirmNo();
        break;
      default:
        break;
    }
  }

  function onDragStart(event) {
    const handle = event.target instanceof Element ? event.target.closest('.drag-handle') : null;
    if (!handle) return;
    const row = handle.closest('[data-task-id]');
    if (!row) return;
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', row.dataset.taskId);
    row.classList.add('is-dragging');
    S._dragId = row.dataset.taskId;
    S._dragDate = row.dataset.date;
  }

  function onDragOver(event) {
    if (!S._dragId) return;
    const row = event.target instanceof Element ? event.target.closest('.task-row') : null;
    if (!row || row.dataset.date !== S._dragDate) return;
    event.preventDefault();
    $$('.task-row.is-drop-before,.task-row.is-drop-after').forEach((el) => el.classList.remove('is-drop-before', 'is-drop-after'));
    const rect = row.getBoundingClientRect();
    row.classList.add(event.clientY < rect.top + rect.height / 2 ? 'is-drop-before' : 'is-drop-after');
  }

  function onDrop(event) {
    if (!S._dragId) return;
    const row = event.target instanceof Element ? event.target.closest('.task-row') : null;
    if (!row) return;
    event.preventDefault();
    const date = S._dragDate;
    const day = getDay(date);
    if (!day) return;
    const from = day.tasks.findIndex((t) => t.id === S._dragId);
    const to = day.tasks.findIndex((t) => t.id === row.dataset.taskId);
    if (from < 0 || to < 0 || from === to) return;
    const rect = row.getBoundingClientRect();
    const after = event.clientY >= rect.top + rect.height / 2;
    const [moved] = day.tasks.splice(from, 1);
    let insert = day.tasks.findIndex((t) => t.id === row.dataset.taskId);
    if (insert < 0) insert = day.tasks.length;
    else if (after) insert += 1;
    day.tasks.splice(insert, 0, moved);
    day.tasks.forEach((t, i) => (t.order = i));
    M.touchDay(day);
    markDirty(date);
    saveSoon();
    cleanDrag();
    render({ scrollTop: false });
  }

  function cleanDrag() {
    S._dragId = null;
    S._dragDate = null;
    $$('.is-dragging,.is-drop-before,.is-drop-after').forEach((el) => el.classList.remove('is-dragging', 'is-drop-before', 'is-drop-after'));
  }

  function onDragEnd() {
    cleanDrag();
  }

  function onFocusOut(event) {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    if (!target.matches('.main-new')) return;
    const value = target.value.trim();
    if (!value) return;
    addMainTask(target.dataset.date, Number(target.dataset.slot), value);
  }

  function onCompositionStart() {
    composing = true;
  }

  function onCompositionEnd(event) {
    composing = false;
    const target = event.target;
    if (target instanceof HTMLElement) {
      if (target.matches('[data-bind="palette"]')) {
        S.ui.paletteQuery = target.value;
        renderOverlay({ focusPalette: true });
      } else if (target.matches('[data-bind="archive-search"]')) {
        S.ui.archiveSearch = target.value;
        render({ scrollTop: false });
      } else if (target.matches('[data-role="quick-input"]')) {
        onQuickInput(target);
      }
    }
  }

  function bindEvents() {
    let swipe = null;
    document.addEventListener('touchstart', (event) => {
      const row = event.target.closest?.('.task-row, .main-slot.has-task');
      if (!row || event.touches.length !== 1) { swipe = null; return; }
      swipe = { row, x: event.touches[0].clientX, y: event.touches[0].clientY };
    }, { passive: true });
    document.addEventListener('touchend', (event) => {
      if (!swipe || !event.changedTouches.length) return;
      const dx = event.changedTouches[0].clientX - swipe.x;
      const dy = event.changedTouches[0].clientY - swipe.y;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        document.querySelectorAll('.task-row.swipe-open, .main-slot.swipe-open').forEach((row) => { if (row !== swipe.row) row.classList.remove('swipe-open'); });
        swipe.row.classList.toggle('swipe-open', dx < 0);
      }
      swipe = null;
    }, { passive: true });
    document.addEventListener('click', onClick);
    document.addEventListener('input', onInput);
    document.addEventListener('change', onChange);
    document.addEventListener('submit', onSubmit);
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('focusout', onFocusOut);
    document.addEventListener('dragstart', onDragStart);
    document.addEventListener('dragover', onDragOver);
    document.addEventListener('drop', onDrop);
    document.addEventListener('dragend', onDragEnd);
    document.addEventListener('compositionstart', onCompositionStart);
    document.addEventListener('compositionend', onCompositionEnd);
    window.addEventListener('hashchange', () => {
      S.ui.palette = false;
      S.ui.modal = null;
      S.ui.confirm = null;
      if (S.ui.focus) closeFocus();
      render();
    });
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flush();
    });
  }

  function startClock() {
    const tick = () => {
      const now = new Date();
      const time = now.toTimeString().slice(0, 5);
      $$('[data-clock]').forEach((el) => (el.textContent = time));
      if (S.data && S.data.settings.theme === 'auto') applyTheme();
      const today = M.todayISO();
      if (today !== S._today) {
        S._today = today;
        if (S.route.name === 'today') render({ scrollTop: false });
      }
    };
    tick();
    window.setInterval(tick, 20000);
  }

  function startFocusTimer() {
    window.setInterval(tickFocus, 500);
  }

  function localModeHint() {
    if (S.demo || M.storage.mode !== 'local' || M.cloud?.useRemoteReview?.()) return;
    let shown = false;
    try {
      shown = localStorage.getItem('morrow.localHint') === '1';
    } catch {
      /* ignore */
    }
    if (shown) return;
    try {
      localStorage.setItem('morrow.localHint', '1');
    } catch {
      /* ignore */
    }
    window.setTimeout(() => {
      const host = window.location.hostname;
      const localHost = !host || host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
      showToast(localHost ? '现在是浏览器本地模式。双击“启动 MORROW.bat”即可启用文件存档。' : '在设置中的“多设备同步”登录，即可查看你的云端记录。');
    }, 1600);
  }

  async function boot() {
    app.innerHTML = `<div class="boot-screen"><div class="boot-mark">M<span>·</span></div><p>MORROW · 明日</p><em>正在打开手帐…</em></div>`;
    S.demo = new URLSearchParams(location.search).has('demo');
    const loaded = S.demo ? {} : await M.storage.load();
    let importedLocal = false;
    let importedNewer = false;

    if (S.demo) {
      S.data = M.normalize(M.demoData());
      S.saveState = 'demo';
    } else if (loaded.serverData) {
      const serverData = M.normalize(loaded.serverData);
      if (loaded.localData) {
        const localData = M.normalize(loaded.localData);
        const serverTime = Date.parse(serverData.updatedAt || (serverData.meta && serverData.meta.savedAt) || '') || 0;
        const localTime = Date.parse(localData.updatedAt || (localData.meta && localData.meta.savedAt) || '') || 0;
        if (localTime > serverTime + 1500) {
          S.data = localData;
          importedLocal = true;
          importedNewer = true;
        } else {
          S.data = serverData;
        }
      } else {
        S.data = serverData;
      }
      S.saveState = 'saved';
    } else if (loaded.localData) {
      S.data = M.normalize(loaded.localData);
      importedLocal = true;
      S.saveState = 'saved';
    } else {
      S.data = M.newData();
      S.saveState = 'saved';
    }

    if (!S.demo && M.cloud) {
      const restoredCloud = await M.cloud.restore(S.data);
      if (restoredCloud && restoredCloud.data) {
        S.data = M.normalize(restoredCloud.data);
        M.storage.mode = 'cloud';
        importedLocal = false;
        importedNewer = false;
      } else if (M.cloud.state.phase === 'choose' || M.cloud.state.phase === 'signed_in') {
        S.ui.modal = 'settings';
      }
    }
    M.configureDomains(S.data);
    if (!location.hash || location.hash === '#') {
      const initial = parseRoute();
      history.replaceState(null, '', `#/${initial.name}`);
    }
    S.route = parseRoute();
    if (S.route.name === 'plan') S.planDate = S.route.date;
    ensureRouteDay(S.route);
    bindEvents();
    render();
    S._today = M.todayISO();
    startClock();
    startFocusTimer();
    document.body.classList.add('booted');
    if (M.aiConfig) {
      M.aiConfig.load().then(() => {
        if (S.ui.modal === 'settings' && !document.activeElement?.matches?.('input,textarea,select') && !$('[data-cloud-email]')?.value && !$('[data-cloud-password]')?.value) renderOverlay();
        else if (!S.ui.modal && S.route.name === 'review' && !$('[data-ai-question]')?.value && !document.activeElement?.matches?.('textarea,input,select')) render({ scrollTop: false });
      });
    }
    if (importedLocal && loaded.serverUp) {
      S.dirty = new Set(Object.keys(S.data.days));
      saveSoon();
      showToast(importedNewer ? '浏览器里有更新的数据，已同步到文件存档。' : '已把浏览器里的旧数据接入文件存档。');
    } else {
      localModeHint();
    }
    if (M.storage.mode === 'cloud') { M.cloud.startPolling(); if (M.cloud.state.status === 'pending') M.cloud.sync(); }

  }

  function resetPrivateFilters() {
    S.ui.archiveSearch = '';
    S.ui.archiveMonth = '';
    S.ui.archiveFilter = 'all';
    S.ui.selectedTodayTask = null;
    mobileSections.delete('finance');
    mobileSections.delete('review');
  }
  M.enterCloud = function (data) {
    if (M.storage.mode !== 'cloud') resetPrivateFilters();
    if (!data || !data.days) throw new Error('云端记录格式不正确，未修改本机数据。');
    S.data = M.normalize(data);
    M.storage.mode = 'cloud';
    M.cloud.startPolling();
    S.dirty.clear();
    S.saveState = 'saved';
    M.configureDomains(S.data);
    render({ scrollTop: false });
  };
  M.leaveCloud = function (data, previousMode) {
    resetPrivateFilters();
    if (!data || !data.days) throw new Error('本机记录不可用，请先导出备份。');
    S.data = M.normalize(data);
    M.storage.mode = previousMode === 'server' ? 'server' : 'local';
    S.dirty.clear();
    S.saveState = 'saved';
    M.configureDomains(S.data);
    render({ scrollTop: false });
  };
  M.canApplyCloudRemote = function () {
    const active = document.activeElement;
    const typing = active && typeof active.matches === 'function' && (active.matches('input, textarea, select') || active.isContentEditable);
    return M.storage.mode === 'cloud' && S.saveState === 'saved' && S.dirty.size === 0 && !savePromise && !typing && !S.ui.modal && !S.ui.confirm && !S.ui.palette && !S.ui.focus && !M.financeIsEditing?.();
  };
  let lastAIScope = null;
  M.onCloudStatus = function () {
    updateSaveUI();
    if (!M.aiConfig) return;
    const scope = M.aiConfig.syncScope();
    if (lastAIScope === scope) return;
    lastAIScope = scope;
    if (S.ui.modal === 'settings') {
      renderOverlay();
      M.aiConfig.load().then(() => {
        if (S.ui.modal === 'settings' && scope === M.aiConfig.syncScope() && !document.activeElement?.matches('[data-ai-key], [data-ai-model-input]')) renderOverlay();
      });
    }
  };
  M.saveFinance = function () {
    markDirty(null);
    saveSoon();
    render({ scrollTop: false });
  };
  M.renderOverlay = renderOverlay;
  M.commands = commands;
  M.render = render;
  M.showToast = showToast;
  M.go = go;
  M.saveNow = saveNow;

  boot().catch((err) => {
    if (typeof err.localOriginal === 'string') {
      app.innerHTML = `<div class="boot-screen"><div class="boot-mark">M<span>·</span></div><p>本机存档需要检查</p>
        <em role="alert">${M.escapeHTML(err.message)}</em>
        <p>保留副本后可重新登录。旧文件可在本机模式的设置里再次下载。</p>
        <button class="btn primary" data-original>下载原始存档</button>
        <button class="btn ghost" data-preserve>保留副本后重新打开</button>
        <a class="text-btn" href="?demo=1#/today">先查看示例</a></div>`;
      $('[data-original]').onclick = () => downloadText(`morrow-original-${M.todayISO()}.json`, err.localOriginal);
      $('[data-preserve]').onclick = () => {
        try {
          const name = 'morrow.damaged.v1.' + Date.now();
          if (localStorage.getItem(name) !== null) throw new Error();
          localStorage.setItem(name, err.localOriginal);
          if (localStorage.getItem(name) !== err.localOriginal) throw new Error();
          if (localStorage.getItem('morrow.data.v1') === err.localOriginal) localStorage.removeItem('morrow.data.v1');
          location.reload();
        } catch { $('[role="alert"]').textContent = '副本未能确认，原存档仍保留。请先下载原始存档。'; }
      };
      return;
    }
    console.error(err);
    app.innerHTML = `<div class="boot-screen"><div class="boot-mark">M<span>·</span></div><p>MORROW · 明日</p><em>打开时出了点问题：${M.escapeHTML(err.message)}</em><button class="btn ghost" onclick="location.reload()">重试</button></div>`;
  });
})();
