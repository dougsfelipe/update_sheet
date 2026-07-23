document.addEventListener('DOMContentLoaded', () => {
  // DOM Elements
  const telegramBotToken = document.getElementById('telegramBotToken');
  const toggleTokenVisibility = document.getElementById('toggleTokenVisibility');
  const telegramChatId = document.getElementById('telegramChatId');
  const dataprevCandidate = document.getElementById('dataprevCandidate');
  const googleSheetUrl = document.getElementById('googleSheetUrl');
  const sheetName = document.getElementById('sheetName');
  const intervalMinutes = document.getElementById('intervalMinutes');
  const isWatcherActive = document.getElementById('isWatcherActive');

  const saveConfigBtn = document.getElementById('saveConfigBtn');
  const testTelegramBtn = document.getElementById('testTelegramBtn');
  const checkNowBtn = document.getElementById('checkNowBtn');
  const checkDataprevBtn = document.getElementById('checkDataprevBtn');
  const resetBaselineBtn = document.getElementById('resetBaselineBtn');
  const refreshLogsBtn = document.getElementById('refreshLogsBtn');

  const watcherStatusBadge = document.getElementById('watcherStatusBadge');
  const watcherStatusText = document.getElementById('watcherStatusText');
  const toastNotification = document.getElementById('toastNotification');

  const statLastCheck = document.getElementById('statLastCheck');
  const statLastStatus = document.getElementById('statLastStatus');
  const statInterval = document.getElementById('statInterval');
  const logTerminal = document.getElementById('logTerminal');

  // Toggle Token Password Mask
  toggleTokenVisibility.addEventListener('click', () => {
    const isPassword = telegramBotToken.type === 'password';
    telegramBotToken.type = isPassword ? 'text' : 'password';
    toggleTokenVisibility.textContent = isPassword ? '🙈' : '👁️';
  });

  // Toast Notification Helper
  function showToast(message, type = 'success') {
    toastNotification.className = `toast ${type}`;
    toastNotification.textContent = message;
    setTimeout(() => {
      toastNotification.className = 'toast hidden';
    }, 4000);
  }

  // Load Saved Configuration
  async function loadConfig() {
    try {
      const res = await fetch('/api/config');
      const data = await res.json();

      telegramBotToken.value = data.telegramBotToken || '';
      telegramChatId.value = data.telegramChatId || '';
      dataprevCandidate.value = data.dataprevCandidate || 'JOSE FRANCISCO GOMES';
      googleSheetUrl.value = data.googleSheetUrl || '';
      sheetName.value = data.sheetName || '';
      intervalMinutes.value = data.intervalMinutes || 240;
      isWatcherActive.checked = Boolean(data.isWatcherActive);

      updateBadge(data.isWatcherActive);
    } catch (err) {
      showToast('Failed to load configuration.', 'error');
    }
  }

  // Update Status Badge
  function updateBadge(isActive) {
    if (isActive) {
      watcherStatusBadge.className = 'status-badge';
      watcherStatusText.textContent = 'Active & Monitoring';
    } else {
      watcherStatusBadge.className = 'status-badge paused';
      watcherStatusText.textContent = 'Watcher Paused';
    }
  }

  // Save Settings
  saveConfigBtn.addEventListener('click', async () => {
    saveConfigBtn.disabled = true;
    saveConfigBtn.textContent = 'Saving...';

    const payload = {
      telegramBotToken: telegramBotToken.value,
      telegramChatId: telegramChatId.value,
      dataprevCandidate: dataprevCandidate.value,
      googleSheetUrl: googleSheetUrl.value,
      sheetName: sheetName.value,
      intervalMinutes: parseInt(intervalMinutes.value, 10),
      isWatcherActive: isWatcherActive.checked
    };

    try {
      const res = await fetch('/api/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();

      if (data.success) {
        showToast('Settings saved successfully!');
        updateBadge(payload.isWatcherActive);
        fetchStatus();
        fetchLogs();
      } else {
        showToast(data.message || 'Error saving settings.', 'error');
      }
    } catch (err) {
      showToast('Network error while saving settings.', 'error');
    } finally {
      saveConfigBtn.disabled = false;
      saveConfigBtn.textContent = 'Save Settings';
    }
  });

  // Test Telegram Bot
  testTelegramBtn.addEventListener('click', async () => {
    testTelegramBtn.disabled = true;
    testTelegramBtn.textContent = 'Sending...';

    try {
      const res = await fetch('/api/test-telegram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          botToken: telegramBotToken.value,
          chatId: telegramChatId.value
        })
      });
      const data = await res.json();

      if (data.success) {
        showToast(data.message, 'success');
      } else {
        showToast(data.message || 'Telegram test failed.', 'error');
      }
    } catch (err) {
      showToast('Error communicating with Telegram server.', 'error');
    } finally {
      testTelegramBtn.disabled = false;
      testTelegramBtn.textContent = 'Send Test Telegram';
    }
  });

  // Check Sheet Now
  checkNowBtn.addEventListener('click', async () => {
    checkNowBtn.disabled = true;
    checkNowBtn.innerHTML = `⏳ Checking Sheet...`;

    try {
      const res = await fetch('/api/check-now', { method: 'POST' });
      const data = await res.json();

      if (data.success) {
        if (data.result.changesDetected) {
          showToast('Changes detected and notified to Telegram!', 'success');
        } else if (data.result.isFirstRun) {
          showToast('Initial baseline snapshot set!', 'success');
        } else {
          showToast('Sheet checked - No changes detected.', 'success');
        }
        fetchStatus();
        fetchLogs();
      } else {
        showToast(data.message || 'Check failed.', 'error');
      }
    } catch (err) {
      showToast('Error checking Google Sheet.', 'error');
    } finally {
      checkNowBtn.disabled = false;
      checkNowBtn.innerHTML = `
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/></svg>
        Check Google Sheet Now
      `;
    }
  });

  // Check Dataprev Status Now
  checkDataprevBtn.addEventListener('click', async () => {
    checkDataprevBtn.disabled = true;
    checkDataprevBtn.textContent = '⏳ Checking Dataprev...';

    try {
      const res = await fetch('/api/check-dataprev', { method: 'POST' });
      const data = await res.json();

      if (data.success) {
        const sit = data.result.situacao;
        if (data.result.alertSent) {
          showToast(`🚨 Status Alert! "${data.result.candidate}": ${sit}`, 'success');
        } else {
          showToast(`Dataprev Checked: Status is "${sit}"`, 'success');
        }
        fetchStatus();
        fetchLogs();
      } else {
        showToast(data.message || 'Dataprev check failed.', 'error');
      }
    } catch (err) {
      showToast('Error checking Dataprev website.', 'error');
    } finally {
      checkDataprevBtn.disabled = false;
      checkDataprevBtn.textContent = '🔍 Check Dataprev Concurso Status';
    }
  });

  // Reset Baseline
  resetBaselineBtn.addEventListener('click', async () => {
    if (!confirm('Clear snapshot baseline? The next check will record all rows as new baseline without sending notifications.')) {
      return;
    }

    try {
      const res = await fetch('/api/reset-baseline', { method: 'POST' });
      const data = await res.json();

      if (data.success) {
        showToast('Baseline snapshot reset.', 'success');
        fetchStatus();
        fetchLogs();
      }
    } catch (err) {
      showToast('Error resetting baseline.', 'error');
    }
  });

  // Fetch Status
  async function fetchStatus() {
    try {
      const res = await fetch('/api/status');
      const data = await res.json();

      statLastCheck.textContent = data.lastCheckTime
        ? new Date(data.lastCheckTime).toLocaleTimeString()
        : 'Never';

      statLastStatus.textContent = data.lastStatus || 'Idle';
      const mins = data.intervalMinutes || 240;
      statInterval.textContent = mins >= 60 ? `Every ${mins / 60} hour(s)` : `Every ${mins} min(s)`;
    } catch (err) {
      // ignore status polling errors
    }
  }

  // Fetch Logs
  async function fetchLogs() {
    try {
      const res = await fetch('/api/logs');
      const data = await res.json();

      if (data.logs && data.logs.length > 0) {
        logTerminal.innerHTML = data.logs.map(log => {
          const time = new Date(log.timestamp).toLocaleTimeString();
          return `<div class="log-entry ${log.type}">[${time}] ${escapeHtml(log.message)}</div>`;
        }).join('');
      } else {
        logTerminal.innerHTML = `<div class="log-entry info">No logs recorded yet.</div>`;
      }
    } catch (err) {
      // ignore
    }
  }

  refreshLogsBtn.addEventListener('click', fetchLogs);

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  // Initialize
  loadConfig();
  fetchStatus();
  fetchLogs();

  // Periodic polling for status and logs every 10 seconds
  setInterval(() => {
    fetchStatus();
    fetchLogs();
  }, 10000);
});
