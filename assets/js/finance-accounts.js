(function (root) {
  'use strict';
  // Pure ledger operations: callers must serialize and commit the returned snapshot atomically.
  function safeAmount(value, zero = false) {
    return Number.isSafeInteger(value) && (zero ? value >= 0 : value > 0);
  }
  function validDate(date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return false;
    const d = new Date(`${date}T12:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === date;
  }
  function initial({ currency, date, available, savings }) {
    if (!/^[A-Z]{3}$/.test(currency || '') || !validDate(date) || !safeAmount(available, true) || !safeAmount(savings, true) || !Number.isSafeInteger(available + savings)) throw new Error('账户初始信息无效。');
    return { version: 1, currency, openingDate: date, opening: { available, savings }, revision: 0, events: {}, cycles: [] };
  }
  function snapshot(book) {
    if (!book || book.version !== 1 || !/^[A-Z]{3}$/.test(book.currency || '') || !validDate(book.openingDate) || !book.opening || !safeAmount(book.opening.available, true) || !safeAmount(book.opening.savings, true) || !Number.isSafeInteger(book.revision) || book.revision < 0 || !book.events || typeof book.events !== 'object' || Array.isArray(book.events) || !Array.isArray(book.cycles)) throw new Error('账户数据无法识别。');
    return JSON.parse(JSON.stringify(book));
  }
  function balances(book, today) {
    const state = snapshot(book);
    if (!validDate(today) || today < state.openingDate) throw new Error('查询日期早于账户起始日期。');
    const result = { available: state.opening.available, savings: state.opening.savings };
    const events = Object.values(state.events).sort((a, b) => a.revision - b.revision);
    let last = 0;
    for (const event of events) {
      if (!event || !Number.isSafeInteger(event.revision) || event.revision <= last || event.revision > state.revision || !validDate(event.date) || event.date < state.openingDate || !safeAmount(event.cents) || !['available', 'savings'].includes(event.account)) throw new Error('账户流水格式无法识别。');
      last = event.revision;
      if (!['income', 'expense', 'transfer'].includes(event.kind) || (event.kind === 'transfer' && (!['available', 'savings'].includes(event.to) || event.to === event.account))) throw new Error('账户流水类型无法识别。');
      if (event.date > today) continue;
      if (event.kind === 'income') result[event.account] += event.cents;
      else if (event.kind === 'expense') result[event.account] -= event.cents;
      else if (event.kind === 'transfer' && ['available', 'savings'].includes(event.to) && event.to !== event.account) { result[event.account] -= event.cents; result[event.to] += event.cents; }
      else throw new Error('账户流水类型无法识别。');
      if (!Number.isSafeInteger(result.available) || !Number.isSafeInteger(result.savings) || !Number.isSafeInteger(result.available + result.savings)) throw new Error('账户余额超出安全范围。');
    }
    return { ...result, total: result.available + result.savings };
  }
  function apply(book, command, today) {
    const state = snapshot(book);
    if (!command || typeof command.id !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(command.id) || ['__proto__', 'constructor', 'prototype'].includes(command.id) || !['income', 'expense', 'transfer'].includes(command.kind) || !['available', 'savings'].includes(command.account) || !safeAmount(command.cents) || !validDate(command.date) || command.date < state.openingDate || !validDate(today) || command.date > today) throw new Error('请填写有效的账户、日期和金额。');
    if (command.kind === 'transfer' && (!['available', 'savings'].includes(command.to) || command.to === command.account)) throw new Error('请选择不同的来源和目标账户。');
    if (command.kind === 'transfer' && command.date !== today) throw new Error('转账暂时只能记录今天的日期。');
    const normalized = { id: command.id, kind: command.kind, account: command.account, cents: command.cents, date: command.date, ...(command.kind === 'transfer' ? { to: command.to } : {}) };
    const previous = Object.prototype.hasOwnProperty.call(state.events, command.id) ? state.events[command.id] : null;
    if (previous) {
      const { revision, ...saved } = previous;
      if (JSON.stringify(saved) !== JSON.stringify(normalized)) throw new Error('操作编号已用于其他记录。');
      return { book: state, duplicate: true, balances: balances(state, today) };
    }
    const before = balances(state, today);
    if (command.kind === 'transfer' && before[command.account] < command.cents) throw new Error('可转金额不足。');
    state.revision += 1;
    state.events[command.id] = { ...normalized, revision: state.revision };
    const after = balances(state, today);
    return { book: state, duplicate: false, balances: after };
  }
  function beginCycle(book, { id, date }, today) {
    const state = snapshot(book);
    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(id || '') || !validDate(date) || date !== today || date < state.openingDate) throw new Error('新一轮只能从今天开始。');
    const previous = state.cycles.find(item => item.id === id);
    if (previous) { if (previous.date !== date) throw new Error('周期编号已用于其他日期。'); return { book: state, duplicate: true }; }
    state.revision += 1;
    state.cycles.push({ id, date, revision: state.revision, opening: balances(state, today) });
    return { book: state, duplicate: false };
  }
  // Computes cycle balances from immutable events, so backdated records change
  // affected cycle openings instead of leaving stale snapshots behind.
  function summarizeCycles(document) {
    const book = document?.book, events = document?.events, cycles = document?.cycles;
    if (!book || !safeAmount(book.opening_available, true) || !safeAmount(book.opening_savings, true) || !Array.isArray(events) || !Array.isArray(cycles)) throw new Error('账户数据无法识别。');
    const orderedCycles = [...cycles].sort((a, b) => a.start_revision - b.start_revision);
    const buckets = [{ id: null, events: [] }, ...orderedCycles.map(c => ({ id: c.id, date: c.start_date, events: [] }))];
    const bucketsById = new Map(buckets.map(item => [item.id, item]));
    if (bucketsById.size !== buckets.length) throw new Error('周期数据无法识别。');
    const byId = new Map();
    for (const event of events) {
      if (!event || typeof event.id !== 'string' || byId.has(event.id) || !safeAmount(event.cents) || !['available', 'savings'].includes(event.account) || !Number.isSafeInteger(event.revision)) throw new Error('账户流水无法识别。');
      if (!bucketsById.has(event.cycle_id ?? null)) throw new Error('流水的周期无法识别。');
      byId.set(event.id, event);
      bucketsById.get(event.cycle_id ?? null).events.push(event);
    }
    let available = book.opening_available, savings = book.opening_savings;
    const reversed = new Set();
    const result = buckets.map(bucket => {
      const opening = { available, savings };
      let income = 0, expense = 0, adjustment = 0, toSavings = 0, fromSavings = 0;
      for (const event of bucket.events.sort((a, b) => a.revision - b.revision)) {
        const reverse = event.kind === 'reversal';
        const source = reverse ? byId.get(event.reverses) : event;
        if (!source || source.kind === 'reversal' || (reverse && (reversed.has(source.id) || event.revision <= source.revision || event.account !== source.account || event.cents !== source.cents || (event.destination ?? null) !== (source.destination ?? null)))) throw new Error('冲正记录无法识别。');
        if (reverse) reversed.add(source.id);
        const sign = reverse ? -1 : 1, amount = source.cents * sign;
        if (source.kind === 'income') { income += amount; if (source.account === 'available') available += amount; else savings += amount; }
        else if (source.kind === 'expense') { expense += amount; if (source.account === 'available') available -= amount; else savings -= amount; }
        else if (source.kind === 'adjustment_in' || source.kind === 'adjustment_out') {
          const delta = source.kind === 'adjustment_in' ? amount : -amount; adjustment += delta;
          if (source.account === 'available') available += delta; else savings += delta;
        } else if (source.kind === 'transfer' && ['available', 'savings'].includes(source.destination) && source.account !== source.destination) {
          if (source.account === 'available') { available -= amount; savings += amount; toSavings += amount; }
          else { savings -= amount; available += amount; fromSavings += amount; }
        } else throw new Error('账户流水类型无法识别。');
        if (![available, savings, income, expense, adjustment, toSavings, fromSavings].every(Number.isSafeInteger)) throw new Error('账户金额超出安全范围。');
      }
      return { id: bucket.id, date: bucket.date || book.opening_date, opening, income, expense, adjustment, toSavings, fromSavings, closing: { available, savings }, count: bucket.events.length };
    });
    if (available !== book.available_cents || savings !== book.savings_cents) throw new Error('账户余额与流水不一致。');
    return result;
  }
  function validateBackup(document) {
    if (!document || typeof document !== 'object' || !document.book || !Array.isArray(document.events) || !Array.isArray(document.cycles) || document.events.length > 50000 || document.cycles.length > 50000) throw new Error('账户备份格式无法识别。');
    const { book, events, cycles } = document;
    const uuid = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
    if (!/^[A-Z]{3}$/.test(book.currency || '') || !uuid(book.open_id) || !validDate(book.opening_date) || typeof book.timezone !== 'string' || !Number.isSafeInteger(book.revision) || book.revision < 0 || !Number.isSafeInteger(book.available_cents) || !Number.isSafeInteger(book.savings_cents)) throw new Error('账户备份的起始信息无效。');
    try { new Intl.DateTimeFormat('en', { timeZone: book.timezone }).format(new Date()); } catch { throw new Error('账户备份的时区无效。'); }
    const cycleList = [...cycles].sort((a, b) => a.start_revision - b.start_revision);
    const cycleMap = new Map(), cycleIndexes = new Map();
    let lastRevision = 0, lastDate = book.opening_date;
    for (const cycle of cycleList) {
      if (!cycle || !uuid(cycle.id) || cycleMap.has(cycle.id) || cycle.currency !== book.currency || !validDate(cycle.start_date) || cycle.start_date < lastDate || !Number.isSafeInteger(cycle.start_revision) || cycle.start_revision <= lastRevision || cycle.start_revision > book.revision || !Number.isSafeInteger(cycle.opening_available) || !Number.isSafeInteger(cycle.opening_savings)) throw new Error('账户备份的周期无效。');
      cycleIndexes.set(cycle.id, cycleMap.size); cycleMap.set(cycle.id, cycle); lastRevision = cycle.start_revision; lastDate = cycle.start_date;
    }
    const revisions = new Set(), eventMap = new Map();
    for (const event of events) {
      if (!event || !uuid(event.id) || eventMap.has(event.id) || event.currency !== book.currency || !Number.isSafeInteger(event.revision) || event.revision <= 0 || event.revision > book.revision || revisions.has(event.revision) || !validDate(event.occurred_on) || event.occurred_on < book.opening_date || !safeAmount(event.cents) || !['available','savings'].includes(event.account) || !['income','expense','transfer','adjustment_in','adjustment_out','reversal'].includes(event.kind) || typeof event.starts_cycle !== 'boolean') throw new Error('账户备份的流水无效。');
      if (event.kind === 'transfer' && (!['available','savings'].includes(event.destination) || event.destination === event.account)) throw new Error('账户备份的转账无效。');
      if (!['transfer','reversal'].includes(event.kind) && (event.destination != null || typeof event.category !== 'string' || !event.category.trim() || event.category.length > 32)) throw new Error('账户备份的分类无效。');
      if (event.note != null && (typeof event.note !== 'string' || event.note.length > 120)) throw new Error('账户备份的备注无效。');
      if (event.kind === 'reversal' && (!uuid(event.reverses) || typeof event.note !== 'string' || !event.note.trim())) throw new Error('账户备份的冲正无效。');
      if (event.cycle_id != null && !cycleMap.has(event.cycle_id)) throw new Error('账户备份的周期关联无效。');
      const index = event.cycle_id == null ? -1 : cycleIndexes.get(event.cycle_id);
      const selected = index < 0 ? null : cycleList[index], next = cycleList[index + 1];
      if ((selected && event.occurred_on < selected.start_date) || (next && event.occurred_on > next.start_date)) throw new Error('账户备份的周期日期不一致。');
      revisions.add(event.revision); eventMap.set(event.id, event);
    }
    if (revisions.size !== book.revision) throw new Error('账户备份的流水不完整。');
    for (const cycle of cycleList) {
      const boundary = eventMap.get(cycle.id);
      if (!boundary || boundary.kind !== 'transfer' || !boundary.starts_cycle || boundary.revision !== cycle.start_revision || boundary.occurred_on !== cycle.start_date || (boundary.cycle_id != null && cycleMap.get(boundary.cycle_id).start_revision >= cycle.start_revision)) throw new Error('账户备份的周期边界无效。');
    }
    for (const event of events) {
      if (event.starts_cycle && !cycleMap.has(event.id)) throw new Error('账户备份缺少周期。');
      if (event.kind !== 'reversal' && event.reverses != null) throw new Error('账户备份的流水类型无效。');
    }
    // Replay in revision order to verify the immutable cycle-opening snapshots.
    // Later backdated entries belong to earlier periods but were recorded later.
    let available = book.opening_available, savings = book.opening_savings;
    for (const event of [...events].sort((a, b) => a.revision - b.revision)) {
      const original = event.kind === 'reversal' ? eventMap.get(event.reverses) : event;
      if (!original || original.kind === 'reversal') throw new Error('账户备份的冲销无效。');
      const amount = event.cents * (event.kind === 'reversal' ? -1 : 1);
      if (original.kind === 'transfer') {
        if (original.account === 'available') { available -= amount; savings += amount; }
        else { savings -= amount; available += amount; }
      } else {
        const delta = ['income', 'adjustment_in'].includes(original.kind) ? amount : -amount;
        if (original.account === 'available') available += delta; else savings += delta;
      }
      if (!Number.isSafeInteger(available) || !Number.isSafeInteger(savings)) throw new Error('账户备份余额超出安全范围。');
      if (event.starts_cycle) {
        const cycle = cycleMap.get(event.id);
        if (cycle.opening_available !== available || cycle.opening_savings !== savings) throw new Error('账户备份的周期起始余额不一致。');
      }
    }
    const reports = summarizeCycles(document);
    return { currency: book.currency, events: events.length, cycles: cycles.length, balances: { available: book.available_cents, savings: book.savings_cents }, reports };
  }
  root.M = root.M || {};
  root.M.financeAccounts = { initial, balances, apply, beginCycle, summarizeCycles, validateBackup };
})(window);
