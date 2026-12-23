# 即時航班的資料代理（Cloudflare Worker）

`/live/` 讀取 `https://airplane.sectools.tw/api/live`。GitHub Pages 沒有這個網址，要由 Cloudflare Worker 接上。
接上之前，頁面會顯示標明日期的示範快照（`live/demo.json`）。

## 設定步驟

1. Cloudflare 後台的 **Workers & Pages** 建立一支 Worker，名稱 `airplane-live`。按 **Edit code**，貼上 `live-proxy.js` 的內容後部署。
2. 在 Worker 的 **Settings → Variables and Secrets** 新增 `ADSB_KEY`，類型選 **Secret**，值是 adsb.lol 的金鑰。
   金鑰只放在這裡，不要寫進程式、網頁或 GitHub。
3. 在 **Settings → Domains & Routes** 新增 Route `airplane.sectools.tw/api/live*`，Zone 選 `sectools.tw`。
4. 打開 <https://airplane.sectools.tw/api/live>，看到 `"ac":[…]` 就完成。
5. 把 `scripts/build_pages.py` 的 `LIVE_READY` 改成 `True` 並執行 `sh scripts/bump-version.sh`，選單與網站地圖就會出現即時航班。

## 次數上限

| 金鑰 | 每日上限 | 預設快取 |
| --- | --- | --- |
| 沒有金鑰 | 500 次（依 IP，且與其他 Cloudflare 使用者共用，常會被拒絕） | 180 秒 |
| 免費金鑰 | 1,000 次 | 90 秒 |

快取由 Cloudflare 各資料中心分開保存，有人觀看時才會更新。單一資料中心全天最多約 960 次；台灣訪客可能分散到幾個資料中心，次數會跟著增加。
超過上限時，Worker 會依 adsb.lol 回覆的時間暫停讀取，先沿用 15 分鐘內的舊資料並標示延遲。
經常超量時，新增變數 `CACHE_SECONDS`，例如 `180`。

## 隱私與授權

- 機主申請隱藏身分（PIA）或不公開追蹤（LADD）的飛機，Worker 不會轉送。
- adsb.lol 的資料採 ODbL 1.0，頁面必須保留「航班資料 © adsb.lol 貢獻者（ODbL）」。
