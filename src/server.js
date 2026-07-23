const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const cron = require('node-cron');
require('dotenv').config();

const TelegramService = require('./services/telegram');
const WatcherEngine = require('./services/watcher');
const DataprevWatcher = require('./services/dataprevWatcher');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_DIR = path.join(__dirname, '../data');
const CONFIG_FILE = path.join(DATA_DIR, 'config.json');

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

// Ensure data directory exists
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// Load or default configuration
function loadConfig() {
  const defaultConfig = {
    telegramBotToken: process.env.TELEGRAM_BOT_TOKEN || '',
    telegramChatId: process.env.TELEGRAM_CHAT_ID || '',
    googleSheetUrl: process.env.GOOGLE_SHEET_URL || '',
    googleSheetId: process.env.GOOGLE_SHEET_ID || '',
    sheetName: process.env.SHEET_NAME || '',
    dataprevCandidate: process.env.DATAPREV_CANDIDATE || 'JOSE FRANCISCO GOMES',
    intervalMinutes: parseInt(process.env.INTERVAL_MINUTES || '240', 10),
    isWatcherActive: true
  };

  if (fs.existsSync(CONFIG_FILE)) {
    try {
      const raw = fs.readFileSync(CONFIG_FILE, 'utf8');
      return { ...defaultConfig, ...JSON.parse(raw) };
    } catch (e) {
      return defaultConfig;
    }
  }
  return defaultConfig;
}

function saveConfig(config) {
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2), 'utf8');
}

let config = loadConfig();

// Instantiate Services
const telegramService = new TelegramService(config.telegramBotToken, config.telegramChatId);
const watcherEngine = new WatcherEngine(telegramService, DATA_DIR);
const dataprevWatcher = new DataprevWatcher(telegramService, DATA_DIR);

// Cron task handle
let scheduledTask = null;

function setupCronScheduler() {
  if (scheduledTask) {
    scheduledTask.stop();
    scheduledTask = null;
  }

  if (!config.isWatcherActive) {
    watcherEngine.addLog('info', 'Watcher scheduler is currently paused.');
    return;
  }

  const mins = Math.max(1, parseInt(config.intervalMinutes || '240', 10));
  let cronExpr = `*/${mins} * * * *`;
  if (mins >= 60) {
    const hours = Math.floor(mins / 60);
    cronExpr = `0 */${Math.min(23, hours)} * * *`;
  }

  scheduledTask = cron.schedule(cronExpr, async () => {
    watcherEngine.addLog('info', 'Scheduled check started...');
    
    // 1. Google Sheet Check
    if (config.googleSheetId) {
      try {
        await watcherEngine.checkSheet(config.googleSheetId, config.sheetName);
      } catch (err) {
        // Error logged
      }
    }

    // 2. Dataprev Candidate Check
    try {
      const candidateName = config.dataprevCandidate || 'JOSE FRANCISCO GOMES';
      const dpResult = await dataprevWatcher.checkCandidateStatus(candidateName);
      watcherEngine.addLog(
        dpResult.alertSent ? 'change' : 'info',
        `Dataprev Check (${candidateName}): Status is "${dpResult.situacao}"`
      );
    } catch (dpErr) {
      watcherEngine.addLog('error', `Dataprev Check Failed: ${dpErr.message}`);
    }
  });

  const displayTime = mins >= 60 ? `${mins / 60} hour(s)` : `${mins} minute(s)`;
  watcherEngine.addLog('info', `Cron watcher scheduled to run every ${displayTime} (${cronExpr}).`);
}

// API Routes

// 1. Get Configuration
app.get('/api/config', (req, res) => {
  res.json({
    telegramBotToken: config.telegramBotToken ? '••••••••' + config.telegramBotToken.slice(-4) : '',
    hasToken: Boolean(config.telegramBotToken),
    telegramChatId: config.telegramChatId,
    googleSheetUrl: config.googleSheetUrl,
    googleSheetId: config.googleSheetId,
    sheetName: config.sheetName,
    dataprevCandidate: config.dataprevCandidate || 'JOSE FRANCISCO GOMES',
    intervalMinutes: config.intervalMinutes,
    isWatcherActive: config.isWatcherActive
  });
});

// 2. Save Configuration
app.post('/api/config', (req, res) => {
  const { telegramBotToken, telegramChatId, googleSheetUrl, sheetName, dataprevCandidate, intervalMinutes, isWatcherActive } = req.body;

  // Preserve token if passed masked
  if (telegramBotToken && !telegramBotToken.includes('••••')) {
    config.telegramBotToken = telegramBotToken.trim();
  }
  
  if (telegramChatId !== undefined) config.telegramChatId = String(telegramChatId).trim();
  if (googleSheetUrl !== undefined) {
    config.googleSheetUrl = googleSheetUrl.trim();
    // Auto-extract ID
    const extracted = require('./services/googleSheets').extractSheetId(config.googleSheetUrl);
    config.googleSheetId = extracted;
  }
  if (sheetName !== undefined) config.sheetName = sheetName.trim();
  if (dataprevCandidate !== undefined) config.dataprevCandidate = dataprevCandidate.trim();
  if (intervalMinutes !== undefined) config.intervalMinutes = Math.max(1, parseInt(intervalMinutes, 10));
  if (isWatcherActive !== undefined) config.isWatcherActive = Boolean(isWatcherActive);

  saveConfig(config);

  // Update services
  telegramService.updateCredentials(config.telegramBotToken, config.telegramChatId);
  setupCronScheduler();

  watcherEngine.addLog('info', 'Watcher configuration updated.');

  res.json({ success: true, message: 'Settings saved successfully', config });
});

// 3. Test Telegram Bot Connection
app.post('/api/test-telegram', async (req, res) => {
  try {
    const { botToken, chatId } = req.body;
    
    // Use provided or saved credentials
    const tokenToUse = (botToken && !botToken.includes('••••')) ? botToken : config.telegramBotToken;
    const chatIdToUse = chatId || config.telegramChatId;

    if (!tokenToUse || !chatIdToUse) {
      return res.status(400).json({ success: false, message: 'Bot Token and Chat ID are required to test.' });
    }

    const tempTelegram = new TelegramService(tokenToUse, chatIdToUse);
    await tempTelegram.sendTestMessage();

    res.json({ success: true, message: 'Test message sent successfully to your Telegram!' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 4. Trigger Immediate Manual Sheet Check
app.post('/api/check-now', async (req, res) => {
  if (!config.googleSheetId) {
    return res.status(400).json({ success: false, message: 'Please set a Google Sheet URL or ID first.' });
  }

  try {
    const result = await watcherEngine.checkSheet(config.googleSheetId, config.sheetName);
    res.json({ success: true, result });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 4b. Trigger Immediate Dataprev Check
app.post('/api/check-dataprev', async (req, res) => {
  try {
    const candidateName = config.dataprevCandidate || 'JOSE FRANCISCO GOMES';
    const result = await dataprevWatcher.checkCandidateStatus(candidateName);
    res.json({ success: true, result });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 5. Reset Snapshot Baseline
app.post('/api/reset-baseline', (req, res) => {
  try {
    const snapshotFile = path.join(DATA_DIR, 'snapshot.json');
    if (fs.existsSync(snapshotFile)) {
      fs.unlinkSync(snapshotFile);
    }
    watcherEngine.addLog('info', 'Snapshot baseline reset.');
    res.json({ success: true, message: 'Baseline snapshot cleared. Next check will set a new baseline.' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 6. Get Status and Activity Logs
app.get('/api/status', (req, res) => {
  res.json({
    isWatcherActive: config.isWatcherActive,
    lastCheckTime: watcherEngine.lastCheckTime,
    lastStatus: watcherEngine.lastStatus,
    intervalMinutes: config.intervalMinutes,
    hasTelegramConfigured: telegramService.isConfigured,
    hasSheetConfigured: Boolean(config.googleSheetId)
  });
});

app.get('/api/logs', (req, res) => {
  res.json({ logs: watcherEngine.logs });
});

// Start Server
app.listen(PORT, () => {
  console.log(`====================================================`);
  console.log(` 📊 Google Sheet Telegram Watcher is running!`);
  console.log(` 🌐 Web Dashboard: http://localhost:${PORT}`);
  console.log(`====================================================`);

  setupCronScheduler();
});
