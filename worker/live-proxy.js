// 資安航空・台灣上空即時航班：adsb.lol 代理（Cloudflare Worker）
//
// adsb.lol 不回 CORS 標頭，瀏覽器不能直接讀取，而且每天有次數上限。
// 這支 Worker 代為讀取並快取，頁面只會連到同網域的 /api/live。
//
// 設定（Workers → 這支 Worker → Settings → Variables and Secrets）：
//   ADSB_KEY       （Secret，必要）adsb.lol 金鑰。沒有金鑰時依 IP 計次，Cloudflare 的對外 IP 由多人共用，常會直接回 429
//   CACHE_SECONDS  （選填）預設有金鑰 90 秒、沒有金鑰 180 秒
//
// 資料授權：ODbL 1.0，頁面必須標示「© adsb.lol 貢獻者（ODbL）」。

const UPSTREAM = 'https://api.adsb.lol/v2/lat/23.7/lon/121.0/dist/250';   // 台灣為中心，半徑 250 浬
const KEEP = ['hex', 'flight', 'r', 't', 'alt_baro', 'alt_geom', 'gs', 'track', 'baro_rate', 'geom_rate', 'squawk', 'category', 'lat', 'lon', 'seen_pos'];
const HIDDEN = 4 | 8;             // dbFlags：機主申請隱藏身分（PIA）或不公開追蹤（LADD），不轉送
const LAST_GOOD = 900;            // 上游失敗時，最多沿用 15 分鐘內的舊資料

const json = (body, seconds, status = 200) => new Response(body, {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': `public, max-age=${seconds}` },
});

export default {
  async fetch(request, env, ctx) {
    if (request.method !== 'GET') return new Response('method not allowed', { status: 405, headers: { allow: 'GET' } });

    const ttl = Math.max(30, Number(env.CACHE_SECONDS) || (env.ADSB_KEY ? 90 : 180));
    const cache = caches.default, { origin } = new URL(request.url);
    const current = new Request(`${origin}/api/live/cache/current`), last = new Request(`${origin}/api/live/cache/last`);
    let res = await cache.match(current);

    if (!res) {
      const headers = { 'user-agent': 'live-map-proxy/1.0', accept: 'application/json' };
      if (env.ADSB_KEY) headers['x-api-key'] = env.ADSB_KEY;
      let hold = 30;
      try {
        const up = await fetch(UPSTREAM, { headers, signal: AbortSignal.timeout(10000) });
        if (!up.ok) {
          hold = Math.min(600, Math.max(30, Number(up.headers.get('retry-after')) || 60));
          throw new Error(`upstream ${up.status}`);
        }
        const d = await up.json();
        const ac = (d.ac || [])
          .filter((a) => typeof a.lat === 'number' && typeof a.lon === 'number' && !(a.dbFlags & HIDDEN))
          .map((a) => Object.fromEntries(KEEP.filter((k) => a[k] !== undefined).map((k) => [k, a[k]])));
        const body = JSON.stringify({ now: d.now || Date.now(), ttl, source: 'adsb.lol (ODbL 1.0)', ac });
        res = json(body, ttl);
        ctx.waitUntil(cache.put(last, json(body, LAST_GOOD)));
      } catch (e) {
        // 失敗或超過次數：沿用舊資料並標明延遲，暫停一段時間再試
        const old = await cache.match(last);
        res = old
          ? json(JSON.stringify({ ...(await old.json()), ttl: hold, stale: true }), hold)
          : json(JSON.stringify({ now: Date.now(), ttl: hold, ac: [], error: String(e.message || e) }), hold, 503);
      }
      ctx.waitUntil(cache.put(current, res.clone()));
    }

    const out = new Response(res.body, res);
    out.headers.set('cache-control', 'public, max-age=10');
    return out;
  },
};
