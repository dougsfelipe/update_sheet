# 🌐 24/7 Cloud Deployment Guide

To keep your Google Sheet Telegram Watcher running 24/7 **without keeping your personal computer turned on**, you have two options:

---

## 🏆 Option 1: Google Apps Script (100% Free & Zero Server Setup)
*Best for: Zero costs, zero maintenance, official Google infrastructure.*

Since Google Apps Script runs directly inside Google's cloud servers, it requires **no local machine running** and **no hosting service**.

### Steps to Deploy:
1. Open your Google Sheet in your browser.
2. Click **Extensions > Apps Script** in the top bar.
3. Delete any default code and paste the code from [`apps-script/code.gs`](file:///c:/Users/dougl/OneDrive/Área%20de%20Trabalho/Update/STM/apps-script/code.gs).
4. Replace `YOUR_TELEGRAM_BOT_TOKEN_HERE` and `YOUR_TELEGRAM_CHAT_ID_HERE` with your credentials at the top of the file.
5. Click **Save** (floppy disk icon).
6. **Set up the 4-Hour Automatic Trigger**:
   - On the left sidebar, click **Triggers** (the clock ⏰ icon).
   - Click **+ Add Trigger** (bottom right).
   - Choose function to run: `checkEvery4Hours`.
   - Select event source: **Time-driven**.
   - Select type of time based trigger: **Hour timer**.
   - Select hour interval: **Every 4 hours**.
   - Click **Save**.

*Done! Google will now check your sheet every 4 hours automatically and alert your Telegram.*

---

## ☁️ Option 2: Deploy Node.js Watcher to Render.com (Free Cloud Server)
*Best for: Running your Web Control Dashboard in the cloud.*

[Render.com](https://render.com) offers free web hosting for Node.js applications.

### Steps to Deploy on Render:
1. Create a free account at [render.com](https://render.com).
2. Upload this project folder (`STM`) to your [GitHub](https://github.com) account as a repository.
3. On Render Dashboard, click **New +** > **Web Service**.
4. Connect your GitHub repository.
5. Set the settings:
   - **Environment**: `Node`
   - **Build Command**: `npm install`
   - **Start Command**: `node src/server.js`
6. Under **Environment Variables**, add:
   - `TELEGRAM_BOT_TOKEN` = `your_bot_token`
   - `TELEGRAM_CHAT_ID` = `your_chat_id`
   - `GOOGLE_SHEET_URL` = `your_google_sheet_url`
   - `INTERVAL_MINUTES` = `240` *(Every 4 hours)*
7. Click **Create Web Service**.

*Once deployed, Render will host your Node.js application 24/7 on a cloud URL (e.g., `https://your-app.onrender.com`).*

---

## 🛈 Summary Comparison

| Feature | Google Apps Script (GAS) | Render / Railway / Koyeb |
| :--- | :--- | :--- |
| **Server Required?** | ❌ No (Google Cloud) | ☁️ Yes (Free Cloud VM) |
| **Cost** | 🆓 100% Free | 🆓 Free Tier Available |
| **Setup Time** | ⚡ 2 Minutes | ⏱️ 5-10 Minutes |
| **Dashboard UI** | ❌ None (Runs in background) | ✅ Web Dashboard Interface |
| **4-Hour Check** | ✅ Built-in Time Trigger | ✅ Built-in Cron Scheduler |
