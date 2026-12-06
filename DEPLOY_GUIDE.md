# 東京冬日手帖 · Firebase 實時同步 + Vercel 上線指南

呢份指南幫你喺 5–8 分鐘內免費啟動**二人實時同步（支援地鐵離線快取）**並放上網加落 iPhone／Android 主畫面。

---

## 第一步：建立免費 Firebase Firestore（約 3 分鐘）

1. 用你嘅 Google 帳號登入 [Firebase Console](https://console.firebase.google.com/) → 按 **Add project（新增專案）**（例如命名 `tokyo-winter-note`，Google Analytics 可關掉）。
2. 建立完成後，左側選單按 **Build → Firestore Database → Create database**：
   - 地區選 **asia-northeast1（東京）** 或 **asia-east2（香港）**，連線最快。
   - 先揀 **Start in test mode** 建立資料庫。
3. 切換到 Firestore 嘅 **Rules（規則）** 分頁，將專案內 `firestore.rules` 嘅內容貼入並按 **Publish**（只容許長度 ≥ 8 字元嘅隱藏房間代碼讀寫，其餘路徑一律封鎖）。
4. 去左上角齒輪 **Project Settings（專案設定）→ General → Your apps → 撳 `</>` (Web)** 註冊一個網頁 App（例如 `tokyo-note-web`），複製畫面入面嘅 `firebaseConfig` 物件（包含 `apiKey`、`authDomain`、`projectId`、`appId`）。

> **即時本機測試方法**：喺 App 右上角撳「本地儲存」→「貼上 Firebase 網頁設定」→ 直接將成段 `const firebaseConfig = { ... };` 貼入儲存，即刻變「雲端同步」！

---

## 第二步：免費部署到 Vercel（約 3 分鐘）

### 方法 A：經 GitHub 自動部署（推薦）
1. 將 `tokyo-trip` 資料夾 push 上你嘅 GitHub 私人 repo。
2. 登入 [vercel.com](https://vercel.com/) → **Add New Project** → 揀返該 repo（如果係放喺子資料夾，喺 **Root Directory** 揀 `tokyo-trip`）。
3. 展開 **Environment Variables**，將第一步嘅資料逐個貼入（參考 `.env.example`）：
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_STORAGE_BUCKET`
   - `VITE_FIREBASE_MESSAGING_SENDER_ID`
   - `VITE_FIREBASE_APP_ID`
   - `VITE_DEFAULT_TRIP_ROOM`（建議設一條 8 位以上獨特房號，例如 `tokyo-2026-ziyan-1211`）
4. 按 **Deploy**，1 分鐘後就會拎到 `https://xxxx.vercel.app` 專屬網址！

### 方法 B：用指令一鍵部署
```bash
cd "/Users/yatc/Downloads/finance-hub/tokyo-trip"
npx vercel
```

---

## 第三步：手機加入主畫面 & 傳俾旅伴

1. 用 Safari（iPhone）或 Chrome（Android）打開你條含房號嘅專屬網址：
   `https://你的網址.vercel.app/?trip=tokyo-2026-ziyan-1211`
2. **iPhone**：撳底部「分享」圖示 → **加入主畫面（Add to Home Screen）** → 之後會似原生 App 滿版開啟，喺地鐵無訊號都睇到行程同記到數。
3. 喺 App 右上角撳「雲端同步」→ **複製專屬連結俾旅伴**，WhatsApp 傳俾梓茵；佢開完之後揀自己身份「梓茵」，之後兩部手機改行程、投美食、記公數、剔手信都會即時同步！
