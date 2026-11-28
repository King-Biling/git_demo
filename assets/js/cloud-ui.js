(function () {
  'use strict';
  const M = window.M;
  if (!M.cloud) return;
  let busy = false;
  async function ensureCurrentSaved() {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const result = await M.saveNow();
      if (result === false || M.state.saveState === 'error') throw new Error('本机保存未完成，请先检查存档状态。');
      if (M.state.saveState !== 'saving') return;
    }
    throw new Error('本机记录仍在保存，请稍后重试。');
  }
  async function connectCurrent() {
    await ensureCurrentSaved();
    const result = await M.cloud.open(M.state.data);
    if (result.data) {
      M.enterCloud(result.data);
      if (M.aiConfig) M.aiConfig.load(true).then(() => { if (M.state.ui.modal === 'settings') M.renderOverlay(); });
      if (result.pending && M.cloud.state.status !== 'conflict') M.cloud.sync();
    } else M.renderOverlay();
  }
  document.addEventListener('click', async (event) => {
    const button = event.target.closest && event.target.closest('[data-cloud-action]');
    if (!button || busy) return;
    const panel = button.closest('.cloud-settings');
    const message = panel && panel.querySelector('[data-cloud-message]');
    const action = button.dataset.cloudAction;
    busy = true; button.disabled = true;
    if (message) message.textContent = '正在处理，请稍候…';
    try {
      if (action === 'login' || action === 'register') {
        await ensureCurrentSaved();
        const email = panel.querySelector('[data-cloud-email]').value;
        const password = panel.querySelector('[data-cloud-password]').value;
        const result = await M.cloud.signIn(email, password, action === 'register');
        panel.querySelector('[data-cloud-password]').value = '';
        if (result.confirmationRequired) { if (message) message.textContent = '请先前往邮箱完成验证，再回来登录。'; return; }
        await connectCurrent();
      } else if (action === 'connect') {
        await connectCurrent();
      } else if (action === 'upload' || action === 'empty') {
        await ensureCurrentSaved();
        const data = action === 'upload' ? M.state.data : M.newData();
        const result = await M.cloud.initialize(data);
        M.enterCloud(result.data);
        if (M.aiConfig) M.aiConfig.load(true).then(() => { if (M.state.ui.modal === 'settings') M.renderOverlay(); });
      } else if (action === 'sync') {
        await ensureCurrentSaved();
        const result = await M.cloud.sync();
        M.renderOverlay();
        if (result.conflict) M.showToast('发现不同设备的修改，本机与云端均已保留。');
      } else if (action === 'enable-ai') {
        await M.cloud.configureMobileAI();
        if (message) message.textContent = '已把本机 AI 配置同步到云端；其他设备登录同一账号后即可使用回顾伙伴。';
      } else if (action === 'merge') {
        await ensureCurrentSaved();
        const result = await M.cloud.prepareMerge(M.state.data);
        if (result.conflicts.length) {
          if (message) message.textContent = `有 ${result.total} 处修改需要人工核对，两个版本都已保留。请先导出当前记录。`;
          return;
        }
        M.enterCloud(result.data);
        const synced = await M.cloud.sync();
        M.renderOverlay();
        M.showToast(synced.pending ? '已合并到本机，等待同步。' : '不同设备的修改已合并。');
      } else if (action === 'use-remote') {
        await ensureCurrentSaved();
        const remote = await M.cloud.acceptRemote(M.state.data);
        M.enterCloud(remote);
        M.showToast('已显示云端记录；本机副本保留在设置中，可随时下载。');
      } else if (action === 'download-recovery') {
        const snapshots = M.cloud.recoveries();
        if (!snapshots.length) throw new Error('没有找到恢复副本。');
        const selected = snapshots[Number(button.dataset.recoveryIndex) || 0];
        if (!selected) throw new Error('没有找到这份恢复副本。');
        const blob = new Blob([JSON.stringify(selected.data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url; link.download = `morrow-recovery-${(Number(button.dataset.recoveryIndex) || 0) + 1}.json`; link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        if (message) message.textContent = '恢复副本已下载，请妥善保存。';
      } else if (action === 'logout' || action === 'logout-preserve') {
        if (M.storage.mode === 'cloud') {
          await ensureCurrentSaved();
          const previousMode = M.cloud.previousMode();
          const hosted = M.cloud.isHostedWeb();
          const snapshot = M.cloud.logout(action === 'logout-preserve' ? { preserve: true, data: M.state.data } : {});
          if (hosted) { await M.cloud.clearHostedSession(); window.location.reload(); return; }
          M.leaveCloud(snapshot, previousMode);
          if (M.aiConfig) M.aiConfig.load(true).then(() => { if (M.state.ui.modal === 'settings') M.renderOverlay(); });
        } else {
          const hosted = M.cloud.isHostedWeb();
          M.cloud.logout();
          if (hosted) { await M.cloud.clearHostedSession(); window.location.reload(); return; }
          if (M.aiConfig) M.aiConfig.load(true).then(() => { if (M.state.ui.modal === 'settings') M.renderOverlay(); });
          M.renderOverlay();
        }
      }
    } catch (error) {
      const currentMessage = document.querySelector('[data-cloud-message]') || message;
      if (currentMessage) currentMessage.textContent = error.message || '暂时无法连接，请稍后重试。';
    } finally { busy = false; button.disabled = false; }
  });
})();
