# 即時航班地圖的資料代理（Cloudflare Worker）

`/live/` 頁面會去抓 `https://airplane.sectools.tw/api/live`。GitHub Pages 本身沒有這個網址，
要靠 Cloudflare Worker 接上去。沒接之前，頁面會自動改用 `live/demo.json` 的示範快照。

## 設定步驟（約 5 分鐘）

1. 到 https://www.adsb.lol/mmb 申請免費金鑰（每天 1,000 次）。
2. Cloudflare 後台 → **Workers & Pages** → **Create** → **Create Worker**，名稱例如 `airplane-live`，
   建立後按 **Edit code**，把 `live-proxy.js` 全部貼上，**Deploy**。
3. 這支 Worker → **Settings** → **Variables and Secrets**：
   - `ADSB_KEY`（類型選 **Secret**）：第 1 步拿到的金鑰
   - `CACHE_SECONDS`（選填）：預設 90；沒有金鑰時請設 180
4. 這支 Worker → **Settings** → **Domains & Routes** → **Add** → **Route**：
   - Route：`airplane.sectools.tw/api/live*`
   - Zone：`sectools.tw`
5. 打開 https://airplane.sectools.tw/api/live ，看到 JSON 就完成；
   https://airplane.sectools.tw/live/ 下方會從「示範資料」變成「即時」。

## 次數怎麼算

不管多少人在看，Worker 每 `CACHE_SECONDS` 秒最多向 adsb.lol 抓一次（90 秒 ≈ 每天 960 次），
飛機在兩次更新之間由頁面依速度與航向推算移動。

## 授權

adsb.lol 資料採 ODbL 1.0：頁面上必須保留「航班資料 © adsb.lol 貢獻者（ODbL）」的標示（地圖右下角）。
