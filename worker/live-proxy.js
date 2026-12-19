// 資安航空・台灣上空即時航班：adsb.lol 代理（Cloudflare Worker）
//
// 為什麼需要：adsb.lol 的 API 不回 CORS 標頭，瀏覽器不能直接抓；而且有每日次數上限。
// 這支 Worker 統一去抓一次、快取 CACHE_SECONDS 秒，所有訪客共用同一份資料。
//
// 設定（Cloudflare 後台 → Workers → 這支 Worker → Settings → Variables）：
//   ADSB_KEY       （Secret，選填）adsb.lol 的免費金鑰，https://www.adsb.lol/mmb 申請
//   CACHE_SECONDS  （選填）預設 90。免費金鑰每天 1000 次 → 90 秒約 960 次；沒有金鑰（每天 500 次）請設 180
//
// 資料授權：adsb.lol 開放資料，ODbL 1.0。頁面上必須標示「© adsb.lol 貢獻者（ODbL）」。

const UPSTREAM = 'https://api.adsb.lol/v2/lat/23.7/lon/121.0/dist/250';   // 以台灣為中心 250 浬
const ALLOW = [/^https:\/\/airplane\.sectools\.tw$/, /^https:\/\/stwater20\.github\.io$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];
// 只轉送畫面用得到的欄位，回應更小、也不重新散布整份原始資料
const KEEP = ['hex', 'flight', 'r', 't', 'alt_baro', 'alt_geom', 'gs', 'track', 'baro_rate', 'geom_rate', 'squawk', 'emergency', 'category', 'lat', 'lon', 'seen_pos'];

function cors(origin) {
  const ok = origin && ALLOW.some((re) => re.test(origin));
  return {
    'access-control-allow-origin': ok ? origin : 'https://airplane.sectools.tw',
    'access-control-allow-methods': 'GET, OPTIONS',
    vary: 'Origin',
  };
}

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get('origin');
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors(origin) });
    if (request.method !== 'GET') return new Response('method not allowed', { status: 405 });

    const ttl = Math.max(30, Number(env.CACHE_SECONDS) || 90);
    const cache = caches.default;
    const key = new Request('https://cache.internal/taiwan-v1');
    let res = await cache.match(key);

    if (!res) {
      const headers = { 'user-agent': 'sectools-airlines-live/1.0', accept: 'application/json' };
      if (env.ADSB_KEY) headers['x-api-key'] = env.ADSB_KEY;
      let body, status = 200;
      try {
        const up = await fetch(UPSTREAM, { headers });
        if (!up.ok) throw new Error(`upstream ${up.status}`);
        const d = await up.json();
        const ac = (d.ac || [])
          .filter((a) => typeof a.lat === 'number' && typeof a.lon === 'number')
          .map((a) => Object.fromEntries(KEEP.filter((k) => a[k] !== undefined).map((k) => [k, a[k]])));
        body = JSON.stringify({ now: d.now || Date.now(), ttl, ac, source: 'adsb.lol (ODbL 1.0)' });
      } catch (e) {
        // 上游失敗或超量：短暫快取錯誤，避免一直重打
        body = JSON.stringify({ now: Date.now(), ttl: 30, ac: [], error: String(e.message || e) });
        status = 503;
      }
      res = new Response(body, {
        status,
        headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': `public, max-age=${status === 200 ? ttl : 30}` },
      });
      ctx.waitUntil(cache.put(key, res.clone()));
    }

    const out = new Response(res.body, res);
    for (const [k, v] of Object.entries(cors(origin))) out.headers.set(k, v);
    out.headers.set('cache-control', 'public, max-age=15');
    return out;
  },
};
