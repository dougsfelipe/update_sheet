const axios = require('axios');

/**
 * Service to handle interaction with Telegram Bot API
 */
class TelegramService {
  constructor(botToken, chatId) {
    this.botToken = botToken;
    this.chatId = chatId;
  }

  updateCredentials(botToken, chatId) {
    this.botToken = botToken;
    this.chatId = chatId;
  }

  get isConfigured() {
    return Boolean(this.botToken && this.chatId);
  }

  /**
   * Send raw HTML message to Telegram
   */
  async sendMessage(htmlContent) {
    if (!this.isConfigured) {
      throw new Error('Telegram Bot Token or Chat ID is not configured.');
    }

    const url = `https://api.telegram.org/bot${this.botToken}/sendMessage`;
    
    try {
      const response = await axios.post(url, {
        chat_id: this.chatId,
        text: htmlContent,
        parse_mode: 'HTML',
        disable_web_page_preview: true
      }, { timeout: 10000 });

      return response.data;
    } catch (err) {
      const errorMsg = err.response?.data?.description || err.message;
      throw new Error(`Telegram API Error: ${errorMsg}`);
    }
  }

  /**
   * Send test notification to verify credentials
   */
  async sendTestMessage() {
    const message = `
📊 <b>Google Sheet Telegram Watcher</b>
✅ <b>Connection Test Successful!</b>

Your Telegram Bot is properly configured to receive Google Sheet updates.
<i>Time: ${new Date().toLocaleString()}</i>
    `.trim();

    return this.sendMessage(message);
  }

  /**
   * Send formatted Google Sheet change alert
   */
  async sendChangeNotification(sheetName, diff) {
    const timeStr = new Date().toLocaleString();
    let message = `📊 <b>Google Sheet Updated!</b>\n`;
    message += `📑 <b>Sheet:</b> <code>${escapeHtml(sheetName || 'Sheet1')}</code>\n`;
    message += `🕒 <b>Time:</b> ${timeStr}\n\n`;

    // 1. Added Rows
    if (diff.addedRows && diff.addedRows.length > 0) {
      message += `🟢 <b>${diff.addedRows.length} New Row(s) Added:</b>\n`;
      diff.addedRows.forEach((row, idx) => {
        if (idx < 5) {
          const content = Object.entries(row.data)
            .filter(([_, v]) => String(v).trim() !== '')
            .map(([k, v]) => `• <b>${escapeHtml(k)}:</b> ${escapeHtml(String(v))}`)
            .join('\n');
          message += `<b>Row ${row.rowIndex}:</b>\n${content || '<i>(Empty row)</i>'}\n\n`;
        }
      });
      if (diff.addedRows.length > 5) {
        message += `<i>...and ${diff.addedRows.length - 5} more new rows.</i>\n\n`;
      }
    }

    // 2. Modified Cells/Rows
    if (diff.modifiedRows && diff.modifiedRows.length > 0) {
      message += `✏️ <b>${diff.modifiedRows.length} Row(s) Modified:</b>\n`;
      diff.modifiedRows.forEach((mod, idx) => {
        if (idx < 5) {
          message += `<b>Row ${mod.rowIndex}:</b>\n`;
          mod.changes.forEach(c => {
            message += `• <b>${escapeHtml(c.column)}:</b> <s>${escapeHtml(String(c.oldValue))}</s> ➔ <b>${escapeHtml(String(c.newValue))}</b>\n`;
          });
          message += `\n`;
        }
      });
      if (diff.modifiedRows.length > 5) {
        message += `<i>...and ${diff.modifiedRows.length - 5} more modified rows.</i>\n\n`;
      }
    }

    // 3. Removed Rows
    if (diff.removedRows && diff.removedRows.length > 0) {
      message += `🔴 <b>${diff.removedRows.length} Row(s) Removed:</b>\n`;
      diff.removedRows.forEach((row, idx) => {
        if (idx < 5) {
          message += `• <b>Row ${row.rowIndex} removed</b>\n`;
        }
      });
      if (diff.removedRows.length > 5) {
        message += `<i>...and ${diff.removedRows.length - 5} more removed rows.</i>\n\n`;
      }
    }

    return this.sendMessage(message.trim());
  }
}

function escapeHtml(text) {
  if (!text) return '';
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

module.exports = TelegramService;
