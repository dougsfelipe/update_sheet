/**
 * Google Apps Script Telegram Watcher
 * Paste this script directly inside Google Sheets:
 * Extensions > Apps Script > Replace Code.gs with this file.
 */

// ==================== CONFIGURATION ====================
const TELEGRAM_BOT_TOKEN = "YOUR_TELEGRAM_BOT_TOKEN_HERE";
const TELEGRAM_CHAT_ID = "YOUR_TELEGRAM_CHAT_ID_HERE";
// =======================================================

/**
 * 1. REAL-TIME EDIT TRIGGER (Fires on every cell edit)
 * To enable: In Apps Script, click Triggers (clock icon) > Add Trigger
 * Choose function: "onSheetEdit" -> Event source: "From spreadsheet" -> Event type: "On edit"
 */
function onSheetEdit(e) {
  if (!e || !e.range) return;

  const sheet = e.range.getSheet();
  const sheetName = sheet.getName();
  const row = e.range.getRow();
  const col = e.range.getColumn();
  const oldValue = e.oldValue !== undefined ? e.oldValue : "(Empty)";
  const newValue = e.value !== undefined ? e.value : "(Empty)";

  // Skip header row edits
  if (row === 1) return;

  const headerRow = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  const columnName = headerRow[col - 1] || `Column ${col}`;

  const message = 
    `📊 <b>Google Sheet Edit Alert!</b>\n\n` +
    `📑 <b>Sheet:</b> <code>${sheetName}</code>\n` +
    `📍 <b>Position:</b> Cell <code>${e.range.getA1Notation()}</code> (Row ${row}, Col ${col})\n` +
    `🏷️ <b>Column:</b> ${columnName}\n\n` +
    `✏️ <b>Change:</b>\n` +
    `<s>${escapeHtml(oldValue)}</s> ➔ <b>${escapeHtml(newValue)}</b>\n\n` +
    `🕒 <i>Time: ${new Date().toLocaleString()}</i>`;

  sendTelegramMessage(message);
}

/**
 * 2. PERIODIC 4-HOUR CHECK TRIGGER
 * To enable: In Apps Script, click Triggers (clock icon) > Add Trigger
 * Choose function: "checkEvery4Hours" -> Event source: "Time-driven" -> Hour timer: "Every 4 hours"
 */
function checkEvery4Hours() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
  const sheetName = sheet.getName();
  const data = sheet.getDataRange().getValues();
  
  if (data.length < 2) return; // Only header or empty
  
  const properties = PropertiesService.getScriptProperties();
  const previousSnapshotRaw = properties.getProperty('LAST_SNAPSHOT');
  const currentSnapshotRaw = JSON.stringify(data);
  
  if (!previousSnapshotRaw) {
    properties.setProperty('LAST_SNAPSHOT', currentSnapshotRaw);
    Logger.log("Baseline snapshot saved.");
    return;
  }
  
  const previousData = JSON.parse(previousSnapshotRaw);
  let changesCount = 0;
  let message = `📊 <b>Google Sheet 4-Hour Update Alert!</b>\n📑 <b>Sheet:</b> <code>${sheetName}</code>\n\n`;
  
  const headers = data[0];
  for (let r = 1; r < data.length; r++) {
    const prevRow = previousData[r] || [];
    const currRow = data[r] || [];
    
    for (let c = 0; c < headers.length; c++) {
      const oldVal = String(prevRow[c] || '');
      const newVal = String(currRow[c] || '');
      if (oldVal !== newVal) {
        changesCount++;
        message += `• <b>Row ${r + 1} (${headers[c]}):</b> <s>${escapeHtml(oldVal)}</s> ➔ <b>${escapeHtml(newVal)}</b>\n`;
      }
    }
  }
  
  if (changesCount > 0) {
    properties.setProperty('LAST_SNAPSHOT', currentSnapshotRaw);
    sendTelegramMessage(message);
  } else {
    Logger.log("No changes detected in 4-hour check.");
  }
}

/**
 * 3. TEST TELEGRAM CONNECTION
 * Run this function inside Apps Script to verify your token and chat ID.
 */
function testTelegram() {
  const message = 
    `📊 <b>Google Sheet Apps Script</b>\n` +
    `✅ <b>Connection Test Successful!</b>\n\n` +
    `Your Google Sheet script is connected to Telegram.`;

  sendTelegramMessage(message);
}

/**
 * Helper to post HTML message to Telegram API
 */
function sendTelegramMessage(htmlText) {
  if (TELEGRAM_BOT_TOKEN === "YOUR_TELEGRAM_BOT_TOKEN_HERE" || !TELEGRAM_BOT_TOKEN) {
    Logger.log("Please set your TELEGRAM_BOT_TOKEN in Code.gs");
    return;
  }

  const url = `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`;
  const payload = {
    chat_id: TELEGRAM_CHAT_ID,
    text: htmlText,
    parse_mode: 'HTML',
    disable_web_page_preview: true
  };

  const options = {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  };

  try {
    const response = UrlFetchApp.fetch(url, options);
    Logger.log("Response: " + response.getContentText());
  } catch (err) {
    Logger.log("Error sending Telegram message: " + err.toString());
  }
}

function escapeHtml(text) {
  if (!text) return '';
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
