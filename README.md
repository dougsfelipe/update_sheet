# 📊 Google Sheet Telegram Watcher

An automated, real-time Google Sheet monitoring application that detects row and cell updates, additions, or deletions and dispatches formatted notifications to your Telegram chat or channel.

Includes a **Node.js service with diff engine**, a **sleek dark-mode Web Control Dashboard**, and a **standalone Google Apps Script** for native spreadsheet triggers!

---

## 🌟 Key Features

- **🔍 Smart Diff Engine**: Detects newly added rows, modified cell values (`old value ➔ new value`), and deleted rows.
- **📱 Telegram Integration**: Rich HTML-formatted alerts sent instantly to your personal chat, group, or channel.
- **🖥️ Web Control Dashboard**: User-friendly control panel to manage settings, set polling intervals, send test messages, and inspect live activity logs.
- **⏱️ Configurable Polling**: Set background checking frequency (e.g. every 1 min, 5 mins, 10 mins).
- **⚡ Google Apps Script Option**: Standalone script included (`apps-script/code.gs`) for zero-server, native `onEdit` execution inside Google Sheets.

---

## 🚀 Quick Start Guide

### Step 1: Create your Telegram Bot & Get Chat ID

1. Open Telegram and search for [@BotFather](https://t.me/BotFather).
2. Send the command `/newbot` and follow the prompts to name your bot.
3. Copy the **HTTP API Bot Token** (looks like `7123456789:AAFg...`).
4. Start a conversation with your new bot or add it to your Telegram channel/group.
5. To find your **Chat ID**:
   - Open Telegram and search for [@userinfobot](https://t.me/userinfobot).
   - Send any message to get your numeric ID (e.g. `123456789`).
   - If using a **Channel**, the ID usually starts with `-100...` (e.g. `-1001987654321`). Make sure your bot is added as an **Admin** in the channel.

---

### Step 2: Make your Google Sheet Accessible

1. Open your Google Sheet.
2. Click **Share** (top right corner).
3. Under *General Access*, change access to **"Anyone with the link can view"**.
4. Copy the Google Sheet URL from your browser address bar.

---

### Step 3: Run the Watcher Application

1. Install dependencies:
   ```bash
   npm install
   ```

2. Start the server:
   ```bash
   npm start
   ```

3. Open your browser and go to:
   ```
   http://localhost:3000
   ```

4. Enter your **Telegram Bot Token**, **Chat ID**, and **Google Sheet URL** in the Web Dashboard, then click **Save Settings**!

5. Click **"Send Test Telegram"** to verify your setup, or click **"Check Google Sheet Now"** to run an immediate check.

---

## ⚡ Alternative: Google Apps Script (Zero Hosting Required)

If you prefer to run the monitoring natively inside Google Sheets without running a local server:

1. Open your Google Sheet.
2. Click **Extensions > Apps Script** in the top menu.
3. Copy the content of [`apps-script/code.gs`](file:///c:/Users/dougl/OneDrive/Área%20de%20Trabalho/Update/STM/apps-script/code.gs) into the editor.
4. Replace `YOUR_TELEGRAM_BOT_TOKEN_HERE` and `YOUR_TELEGRAM_CHAT_ID_HERE` with your credentials.
5. Click **Save** (floppy disk icon).
6. To enable real-time notifications on every edit:
   - Click **Triggers** (clock icon on the left sidebar) > **Add Trigger**.
   - Select function: `onSheetEdit`.
   - Event source: `From spreadsheet`.
   - Event type: `On edit`.
   - Click **Save**.

---

## 🛠️ Project Architecture

```
STM/
├── apps-script/
│   └── code.gs          # Native Google Apps Script trigger file
├── public/
│   ├── index.html       # Web Dashboard HTML interface
│   ├── styles.css       # Dark mode CSS with glassmorphism & animations
│   └── app.js           # Client-side REST API integration
├── src/
│   ├── services/
│   │   ├── googleSheets.js  # CSV & Sheets API fetcher & matrix parser
│   │   ├── telegram.js      # Telegram Bot API message formatter
│   │   └── watcher.js       # Snapshot storage & Diff Engine comparison
│   └── server.js        # Express API & node-cron scheduler orchestrator
├── .env.example         # Environment configuration sample
├── package.json         # Dependencies & npm scripts
└── README.md            # Setup guide & documentation
```

---

## 📜 License

MIT License
