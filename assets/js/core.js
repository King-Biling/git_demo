(function () {
  'use strict';

  const M = (window.M = window.M || {});
  const VERSION = 1;

  const DOMAINS = [
    {
      id: 'research',
      name: '研究生课题',
      short: '研究',
      color: '#6d5aa8',
      night: '#b0a0f0',
      aliases: ['研究', '科研', '课题', '组会']
    },
    {
      id: 'piano',
      name: '钢琴',
      short: '钢琴',
      color: '#b5743c',
      night: '#e2a86e',
      aliases: ['钢琴', '琴', '练琴']
    },
    {
      id: 'tennis',
      name: '网球',
      short: '网球',
      color: '#4e7a57',
      night: '#8fc39a',
      aliases: ['网球', '球']
    },
    {
      id: 'french',
      name: '法语',
      short: '法语',
      color: '#4a6f9b',
      night: '#8fb6df',
      aliases: ['法语', '法']
    },
    {
      id: 'life',
      name: '课余',
      short: '课余',
      color: '#a55e6e',
      night: '#e0a0ac',
      aliases: ['课余', '生活', '社团']
    },
    {
      id: 'study',
      name: '其他学习',
      short: '学习',
      color: '#77715f',
      night: '#bdb49b',
      aliases: ['学习', '读书', '课程', '其他']
    }
  ];

  const DOMAIN_MAP = Object.fromEntries(DOMAINS.map((d) => [d.id, d]));
  const DEFAULT_DOMAINS = DOMAINS.map((d) => ({ ...d, aliases: [...d.aliases] }));
  const WEEKDAYS_CN = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
  const WEEKDAYS_EN = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
  const WEEKDAYS_FULL = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];
  const MONTHS_EN = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];
  const MONTHS_SHORT = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

  const pad = (n) => String(n).padStart(2, '0');

  function uid(prefix = 't') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function parseISO(iso) {
    const [y, m, d] = String(iso).split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
  }

  function isoLocal(date = new Date()) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  function todayISO() {
    return isoLocal(new Date());
  }

  function addDays(iso, n) {
    const d = parseISO(iso);
    d.setDate(d.getDate() + n);
    return isoLocal(d);
  }

  function diffDays(fromISO, toISO) {
    const a = parseISO(fromISO);
    const b = parseISO(toISO);
    return Math.round((b - a) / 86400000);
  }

  function weekdayIndex(iso) {
    return (parseISO(iso).getDay() + 6) % 7;
  }

  function weekStartISO(iso) {
    return addDays(iso, -weekdayIndex(iso));
  }

  function weekDates(iso) {
    const start = weekStartISO(iso);
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }

  function formatMonthDay(iso) {
    const d = parseISO(iso);
    return `${d.getMonth() + 1}月${d.getDate()}日`;
  }

  function formatDateCN(iso) {
    return `${formatMonthDay(iso)} ${WEEKDAYS_CN[weekdayIndex(iso)]}`;
  }

  function formatDateFull(iso) {
    const d = parseISO(iso);
    return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 · ${WEEKDAYS_CN[weekdayIndex(iso)]}`;
  }

  function formatWeekRange(iso) {
    const days = weekDates(iso);
    const a = parseISO(days[0]);
    const b = parseISO(days[6]);
    return `${a.getMonth() + 1}.${a.getDate()} — ${b.getMonth() + 1}.${b.getDate()}`;
  }

  function relativeDayLabel(iso) {
    const diff = diffDays(todayISO(), iso);
    if (diff === 0) return '今天';
    if (diff === 1) return '明天';
    if (diff === -1) return '昨天';
    if (diff > 1 && diff < 7) return WEEKDAYS_CN[weekdayIndex(iso)];
    if (diff < -1 && diff > -7) return `上周${WEEKDAYS_CN[weekdayIndex(iso)]}`;
    return formatMonthDay(iso);
  }

  function escapeHTML(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function escapeAttr(value) {
    return escapeHTML(value).replace(/\n/g, ' ');
  }

  // The review partner answers in Markdown. Escaping happens first, so the only
  // tags that can appear in the result are the ones built here.
  function markdownInline(escaped) {
    return escaped
      .replace(/`([^`\n]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
      .replace(/__([^_\n]+)__/g, '<strong>$1</strong>')
      // Emphasis keeps the Markdown rule that the markers must touch the text,
      // so "2 * 3 * 4" stays arithmetic instead of turning into italics.
      .replace(/(^|[^*])\*([^\s*](?:[^*\n]*[^\s*])?)\*/g, '$1<em>$2</em>')
      // A URL that swallowed an escaped quote could try to add an attribute, so
      // those links stay as plain text instead of becoming anchors.
      .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, (match, label, url) =>
        /&(quot|lt|gt|#39);/.test(url) ? match : `<a href="${url}" target="_blank" rel="noreferrer noopener">${label}</a>`);
  }

  function renderMarkdown(value) {
    const source = String(value == null ? '' : value).replace(/\r\n?/g, '\n');
    if (!source.trim()) return '';
    const out = [];
    let list = null;
    let paragraph = [];
    let fence = false;
    const code = [];
    const flushParagraph = () => {
      if (!paragraph.length) return;
      out.push('<p>' + markdownInline(escapeHTML(paragraph.join(' '))) + '</p>');
      paragraph = [];
    };
    const flushList = () => {
      if (!list) return;
      out.push('<' + list.tag + '>' + list.items.map((item) => '<li>' + markdownInline(escapeHTML(item)) + '</li>').join('') + '</' + list.tag + '>');
      list = null;
    };
    for (const raw of source.split('\n')) {
      const line = raw.replace(/\s+$/, '');
      if (/^```/.test(line)) {
        if (fence) { out.push('<pre><code>' + escapeHTML(code.join('\n')) + '</code></pre>'); code.length = 0; fence = false; }
        else { flushParagraph(); flushList(); fence = true; }
        continue;
      }
      if (fence) { code.push(raw); continue; }
      if (!line.trim()) { flushParagraph(); flushList(); continue; }
      const heading = /^(#{1,6})\s+(.+)$/.exec(line);
      if (heading) {
        flushParagraph(); flushList();
        const level = heading[1].length <= 2 ? 4 : 5;
        out.push('<h' + level + '>' + markdownInline(escapeHTML(heading[2])) + '</h' + level + '>');
        continue;
      }
      if (/^\s*([-*_])\1{2,}\s*$/.test(line)) { flushParagraph(); flushList(); out.push('<hr>'); continue; }
      const quoted = /^\s*>\s?(.*)$/.exec(line);
      if (quoted) { flushParagraph(); flushList(); out.push('<blockquote>' + markdownInline(escapeHTML(quoted[1])) + '</blockquote>'); continue; }
      const bullet = /^\s*[-*+]\s+(.+)$/.exec(line);
      if (bullet) {
        flushParagraph();
        if (!list || list.tag !== 'ul') { flushList(); list = { tag: 'ul', items: [] }; }
        list.items.push(bullet[1]);
        continue;
      }
      const numbered = /^\s*(\d{1,3})[.)]\s+(.+)$/.exec(line);
      if (numbered) {
        flushParagraph();
        if (!list || list.tag !== 'ol') { flushList(); list = { tag: 'ol', items: [] }; }
        list.items.push(numbered[2]);
        continue;
      }
      paragraph.push(line.trim());
    }
    if (fence && code.length) out.push('<pre><code>' + escapeHTML(code.join('\n')) + '</code></pre>');
    flushParagraph(); flushList();
    return out.join('');
  }

  function clamp(n, min, max) {
    return Math.min(max, Math.max(min, n));
  }

  function minutesLabel(minutes) {
    const m = Math.max(0, Math.round(Number(minutes) || 0));
    if (!m) return '0m';
    const h = Math.floor(m / 60);
    const rest = m % 60;
    if (!h) return `${rest}m`;
    if (!rest) return `${h}h`;
    return `${h}h ${rest}m`;
  }

  function hoursValue(minutes) {
    const n = Math.round(((Number(minutes) || 0) / 60) * 10) / 10;
    return Number.isInteger(n) ? String(n) : n.toFixed(1);
  }

  function toMinutes(time) {
    if (!time || !/^\d{1,2}:\d{2}$/.test(time)) return null;
    const [h, m] = time.split(':').map(Number);
    return h * 60 + m;
  }

  function fromMinutes(total) {
    const m = ((Math.round(total) % 1440) + 1440) % 1440;
    return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
  }

  function domain(id) {
    return DOMAIN_MAP[id] || DOMAIN_MAP.study;
  }

  function normalizeDomain(id) {
    return DOMAIN_MAP[id] ? id : (DOMAIN_MAP.study && !DOMAIN_MAP.study.archived ? 'study' : (DOMAINS[0]?.id || 'study'));
  }

  const aliasMap = new Map();

  function configureDomains(data) {
    const saved = Array.isArray(data && data.domains) ? data.domains : [];
    const overrides = new Map(saved.filter((d) => d && typeof d.id === 'string').map((d) => [d.id, d]));
    const defaults = DEFAULT_DOMAINS.map((item) => {
      const name = String(overrides.get(item.id)?.name || item.name).trim().slice(0, 24) || item.name;
      return { ...item, name, short: name, archived: Boolean(overrides.get(item.id)?.archived), aliases: name === item.name ? item.aliases : [name] };
    });
    const custom = saved.filter((d) => d && /^custom_[a-z0-9_]+$/.test(d.id) && typeof d.name === 'string' && d.name.trim())
      .filter((d, index, list) => list.findIndex((item) => item.id === d.id) === index)
      .map((d) => ({ id: d.id, name: d.name.trim().slice(0, 24), short: d.name.trim().slice(0, 24), archived: Boolean(d.archived), color: '#56776b', night: '#9dc2b3', aliases: [] }));
    const all = [...defaults, ...custom];
    if (all.every((d) => d.archived)) all.find((d) => d.id === 'study').archived = false;
    DOMAINS.splice(0, DOMAINS.length, ...all.filter((d) => !d.archived));
    Object.keys(DOMAIN_MAP).forEach((id) => delete DOMAIN_MAP[id]);
    aliasMap.clear();
    all.forEach((d) => {
      DOMAIN_MAP[d.id] = d;
      if (!d.archived) [d.name, ...d.aliases].forEach((alias) => aliasMap.set(alias, d.id));
    });
  }

  const keywordDomain = [
    [/论文|实验|文献|导师|组会|投稿|数据|模型|科研/, 'research'],
    [/钢琴|练琴|哈农|音阶|琶音|肖邦|巴赫|莫扎特|贝多芬|曲子|节拍器/, 'piano'],
    [/网球|发球|正手|反手|底线|球拍|约球/, 'tennis'],
    [/法语|动词变位|听力|口语|delf|tcf|法语单词/i, 'french'],
    [/社团|朋友|电影|电话|房间|做饭|散步|家里/, 'life'],
    [/读书|课程|网课|作业|复习|考试|单词|阅读/, 'study']
  ];

  function parseQuickAdd(input) {
    let text = String(input || '').trim();
    let domainId = null;
    let duration = null;
    let start = null;

    // 时长：45m / 1.5h / 45分钟 / 1小时
    const hourMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|小时|时)(?=\s|$|[，,。;；])/i);
    const minMatch = text.match(/(\d+)\s*(?:min|mins|m|分钟|分)(?=\s|$|[，,。;；])/i);
    if (hourMatch) {
      duration = Math.round(parseFloat(hourMatch[1]) * 60);
      text = text.replace(hourMatch[0], ' ');
    } else if (minMatch) {
      duration = parseInt(minMatch[1], 10);
      text = text.replace(minMatch[0], ' ');
    }

    // 时间：20:30 / 8点 / 8点半 / 晚上8点
    const colonTime = text.match(/(?:^|\s)([01]?\d|2[0-3])[:：]([0-5]\d)(?=\s|$|[，,。;；])/);
    const cnTime = text.match(/(?:^|\s)(上午|早上|中午|下午|晚上|傍晚)?\s*([0-2]?\d)\s*点\s*(半|[0-5]?\d\s*分?)?/);
    if (colonTime) {
      start = `${pad(parseInt(colonTime[1], 10))}:${colonTime[2]}`;
      text = text.replace(colonTime[0], ' ');
    } else if (cnTime && Number(cnTime[2]) <= 24) {
      let hour = parseInt(cnTime[2], 10);
      let minute = 0;
      if (cnTime[3]) minute = cnTime[3].includes('半') ? 30 : parseInt(cnTime[3], 10) || 0;
      if (cnTime[1] && /下午|晚上|傍晚/.test(cnTime[1]) && hour < 12) hour += 12;
      if (cnTime[1] && cnTime[1] === '中午' && hour < 11) hour += 12;
      if (hour >= 24) hour = 23;
      start = `${pad(hour)}:${pad(minute)}`;
      text = text.replace(cnTime[0], ' ');
    }

    // 显式领域：#研究 / @钢琴
    const explicit = text.match(/(?:^|\s)[#@]([^\s，,。;；]+)/);
    if (explicit && aliasMap.has(explicit[1])) {
      domainId = aliasMap.get(explicit[1]);
      text = text.replace(explicit[0], ' ');
    }

    // 开头领域词：钢琴 45m 哈农
    if (!domainId) {
      const lead = text.match(/^([^\s，,。;；]+)\s+/);
      if (lead && aliasMap.has(lead[1])) {
        domainId = aliasMap.get(lead[1]);
        text = text.slice(lead[0].length);
      }
    }

    // 关键词推断（不删词）
    if (!domainId) {
      for (const [re, id] of keywordDomain) {
        if (DOMAIN_MAP[id] && !DOMAIN_MAP[id].archived && re.test(text)) {
          domainId = id;
          break;
        }
      }
    }

    text = text
      .replace(/^[\s,，。.;；:：\-—]+|[\s,，。.;；:：\-—]+$/g, '')
      .replace(/\s{2,}/g, ' ')
      .trim();

    return {
      title: text,
      domain: domainId || (DOMAIN_MAP.study && !DOMAIN_MAP.study.archived ? 'study' : (DOMAINS[0]?.id || 'study')),
      duration: duration || null,
      start
    };
  }

  function newTask(partial = {}) {
    return {
      id: partial.id || uid('t'),
      title: String(partial.title || '').trim(),
      domain: normalizeDomain(partial.domain),
      duration: Math.max(0, Math.round(Number(partial.duration) || 0)),
      start: partial.start || null,
      done: Boolean(partial.done),
      doneAt: partial.doneAt || null,
      notes: partial.notes || '',
      main: partial.main === 0 || partial.main ? partial.main : null,
      fixedId: partial.fixedId || null,
      carriedFrom: partial.carriedFrom && typeof partial.carriedFrom.date === 'string' && typeof partial.carriedFrom.id === 'string'
        ? { date: partial.carriedFrom.date, id: partial.carriedFrom.id } : null,
      order: Number.isFinite(partial.order) ? partial.order : 0,
      createdAt: partial.createdAt || new Date().toISOString()
    };
  }

  function newData() {
    const now = new Date().toISOString();
    return {
      version: VERSION,
      createdAt: now,
      updatedAt: now,
      me: { name: '' },
      settings: {
        theme: 'paper',
        goals: {
          research: 600,
          piano: 240,
          tennis: 120,
          french: 210,
          life: 180,
          study: 240
        },
        fixed: [],
        defaultDuration: 45,
        dailyCapacity: 480,
        startPage: 'auto'
      },
      days: {},
      weeks: {},
      reviews: {},
      meta: {}
    };
  }

  function normalize(data) {
    const base = newData();
    configureDomains(data);
    if (!data || typeof data !== 'object') return base;
    const out = { ...base, ...data };
    out.version = VERSION;
    out.domains = Array.isArray(data.domains) ? data.domains.filter((d) => d && typeof d.id === 'string' && typeof d.name === 'string') : [];
    out.me = { ...base.me, ...(data.me || {}) };
    out.settings = { ...base.settings, ...(data.settings || {}) };
    out.settings.goals = { ...base.settings.goals, ...((data.settings && data.settings.goals) || {}) };
    if (!['paper', 'night', 'auto'].includes(out.settings.theme)) out.settings.theme = 'paper';
    if (!['auto', 'today', 'plan'].includes(out.settings.startPage)) out.settings.startPage = 'auto';
    out.settings.fixed = Array.isArray(out.settings.fixed) ? out.settings.fixed.filter((f) => f && typeof f === 'object') : [];
    out.settings.defaultDuration = clamp(Number(out.settings.defaultDuration) || 45, 5, 600);
    out.settings.dailyCapacity = clamp(Number(out.settings.dailyCapacity) || 480, 30, 1440);
    out.days = data.days && typeof data.days === 'object' && !Array.isArray(data.days) ? { ...data.days } : {};
    out.weeks = data.weeks && typeof data.weeks === 'object' && !Array.isArray(data.weeks) ? { ...data.weeks } : {};
    out.reviews = data.reviews && typeof data.reviews === 'object' && !Array.isArray(data.reviews) ? { ...data.reviews } : {};
    for (const type of ['day', 'week', 'month', 'year']) {
      const entries = out.reviews[type];
      out.reviews[type] = entries && typeof entries === 'object' && !Array.isArray(entries) ? entries : {};
    }
    out.meta = data.meta && typeof data.meta === 'object' ? data.meta : {};

    for (const [key, value] of Object.entries(out.weeks)) {
      if (!value || typeof value !== 'object') out.weeks[key] = { note: String(value || '') };
    }

    for (const [date, value] of Object.entries(out.days)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !value || typeof value !== 'object') {
        delete out.days[date];
        continue;
      }
      const day = { ...value };
      out.days[date] = day;
      day.date = date;
      day.tasks = Array.isArray(day.tasks)
        ? day.tasks.filter((t) => t && typeof t === 'object').map((t, i) => {
          const normalized = newTask({ ...t, order: Number.isFinite(t.order) ? t.order : i });
          if (normalized.carriedFrom) normalized.carriedFrom = { ...t.carriedFrom, ...normalized.carriedFrom };
          return { ...t, ...normalized };
        })
        : [];
      day.intention = typeof day.intention === 'string' ? day.intention : '';
      day.note = typeof day.note === 'string' ? day.note : '';
      day.sealed = Boolean(day.sealed);
      day.sealedAt = day.sealedAt || null;
      day.plannedAt = day.plannedAt || null;
      day.createdAt = day.createdAt || new Date().toISOString();
      day.updatedAt = day.updatedAt || day.createdAt;
      day.tasks.forEach((t, i) => {
        t.order = i;
        if (t.main !== null && t.main !== undefined) t.main = clamp(Number(t.main), 0, 2);
      });
    }
    return out;
  }

  function ensureDay(data, date, options = {}) {
    if (!data.days[date]) {
      const now = new Date().toISOString();
      data.days[date] = {
        date,
        tasks: [],
        intention: '',
        note: '',
        sealed: false,
        sealedAt: null,
        plannedAt: null,
        createdAt: now,
        updatedAt: now
      };
      const shouldSeed = options.seed !== false && date >= todayISO();
      if (shouldSeed && data.settings.fixed.length) {
        data.settings.fixed.forEach((f, i) => {
          if (!f || !String(f.title || '').trim()) return;
          data.days[date].tasks.push(
            newTask({
              title: f.title,
              domain: f.domain,
              duration: f.duration || data.settings.defaultDuration,
              start: f.time || null,
              fixedId: f.id,
              order: i
            })
          );
        });
      }
    }
    return data.days[date];
  }

  function touchDay(day) {
    day.updatedAt = new Date().toISOString();
  }

  // Copy only unfinished, non-recurring entries that have not already been carried.
  function carryoverCandidates(source, target) {
    if (!source || !source.date) return [];
    const copied = new Set(((target && target.tasks) || [])
      .filter((t) => t.carriedFrom && t.carriedFrom.date === source.date)
      .map((t) => t.carriedFrom.id));
    return (source.tasks || []).filter((t) => !t.done && !t.fixedId && !copied.has(t.id));
  }

  function carryoverTasks(source, target) {
    const candidates = carryoverCandidates(source, target);
    const used = new Set((target.tasks || []).filter((t) => t.main != null).map((t) => t.main));
    return candidates.map((task, i) => {
      const main = task.main != null && !used.has(task.main) ? task.main : null;
      if (main != null) used.add(main);
      return newTask({ title: task.title, domain: task.domain, duration: task.duration, notes: task.notes,
        main, order: target.tasks.length + i, carriedFrom: { date: source.date, id: task.id } });
    });
  }

  function pickNextTask(day, selectedId) {
    const tasks = ((day && day.tasks) || []).filter((task) => !task.done);
    const selected = tasks.find((task) => task.id === selectedId);
    if (selected) return selected;
    const main = tasks.filter((task) => task.main != null).sort((a, b) => a.main - b.main);
    if (main.length) return main[0];
    const timed = tasks.filter((task) => task.start).sort((a, b) => (toMinutes(a.start) || 0) - (toMinutes(b.start) || 0));
    return timed[0] || tasks[0] || null;
  }

  function dayStats(day) {
    const tasks = (day && day.tasks) || [];
    const byDomain = {};
    DOMAINS.forEach((d) => {
      byDomain[d.id] = { planned: 0, done: 0, count: 0, doneCount: 0 };
    });
    let planned = 0;
    let doneMinutes = 0;
    let done = 0;
    for (const t of tasks) {
      const mins = Number(t.duration) || 0;
      planned += mins;
      byDomain[t.domain] = byDomain[t.domain] || { planned: 0, done: 0, count: 0, doneCount: 0 };
      byDomain[t.domain].planned += mins;
      byDomain[t.domain].count += 1;
      if (t.done) {
        done += 1;
        doneMinutes += mins;
        byDomain[t.domain].done += mins;
        byDomain[t.domain].doneCount += 1;
      }
    }
    return {
      total: tasks.length,
      done,
      open: tasks.length - done,
      planned,
      doneMinutes,
      rate: tasks.length ? Math.round((done / tasks.length) * 100) : 0,
      byDomain
    };
  }

  function reviewPeriod(type, iso) {
    const date = parseISO(iso);
    let start;
    let next;
    if (type === 'day') {
      start = iso;
      next = addDays(start, 1);
    } else if (type === 'week') {
      start = weekStartISO(iso);
      next = addDays(start, 7);
    } else if (type === 'month') {
      start = isoLocal(new Date(date.getFullYear(), date.getMonth(), 1, 12));
      next = isoLocal(new Date(date.getFullYear(), date.getMonth() + 1, 1, 12));
    } else {
      start = isoLocal(new Date(date.getFullYear(), 0, 1, 12));
      next = isoLocal(new Date(date.getFullYear() + 1, 0, 1, 12));
    }
    return { start, end: addDays(next, -1), next, previous: reviewPrevious(type, start) };
  }

  function customPeriod(start, end) {
    const valid = (date) => /^\d{4}-\d{2}-\d{2}$/.test(date || '') && isoLocal(parseISO(date)) === date;
    if (!valid(start) || !valid(end) || start > end) return null;
    const days = diffDays(start, end) + 1;
    return { start, end, days, previous: addDays(start, -days), previousEnd: addDays(start, -1), next: addDays(end, 1) };
  }

  function reviewPrevious(type, start) {
    if (type === 'day') return addDays(start, -1);
    if (type === 'week') return addDays(start, -7);
    const date = parseISO(start);
    if (type === 'month') return isoLocal(new Date(date.getFullYear(), date.getMonth() - 1, 1, 12));
    return isoLocal(new Date(date.getFullYear() - 1, 0, 1, 12));
  }

  function reviewStats(data, start, end, today = todayISO()) {
    const totals = { total: 0, done: 0, open: 0, planned: 0, doneMinutes: 0, daysRecorded: 0, byDomain: {}, days: [] };
    const recordedDays = new Set();
    DOMAINS.forEach((d) => { totals.byDomain[d.id] = { count: 0, done: 0, planned: 0 }; });
    Object.keys(data.days || {}).sort().forEach((date) => {
      if (date < start || date > end || date > today) return;
      const day = data.days[date];
      const stats = dayStats(day);
      if (hasContent(day)) recordedDays.add(date);
      totals.total += stats.total;
      totals.done += stats.done;
      totals.open += stats.open;
      totals.planned += stats.planned;
      totals.doneMinutes += stats.doneMinutes;
      for (const [id, values] of Object.entries(stats.byDomain)) {
        if (!totals.byDomain[id]) totals.byDomain[id] = { count: 0, done: 0, planned: 0 };
        totals.byDomain[id].count += values.count;
        totals.byDomain[id].done += values.done;
        totals.byDomain[id].planned += values.planned;
      }
      if (hasContent(day) || stats.total) totals.days.push({ date, day, stats });
    });
    const dailyReviews = (data.reviews && data.reviews.day) || {};
    Object.entries(dailyReviews).forEach(([date, review]) => {
      if (date < start || date > end || date > today || !review || typeof review !== 'object') return;
      if (['events', 'bright', 'learn', 'next'].some((field) => typeof review[field] === 'string' && review[field].trim())) recordedDays.add(date);
    });
    totals.daysRecorded = recordedDays.size;
    totals.rate = totals.total ? Math.round(totals.done * 100 / totals.total) : null;
    return totals;
  }

  function reviewAnalysis(stats, previous, today = todayISO()) {
    const rows = stats.days.flatMap(({ date, day }) => (day.tasks || []).map((task) => ({ date, task })));
    const pastOpen = rows.filter(({ date, task }) => date < today && !task.done);
    const todayOpen = rows.filter(({ date, task }) => date === today && !task.done);
    const pastOpenMinutes = pastOpen.reduce((sum, { task }) => sum + Math.max(0, Number(task.duration) || 0), 0);
    const pendingDomains = {};
    const domainCounts = {};
    for (const { task } of rows) {
      const id = task.domain || 'study';
      if (!domainCounts[id]) domainCounts[id] = { total: 0, done: 0 };
      domainCounts[id].total += 1;
      if (task.done) domainCounts[id].done += 1;
    }
    for (const { task } of pastOpen) {
      const id = task.domain || 'study';
      pendingDomains[id] = (pendingDomains[id] || 0) + 1;
    }
    const pendingMax = Math.max(0, ...Object.values(pendingDomains));
    const topPending = Object.keys(pendingDomains).filter((id) => pendingDomains[id] === pendingMax);
    const domainMinutes = Object.entries(stats.byDomain).filter(([, values]) => values.done > 0);
    const maxMinutes = Math.max(0, ...domainMinutes.map(([, values]) => values.done));
    const topDomains = domainMinutes.filter(([, values]) => values.done === maxMinutes).map(([id]) => id);
    const completedDurations = rows.filter(({ task }) => task.done && Number(task.duration) > 0).map(({ task }) => Number(task.duration));
    const openDurations = pastOpen.filter(({ task }) => Number(task.duration) > 0).map(({ task }) => Number(task.duration));
    const median = (values) => {
      if (!values.length) return null;
      const sorted = [...values].sort((a, b) => a - b);
      const middle = Math.floor(sorted.length / 2);
      return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
    };
    const dailyMinutes = stats.days.filter(({ stats: dayStats }) => dayStats.doneMinutes > 0)
      .map(({ date, stats: dayStats }) => ({ date, minutes: dayStats.doneMinutes }));
    const comparable = stats.total > 0 && previous.total > 0;
    return {
      pastOpen, todayOpen, pastOpenMinutes, pendingMax, topPending, domainCounts,
      maxMinutes, topDomains,
      completionDifference: comparable ? Math.round((stats.done / stats.total - previous.done / previous.total) * 1000) / 10 : null,
      completedDurationCount: completedDurations.length,
      openDurationCount: openDurations.length,
      completedDurationMedian: median(completedDurations),
      openDurationMedian: median(openDurations),
      dailyMinutes,
      dailyMedian: median(dailyMinutes.map((day) => day.minutes))
    };
  }

  // Period-specific descriptive statistics; missing records never become zero days.
  function reviewPeriodEvidence(data, type, start, end, today = todayISO()) {
    const median = (values) => {
      if (!values.length) return null;
      const sorted = [...values].sort((a, b) => a - b);
      const middle = Math.floor(sorted.length / 2);
      return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
    };
    const descriptions = {
      day: '关注当日主线、预计工作量与下一步；当天仍在进行时，不把未完成当作失败。',
      week: '按日期观察已记录的完成情况和预计时长；一周不能证明星期规律。',
      month: '按自然周观察有时长记录的完成日中位数；周长和记录天数可能不同。',
      year: '按月观察有时长记录的完成日中位数；记录不足时不推断长期趋势或季节性。'
    };
    const currentEnd = end < today ? end : today;
    const elapsedDays = start > today ? 0 : diffDays(start, currentEnd) + 1;
    const buckets = [];
    if (type !== 'day') {
      let cursor = start;
      while (cursor <= end) {
        const bucket = type === 'week' ? reviewPeriod('day', cursor) : type === 'month' ? reviewPeriod('week', cursor) : reviewPeriod('month', cursor);
        const bucketEnd = bucket.end < end ? bucket.end : end;
        const rows = reviewStats(data, cursor, bucketEnd, today).days.filter((entry) => entry.stats.total > 0);
        const timed = rows.filter(({ day }) => (day.tasks || []).some((task) => task.done && Number(task.duration) > 0));
        const daily = timed.map(({ stats }) => stats.doneMinutes);
        const total = rows.reduce((sum, row) => sum + row.stats.total, 0);
        const done = rows.reduce((sum, row) => sum + row.stats.done, 0);
        const missingDurations = rows.reduce((sum, { day }) => sum + (day.tasks || []).filter((task) => task.done && !(Number(task.duration) > 0)).length, 0);
        const value = type === 'week' ? (total && (!done || daily.length) ? (daily[0] || 0) : null) : median(daily);
        buckets.push({ start: cursor, end: bucketEnd, future: cursor > today, recordedDays: rows.length, timedDays: timed.length, total, done, missingDurations, value });
        cursor = addDays(bucketEnd, 1);
      }
    }
    const stats = reviewStats(data, start, end, today);
    const tasks = stats.days.flatMap(({ day }) => day.tasks || []);
    const main = tasks.filter((task) => task.main !== null && task.main !== undefined);
    const preceding = [];
    let baselineMissingDurations = 0;
    if (type === 'day') {
      for (let index = 7; index >= 1; index -= 1) {
        const date = addDays(start, -index);
        const day = (data.days || {})[date];
        if (date <= today && day && (day.tasks || []).some((task) => task.done && Number(task.duration) > 0)) {
          preceding.push(dayStats(day).doneMinutes);
          baselineMissingDurations += (day.tasks || []).filter((task) => task.done && !(Number(task.duration) > 0)).length;
        }
      }
    }
    return {
      type, start, end, currentEnd, elapsedDays, description: descriptions[type], buckets,
      taskDays: stats.days.filter(({ stats: item }) => item.total > 0).length,
      mainTotal: main.length, mainDone: main.filter((task) => task.done).length,
      plannedMinutes: stats.planned,
      capacity: Number(data.settings && data.settings.dailyCapacity) || 0,
      missingDoneDurations: tasks.filter((task) => task.done && !(Number(task.duration) > 0)).length,
      baselineDays: preceding.length, baselineMissingDurations, baselineMedian: preceding.length >= 3 ? median(preceding) : null,
      baselineStart: addDays(start, -7), baselineEnd: addDays(start, -1)
    };
  }

  function weekStats(data, iso) {
    const dates = weekDates(iso);
    const byDomain = {};
    DOMAINS.forEach((d) => {
      byDomain[d.id] = { planned: 0, done: 0, count: 0, doneCount: 0 };
    });
    let total = 0;
    let done = 0;
    let planned = 0;
    let doneMinutes = 0;
    let daysPlanned = 0;
    let daysSealed = 0;
    const today = todayISO();
    const perDay = dates.map((date) => {
      const day = data.days[date];
      if (!day) {
        return { date, stats: dayStats(null), tasks: 0, future: date > today };
      }
      const stats = dayStats(day);
      // 本周回顾只统计已经发生的日子，明天及以后只出现在日签里。
      if (date <= today) {
        total += stats.total;
        done += stats.done;
        planned += stats.planned;
        doneMinutes += stats.doneMinutes;
        for (const d of DOMAINS) {
          byDomain[d.id].planned += stats.byDomain[d.id].planned;
          byDomain[d.id].done += stats.byDomain[d.id].done;
          byDomain[d.id].count += stats.byDomain[d.id].count;
          byDomain[d.id].doneCount += stats.byDomain[d.id].doneCount;
        }
      }
      if (stats.total) daysPlanned += 1;
      if (day.sealed) daysSealed += 1;
      return { date, stats, tasks: stats.total, future: date > today };
    });
    return {
      dates,
      perDay,
      total,
      done,
      planned,
      doneMinutes,
      rate: total ? Math.round((done / total) * 100) : 0,
      daysPlanned,
      daysSealed,
      byDomain
    };
  }

  function qualifiesForStreak(data, date) {
    const day = data.days[date];
    if (!day) return false;
    if (day.sealed) return true;
    if (day.plannedAt) return true;
    if ((day.tasks || []).some((t) => String(t.title || '').trim() && !t.fixedId)) return true;
    return (day.tasks || []).some((t) => t.done);
  }

  function streak(data) {
    let cursor = todayISO();
    if (!qualifiesForStreak(data, cursor)) cursor = addDays(cursor, -1);
    let count = 0;
    while (qualifiesForStreak(data, cursor) && count < 3650) {
      count += 1;
      cursor = addDays(cursor, -1);
    }
    return count;
  }

  function sealedCount(data) {
    return Object.values(data.days).filter((d) => d.sealed).length;
  }

  function hasContent(day) {
    if (!day) return false;
    if (day.sealed || String(day.intention || '').trim() || String(day.note || '').trim()) return true;
    return (day.tasks || []).some((t) => t.done || (!t.fixedId && String(t.title || '').trim()));
  }

  function archiveDays(data, options = {}) {
    const search = String(options.search || '').trim().toLowerCase();
    const filter = options.filter || 'all';
    const list = Object.values(data.days)
      .filter(hasContent)
      .filter((day) => {
        if (filter === 'all') return true;
        return (day.tasks || []).some((t) => t.domain === filter);
      })
      .filter((day) => {
        if (!search) return true;
        const haystack = [
          day.date,
          formatDateCN(day.date),
          day.intention,
          day.note,
          ...(day.tasks || []).map((t) => `${t.title} ${t.notes || ''} ${domain(t.domain).name}`)
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(search);
      })
      .sort((a, b) => (a.date < b.date ? 1 : -1));
    return list;
  }

  function saveLocal(data) {
    try {
      localStorage.setItem('morrow.data.v1', JSON.stringify(data));
      localStorage.setItem('morrow.savedAt', new Date().toISOString());
      return true;
    } catch {
      return false;
    }
  }

  function readLocal() {
    try {
      const raw = localStorage.getItem('morrow.data.v1');
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && parsed.days ? parsed : null;
    } catch {
      return null;
    }
  }

  const storage = {
    mode: 'local',
    lastSaved: null,
    async load() {
      let serverData = null;
      let serverUp = false;
      if (location.protocol === 'file:') {
        this.mode = 'local';
        return { serverUp: false, serverData: null, localData: readLocal() };
      }
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 1600);
        const res = await fetch('/api/data', { cache: 'no-store', signal: controller.signal });
        clearTimeout(timer);
        if (res.ok) {
          const payload = await res.json();
          serverUp = true;
          serverData = payload.data || null;
          this.lastSaved = payload.savedAt || null;
        }
      } catch {
        serverUp = false;
      }
      this.mode = serverUp ? 'server' : 'local';
      return { serverUp, serverData, localData: readLocal() };
    },
    async save(data, dates) {
      if (this.mode === 'cloud') {
        if (!M.cloud) throw new Error('云端同步不可用，请导出当前记录。');
        const result = await M.cloud.save(data);
        this.lastSaved = result.savedAt || new Date().toISOString();
        return result;
      }
      const stored = saveLocal(data);
      if (this.mode === 'local') {
        if (!stored) throw new Error('浏览器存储空间不足，请先导出 JSON 备份。');
        this.lastSaved = new Date().toISOString();
        return { ok: true, local: true };
      }
      const changedDates = Array.from(dates || []);
      // Older running servers treat an empty list as a request to rewrite every day.
      // Their date filter ignores this marker, so settings-only saves leave daily files alone.
      if (!changedDates.length) changedDates.push('__settings__');
      const res = await fetch('/api/data', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data, dates: changedDates })
      });
      if (!res.ok) {
        const payload = await res.json().catch(() => ({}));
        throw new Error(payload.error || `保存失败（${res.status}）`);
      }
      const payload = await res.json();
      this.lastSaved = payload.savedAt || new Date().toISOString();
      return { ok: true, local: false, ...payload };
    },
    async backup() {
      if (this.mode !== 'server') return { ok: false, local: true };
      const res = await fetch('/api/backup', { method: 'POST' });
      if (!res.ok) throw new Error('备份失败');
      return res.json();
    }
  };

  function demoData() {
    const data = newData();
    data.me.name = '';
    data.createdAt = new Date(Date.now() - 13 * 86400000).toISOString();
    const t = todayISO();

    const pools = {
      research: [
        ['精读 Transformer 综述第三节', 60],
        ['跑通 baseline 实验', 90],
        ['整理组会 slides', 45],
        ['写方法部分 800 字', 60],
        ['清理实验数据与图表', 45]
      ],
      piano: [
        ['哈农 No.12 + 音阶', 30],
        ['肖邦夜曲 Op.9 No.2 右手', 45],
        ['巴赫二部创意曲 No.1', 40],
        ['慢练难点第 17–24 小节', 30]
      ],
      tennis: [
        ['底线正手 200 球', 60],
        ['发球练习 30 分钟', 45],
        ['约球 18:00', 90],
        ['步伐与反应训练', 40]
      ],
      french: [
        ['法语听力 15 分钟', 20],
        ['DELF 阅读一篇', 35],
        ['背 30 个动词变位', 25],
        ['跟读 TV5 新闻 10 分钟', 20]
      ],
      life: [
        ['给家里打电话', 20],
        ['看一部电影', 90],
        ['整理房间', 30],
        ['和朋友吃饭', 60]
      ],
      study: [
        ['读《深度工作》一章', 40],
        ['统计课作业', 50],
        ['整理文献库', 30],
        ['听一节公开课', 45]
      ]
    };

    const intentions = [
      '把注意力留给真正重要的事。',
      '不赶，但不停。',
      '上午先做最难的那一件。',
      '今天也要留一点时间给琴。',
      '慢一点，做深一点。'
    ];
    const notes = [
      '实验比想象中顺，早点睡。',
      '练琴时关掉手机，效率高了很多。',
      '法语听力还是跟不上，明天缩短材料。',
      '网球后洗个热水澡，整个人都松了。',
      '今天没有做完，但方向是对的。'
    ];

    for (let offset = -13; offset <= 1; offset += 1) {
      if (offset === -9 || offset === -5) continue;
      const date = addDays(t, offset);
      const day = ensureDay(data, date, { seed: false });
      day.plannedAt = offset <= 0 ? new Date(`${date}T21:20:00`).toISOString() : null;
      const domainOrder = ['research', 'french', 'piano', 'tennis', 'study', 'life'];
      const count = offset === 0 ? 5 : offset === 1 ? 5 : 3 + (Math.abs(offset) % 3);
      const times = offset === 1 ? ['09:00', '10:30', '14:30', '16:00', '20:00'] : ['09:00', '14:30', '19:30', '10:30', '16:00'];
      for (let i = 0; i < count; i += 1) {
        const domainId = domainOrder[(Math.abs(offset) + i) % domainOrder.length];
        const pool = pools[domainId];
        const item = pool[(Math.abs(offset) * 2 + i) % pool.length];
        const done = offset < 0 ? i < count - 1 || Math.abs(offset) % 4 !== 0 : offset === 0 ? i < 3 : false;
        day.tasks.push(
          newTask({
            title: item[0],
            domain: domainId,
            duration: item[1],
            start: times[i],
            done: offset < 0 ? done : done,
            doneAt: offset < 0 || (offset === 0 && done) ? new Date(`${date}T${times[i]}:00`).toISOString() : null,
            main: i < 3 ? i : null,
            order: i
          })
        );
      }
      if (offset <= 0) {
        day.intention = intentions[Math.abs(offset) % intentions.length];
      } else {
        day.intention = '把明天过成一张好看的日签。';
      }
      if (offset < 0) {
        day.note = notes[Math.abs(offset) % notes.length];
        day.sealed = true;
        day.sealedAt = new Date(`${date}T22:40:00`).toISOString();
      }
      day.createdAt = new Date(`${date}T21:00:00`).toISOString();
      day.updatedAt = new Date(`${date}T22:40:00`).toISOString();
    }

    const currentWeek = weekStartISO(t);
    const prevWeek = addDays(currentWeek, -7);
    data.weeks[prevWeek] = { note: '上周的重心有点散。这周把上午留给论文，晚上留给琴。' };
    data.weeks[currentWeek] = { note: '这周实验推进得不错，法语有点落下。周末补两次听力。' };
    return data;
  }

  M.VERSION = VERSION;
  M.DOMAINS = DOMAINS;
  M.configureDomains = configureDomains;
  M.DOMAIN_MAP = DOMAIN_MAP;
  M.WEEKDAYS_CN = WEEKDAYS_CN;
  M.WEEKDAYS_EN = WEEKDAYS_EN;
  M.WEEKDAYS_FULL = WEEKDAYS_FULL;
  M.MONTHS_EN = MONTHS_EN;
  M.MONTHS_SHORT = MONTHS_SHORT;

  M.pad = pad;
  M.uid = uid;
  M.parseISO = parseISO;
  M.isoLocal = isoLocal;
  M.todayISO = todayISO;
  M.addDays = addDays;
  M.diffDays = diffDays;
  M.weekdayIndex = weekdayIndex;
  M.weekStartISO = weekStartISO;
  M.weekDates = weekDates;
  M.formatMonthDay = formatMonthDay;
  M.formatDateCN = formatDateCN;
  M.formatDateFull = formatDateFull;
  M.formatWeekRange = formatWeekRange;
  M.relativeDayLabel = relativeDayLabel;
  M.escapeHTML = escapeHTML;
  M.escapeAttr = escapeAttr;
  M.renderMarkdown = renderMarkdown;
  M.clamp = clamp;
  M.minutesLabel = minutesLabel;
  M.hoursValue = hoursValue;
  M.toMinutes = toMinutes;
  M.fromMinutes = fromMinutes;
  M.domain = domain;
  M.normalizeDomain = normalizeDomain;
  M.parseQuickAdd = parseQuickAdd;
  M.newTask = newTask;
  M.newData = newData;
  M.normalize = normalize;
  M.ensureDay = ensureDay;
  M.touchDay = touchDay;
  M.carryoverCandidates = carryoverCandidates;
  M.carryoverTasks = carryoverTasks;
  M.pickNextTask = pickNextTask;
  M.dayStats = dayStats;
  M.reviewPeriod = reviewPeriod;
  M.customPeriod = customPeriod;
  M.reviewStats = reviewStats;
  M.reviewAnalysis = reviewAnalysis;
  M.reviewPeriodEvidence = reviewPeriodEvidence;
  M.weekStats = weekStats;
  M.streak = streak;
  M.sealedCount = sealedCount;
  M.hasContent = hasContent;
  M.archiveDays = archiveDays;
  M.storage = storage;
  M.demoData = demoData;
})();
