# 飛向日本｜資安航空

瀏覽器 3D 飛行遊戲（Three.js）。所有航班皆為虛構，僅供遊戲模擬。從桃園出發，飛往東京成田、大阪關西或沖繩那霸。

[線上遊玩](https://airplane.sectools.tw/) · [操作說明](guide/index.html) · [機隊圖鑑](fleet/index.html) · [插畫素材與提示詞](assets/art/README.md)

## 選擇航班

在[中文首頁](https://airplane.sectools.tw/)或[英文大廳](https://airplane.sectools.tw/en/)切換目的地，插畫與登機證會一起更新。點「3D 停機坪」可預覽機型和塗裝。飛行中的介面、字幕與結算會跟著頁面語言顯示；文案集中在 `js/terminal-text.js`，存檔一律以中文原名為鍵，兩種語言共用同一份紀錄。標準塗裝為深綠色，已儲存的塗裝會保留。從「機庫與扭蛋」可隨時切換標準塗裝，不影響八款收藏塗裝的抽取機率。

## 輕鬆飛行與自動觀光

- 輕鬆飛行會協助起降。拖曳或用方向鍵控制方向，爬升和進場各有 8 個圓環。
- 自動觀光從跑道出發，自動穿環、觀景、落地。按 O 切換，穿環時也可直接操控接手。自動穿環或使用跳關選單時可賺金幣，不更新最佳成績。
- 療癒飛行會隱藏介面，自動運鏡與拍照。輕觸畫面或按 I 恢復介面，按 O 關閉自動穿環。
- 巡航時主線觀景三站，支線四站，每站 14 秒。按 C 切換視角，地標跟拍時按 F 拍照，每站可得 100 分，在金色區域拍照可得 300 分。
- 在「航線任務」選行程。爬升時在雨中平穩穿過第 4 環可得 250 分，全程各站拍照可得 300 分，進場最後三環有兩次以 10° 內的坡度通過可得 250 分。
- 今日挑戰依台灣日期指定航線、時段、天氣和 A320 機型。

## 即時航班

[/live/](https://airplane.sectools.tw/live/) 顯示台灣上空的飛機，資料來自 [adsb.lol](https://www.adsb.lol/)（ODbL 1.0），經 Cloudflare Worker 代理。設定步驟見 [worker/README.md](worker/README.md)。連不上代理時，頁面會顯示標明日期的示範快照。要暫時收起選單與網站地圖的入口，把 `scripts/build_pages.py` 的 `LIVE_READY` 改成 `False`。

- `scripts/build_live.py` 產生中英文頁面，`js/live.js` 負責地圖、起降看板、排行與航班卡，樣式在 `assets/live.css`。
- `js/flights.js` 是共用資料層：取資料、判斷起降狀態、推估起降方向與抵達時間。地圖和機場看板都用它，改判斷規則只要改這裡。
- [/airport/](https://airplane.sectools.tw/airport/) 是桃園、松山、高雄、台中的起降看板，由 `scripts/build_airports.py` 產生，程式在 `js/airport.js`，樣式在 `assets/airport.css`。改了插圖後用 `python3 -I scripts/og_fleet.py airport/taoyuan` 重拍分享圖。
- 起降狀態由位置、航向與升降率推估，不是機場公告的時刻。
- 底圖為 OpenFreeMap，載入後改成本站配色。地圖程式庫為 MapLibre GL JS 4.7.1（BSD-3-Clause），以 SRI 驗證內容。

## 冬季與聖誕夜航

天氣可選「下雪」，三條航線和專業模式都適用。積雪由 `js/snow.js` 的共用覆雪量控制，只改材質著色，不增加模型。

聖誕夜航固定飛東京主線，介紹頁在 [/winter/](https://airplane.sectools.tw/winter/)。首頁入口每年 12/1 至 1/10 出現（台灣時間，`js/progress.js` 的 `inSeason`），其他時間可從介紹頁或 `/?event=winter` 進入。雪橇、馴鹿、禮物和聖誕樹在 `js/winter.js` 以程式建模。爬升時連續穿過 3 環可追上雪橇，任務 250 分，並取代雨天任務。第一次完成航班會取得「聖誕紅」塗裝，不進扭蛋池，也不計入八款收藏。追上雪橇時播放的〈Jingle Bells〉旋律為 1857 年作品，屬公有領域。

## 旅行護照

飛抵目的地即可蓋章，里程可升六級。使用跳關選單後不累計，正常自動飛行仍有里程。舊存檔每個已到訪城市補登一次首航。

| 累計里程 | 目的地 | 觀景支線 | 新增景點 |
| --- | --- | --- | --- |
| 650 km | 沖繩 | 東北角追日 | 龜山島 |
| 1,700 km | 大阪 | 神戶港夜航 | 神戶港 |
| 3,500 km | 東京 | 隅田川花見 | 隅田川櫻堤 |

遊戲進度存在 localStorage。攝影圖鑑使用 IndexedDB，保留每個景點最近一張相片，合計最多十張。清除網站資料會移除所有收藏，可從圖鑑或結算頁下載。瀏覽器停用儲存功能時請先在結算頁下載。

## 機隊圖鑑

[/fleet/](https://airplane.sectools.tw/fleet/) 介紹 14 種飛機，每架一頁，有辨認重點、真機照片、尺寸藍圖、從桃園出發的航程與台灣營運現況。英文版在 [/en/fleet/](https://airplane.sectools.tw/en/fleet/)，兩種語言由同一套版型產生。A320neo、777-300ER 和 G650 的頁面可直接帶著機型進入遊戲（`/?plane=narrow`、`wide`、`biz`）。

規格與中文文案在 `scripts/fleet_data.py`，英文文案在 `scripts/fleet_en.py`，插圖由 `scripts/fleet_geo.py` 的實際尺寸繪製。執行 `python3 -I scripts/build_pages.py` 會一併產生；改了插圖後再跑 `python3 -I scripts/og_fleet.py` 更新中英文的社群分享圖。

真機照片取自 Wikimedia Commons，只收允許商用的授權（CC0、CC BY、CC BY-SA）。作者、出處與授權記在 `scripts/fleet_photos.py`，並標示在每張照片下方。照片維持各自的授權。

## 專業模式特色

- 真實比例地理：臺灣、琉球、九州、四國、本州（含富士山、玉山等山脈），約 1,180 NM 航程
- 簡化物理飛行模型（升力／阻力／推力／失速、地面滾行、襟翼、起落架、減速板）
- 類 Airbus 線傳飛控：放開搖桿時保持航跡與坡度
- 自動駕駛：HDG / NAV（沿航路）/ ALT / 自動油門（含 M0.80 限制）
- ILS 34L 進場：LOC、G/S 截獲、自動拉平與自動降落
- PFD（姿態儀、速度帶、高度帶、升降速度、羅盤、ILS 偏差）、航圖、FMA
- 5 種視角，包括追蹤、駕駛艙、自由環繞、塔台與機翼
- 時間加速最高 x64（3000 ft 以下限制 x4）
- 落地評分（接地垂直速度）、各種墜機判定

## 專業模式操作

| 功能 | 按鍵 |
| --- | --- |
| 俯仰（推／拉） | `W` `S` / `↑` `↓` |
| 滾轉 | `A` `D` / `←` `→` |
| 方向舵／前輪轉向 | `Q` `E` |
| 油門 + / − | `R` `F`（或 Shift / Ctrl） |
| 襟翼 收 / 放 | `Z` `X` |
| 起落架 | `G` |
| 煞車（按住 / 切換） | `Space` / `B` |
| 減速板 | `H` |
| 自動駕駛 / 自動油門 | `K` / `U` |
| 航路導航 / ILS 進場待命 | `N` / `L` |
| 時間加速 + / − | `T` / `Y` |
| 切換視角 / 地圖縮放 | `C` / `M` |
| 暫停 | `P` / `Esc` |

## 專業模式東京線操作範例

1. 按住 `R` 油門 100%，約 150 kt 時按住 `S` 抬頭至 10°。
2. 離地後 `G` 收起落架、`Z` 收襟翼。
3. 400 ft 以上按 `K` `U` `N`：自動駕駛會沿航路爬升到 FL350。
4. 巡航中 `T` 加速時間。到房總半島 (BOSO) 前把 ALT 設 3000、SPD 設 180。
5. 按 `L` 待命進場，放襟翼與起落架，飛機會截獲 ILS 並自動降落；落地後停在跑道上即完成。

## 本機執行

網站為靜態檔案，在專案目錄啟動 HTTP 伺服器。

```bash
python3 -m http.server 8000
```

然後開啟 [本機預覽](http://localhost:8000/)。首頁的 3D 停機坪與遊戲共用 Three.js 場景。

大廳、導覽與說明頁共用 `scripts/build_pages.py` 裡的範本。執行 `python3 -I scripts/build_pages.py` 會更新首頁標記區塊，並從中文版產生英文頁、各說明頁與網站地圖。更新遊戲模組後，執行 `sh scripts/bump-version.sh` 同步靜態與動態匯入的版本戳記並重新產生頁面。

執行 `node --test scripts/journeys.test.mjs` 可檢查主支線景點、沿途光影、升級門檻與舊存檔轉換，無需安裝額外套件。

> 地形採 USGS、NOAA 高程資料及 NASA Blue Marble 影像。城市與地標為遊戲繪製，僅供娛樂，不可用於真實飛航。
