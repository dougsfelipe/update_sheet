const fs = require('fs');
const path = require('path');
const GoogleSheetsService = require('./googleSheets');

class WatcherEngine {
  constructor(telegramService, dataDir = path.join(__dirname, '../../data')) {
    this.telegramService = telegramService;
    this.dataDir = dataDir;
    this.snapshotFile = path.join(this.dataDir, 'snapshot.json');
    this.logFile = path.join(this.dataDir, 'activity.json');

    this.ensureDataDir();
    this.isRunning = false;
    this.lastCheckTime = null;
    this.lastStatus = 'Idle';
    this.logs = this.loadLogs();
  }

  ensureDataDir() {
    if (!fs.existsSync(this.dataDir)) {
      fs.mkdirSync(this.dataDir, { recursive: true });
    }
  }

  loadSnapshot() {
    if (fs.existsSync(this.snapshotFile)) {
      try {
        const raw = fs.readFileSync(this.snapshotFile, 'utf8');
        return JSON.parse(raw);
      } catch (e) {
        return null;
      }
    }
    return null;
  }

  saveSnapshot(data) {
    fs.writeFileSync(this.snapshotFile, JSON.stringify(data, null, 2), 'utf8');
  }

  loadLogs() {
    if (fs.existsSync(this.logFile)) {
      try {
        const raw = fs.readFileSync(this.logFile, 'utf8');
        return JSON.parse(raw);
      } catch (e) {
        return [];
      }
    }
    return [];
  }

  addLog(type, message, details = null) {
    const entry = {
      id: Date.now().toString(36) + Math.random().toString(36).substring(2, 5),
      timestamp: new Date().toISOString(),
      type, // 'info', 'change', 'error', 'success'
      message,
      details
    };
    this.logs.unshift(entry);
    if (this.logs.length > 200) this.logs = this.logs.slice(0, 200);

    try {
      fs.writeFileSync(this.logFile, JSON.stringify(this.logs, null, 2), 'utf8');
    } catch (err) {
      // ignore log write errors
    }
    return entry;
  }

  /**
   * Run a diff check against current Google Sheet state
   */
  async checkSheet(sheetId, sheetName = '') {
    this.lastCheckTime = new Date().toISOString();
    this.lastStatus = 'Checking...';

    try {
      const currentData = await GoogleSheetsService.fetchSheetData(sheetId, sheetName);
      const previousSnapshot = this.loadSnapshot();

      // If no previous snapshot exists, set initial baseline without sending alert
      if (!previousSnapshot) {
        this.saveSnapshot(currentData);
        this.lastStatus = 'Initialized Baseline';
        this.addLog('info', `Initial snapshot baseline recorded (${currentData.rows.length} rows).`);
        return { isFirstRun: true, changesDetected: false, diff: null };
      }

      // Perform Diff comparison
      const diff = this.computeDiff(previousSnapshot, currentData);

      const hasChanges = (diff.addedRows.length > 0 || diff.modifiedRows.length > 0 || diff.removedRows.length > 0);

      if (hasChanges) {
        this.lastStatus = 'Changes Detected & Notified';
        this.addLog('change', `Detected updates in sheet: ${diff.addedRows.length} added, ${diff.modifiedRows.length} modified, ${diff.removedRows.length} removed.`, diff);

        // Update snapshot
        this.saveSnapshot(currentData);

        // Send Telegram Notification
        if (this.telegramService.isConfigured) {
          try {
            await this.telegramService.sendChangeNotification(sheetName, diff);
            this.addLog('success', 'Telegram notification sent successfully.');
          } catch (teleErr) {
            this.addLog('error', `Failed to send Telegram notification: ${teleErr.message}`);
          }
        } else {
          this.addLog('info', 'Telegram bot credentials not set. Notification skipped.');
        }

        return { isFirstRun: false, changesDetected: true, diff };
      } else {
        this.lastStatus = 'No Changes Detected';
        this.addLog('info', 'Checked Google Sheet - No changes detected.');
        return { isFirstRun: false, changesDetected: false, diff: null };
      }
    } catch (err) {
      this.lastStatus = `Error: ${err.message}`;
      this.addLog('error', `Sheet Check Failed: ${err.message}`);
      throw err;
    }
  }

  /**
   * Compute changes between oldSnapshot and newSnapshot
   */
  computeDiff(oldSnapshot, newSnapshot) {
    const oldRows = oldSnapshot.rows || [];
    const newRows = newSnapshot.rows || [];

    const addedRows = [];
    const modifiedRows = [];
    const removedRows = [];

    // Map old rows by index
    const oldMap = new Map();
    oldRows.forEach(r => oldMap.set(r.rowIndex, r));

    const newMap = new Map();
    newRows.forEach(r => newMap.set(r.rowIndex, r));

    // Check for added or modified rows in new rows
    newRows.forEach(newRow => {
      const oldRow = oldMap.get(newRow.rowIndex);
      if (!oldRow) {
        addedRows.push(newRow);
      } else {
        // Compare cell by cell
        const changes = [];
        const allKeys = new Set([...Object.keys(oldRow.data), ...Object.keys(newRow.data)]);

        allKeys.forEach(col => {
          const oldVal = oldRow.data[col] || '';
          const newVal = newRow.data[col] || '';
          if (oldVal !== newVal) {
            changes.push({
              column: col,
              oldValue: oldVal,
              newValue: newVal
            });
          }
        });

        if (changes.length > 0) {
          modifiedRows.push({
            rowIndex: newRow.rowIndex,
            changes,
            data: newRow.data
          });
        }
      }
    });

    // Check for removed rows
    oldRows.forEach(oldRow => {
      if (!newMap.has(oldRow.rowIndex)) {
        removedRows.push(oldRow);
      }
    });

    return { addedRows, modifiedRows, removedRows };
  }
}

module.exports = WatcherEngine;
