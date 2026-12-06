# 東京手帖（Tokyo Travel Note）設計系統

## 視覺世界（Visual World）
以日系城市生活雜誌（*&Premium*、*POPEYE*、*Casa BRUTUS* 冬季東京特輯）為美學根基，結合移動端旅遊實戰（Operate Mode）嘅高可讀性與單手操作效率：
- **暖白和紙底色**（`#F6F3EC`）配合**墨黑字體**（`#1B1917`），戶外日光下亦清晰不刺眼，同時呼應日系印刷雜誌手感。
- **朱紅印章強調色**（`#C43E26`）只用於核心互動、目前所在分頁、重點時間標記；**藍染靛藍**（`#1F3E58`）負責鐵道交通與天氣訊號；**松綠**（`#285943`）表示已確認或已同步狀態。
- **極細格線與雙線頁眉**（1px `#D8D0C1` 格線＋2px 墨黑頁眉線），以印刷版面結構取代雜亂浮動陰影與巢狀卡片。

## 字體系統（Typography）
- **標題／雜誌刊頭（Editorial Serif）**：`Shippori Mincho`, `Noto Serif TC`, serif
- **正文與介面（UI Sans）**：`Noto Sans TC`, `Hiragino Sans`, `PingFang HK`, sans-serif
- **時間、車次、金額（Tabular Mono）**：`DM Mono`, monospace（全面啟用 `tabular-nums`）

## 介面原則
1. **Mobile-first PWA**：手機滿版、桌面置中於 `480px` 雜誌閱讀欄，支援 `viewport-fit=cover` 與底部安全區（`env(safe-area-inset-bottom)`）。
2. **單一視覺層次**：每個區塊用橫向分隔線或輕暖底區分，不使用巢狀卡片。
3. **一致線條圖示**：全面使用 `lucide-react`（統一 `strokeWidth={1.75}`），絕不用 Emoji 替代功能圖示。
4. **語氣與語言**：全介面採用自然香港繁體中文／廣東話提示語，輔以精簡日文／英文地名與站名（方便對照當地車站與向店員出示）。
