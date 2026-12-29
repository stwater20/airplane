// 地理資料：經緯度 ↔ 世界座標（公尺），海岸線、機場、航路點
// 世界座標：x = 東，z = -北，y = 高度

export const LAT0 = 30.0;
export const LON0 = 130.0;
const M_PER_DEG_LAT = 110540;
const M_PER_DEG_LON = 111320 * Math.cos(LAT0 * Math.PI / 180);

export function toWorld(lon, lat) {
  return { x: (lon - LON0) * M_PER_DEG_LON, z: -(lat - LAT0) * M_PER_DEG_LAT };
}
export function toLonLat(x, z) {
  return { lon: x / M_PER_DEG_LON + LON0, lat: -z / M_PER_DEG_LAT + LAT0 };
}

// 粗略海岸線 [lon, lat]
export const COASTLINES = {
  taiwan: [
    [121.92, 25.30], [121.55, 25.30], [121.00, 25.10], [120.75, 24.70], [120.45, 24.20],
    [120.20, 23.60], [120.10, 23.00], [120.30, 22.50], [120.70, 21.90], [120.88, 22.30],
    [121.20, 22.80], [121.45, 23.30], [121.60, 23.90], [121.85, 24.55], [122.00, 25.00],
  ],
  china: [
    [114.0, 22.0], [116.0, 22.7], [117.5, 23.6], [118.6, 24.5], [119.5, 25.4], [119.7, 26.4],
    [120.6, 27.4], [121.6, 28.5], [122.0, 29.9], [121.0, 30.6], [121.9, 31.3], [120.9, 32.6],
    [120.3, 34.3], [119.2, 35.0], [120.5, 36.2], [122.5, 37.4], [121.0, 37.8], [118.0, 38.5],
    [114.0, 40.0],
  ],
  korea: [
    [126.3, 34.4], [126.5, 35.6], [126.1, 36.8], [126.6, 37.7], [125.5, 38.5], [125.0, 40.0],
    [129.0, 41.0], [128.4, 38.6], [129.4, 37.0], [129.5, 35.6], [129.0, 35.1], [127.5, 34.6],
  ],
  kyushu: [
    [129.60, 33.40], [130.40, 33.90], [131.00, 33.90], [131.60, 33.60], [131.90, 32.80],
    [131.50, 31.60], [131.10, 31.20], [130.70, 31.00], [130.20, 31.30], [130.10, 32.00],
    [130.20, 32.60], [129.80, 32.70], [129.60, 33.20],
  ],
  shikoku: [
    [132.00, 33.90], [132.60, 34.20], [133.50, 34.30], [134.60, 34.20], [134.70, 33.80],
    [134.20, 33.30], [133.60, 33.50], [133.00, 32.75], [132.50, 32.90], [132.00, 33.30],
  ],
  honshu: [
    [130.90, 34.00], [131.80, 34.00], [132.50, 34.30], [133.50, 34.60], [134.70, 34.70],
    [135.20, 34.60], [135.10, 34.30], [135.40, 33.70], [135.80, 33.45], [136.30, 33.90],
    [136.90, 34.30], [136.85, 34.70], [137.30, 34.60], [138.20, 34.60], [138.85, 34.60],
    [139.10, 35.10], [139.65, 35.15], [139.65, 35.45], [139.80, 35.65], [140.05, 35.60],
    [139.85, 35.00], [139.85, 34.90], [140.40, 35.10], [140.87, 35.70], [140.60, 36.30],
    [141.00, 37.00], [141.00, 38.30], [141.50, 38.60], [141.90, 39.50], [141.40, 41.40],
    [140.90, 41.20], [140.00, 40.80], [139.90, 40.00], [140.00, 39.00], [139.40, 38.20],
    [138.60, 37.60], [137.30, 37.50], [136.70, 37.30], [136.70, 36.50], [136.00, 35.80],
    [135.30, 35.60], [134.30, 35.60], [133.00, 35.50], [132.60, 35.40], [131.90, 34.80],
    [131.00, 34.40],
  ],
  hokkaido: [
    [140.0, 41.4], [141.2, 41.8], [141.7, 42.6], [143.3, 42.0], [145.5, 43.3], [144.5, 44.0],
    [141.9, 45.5], [141.6, 44.0], [141.4, 43.2], [140.4, 43.3], [140.0, 42.5],
  ],
  okinawa: [[127.65, 26.08], [127.85, 26.20], [128.10, 26.55], [128.33, 26.85], [128.15, 26.70], [127.70, 26.40]],
  amami: [[129.20, 28.10], [129.60, 28.35], [129.70, 28.50], [129.40, 28.40], [129.25, 28.25]],
  tokunoshima: [[128.90, 27.70], [129.05, 27.85], [128.95, 27.95], [128.88, 27.85]],
  ishigaki: [[124.10, 24.30], [124.30, 24.35], [124.30, 24.60], [124.15, 24.45]],
  miyako: [[125.25, 24.70], [125.45, 24.72], [125.35, 24.90], [125.25, 24.82]],
  iriomote: [[123.70, 24.25], [123.95, 24.30], [123.90, 24.45], [123.70, 24.40]],
  yakushima: [[130.40, 30.25], [130.65, 30.28], [130.65, 30.45], [130.42, 30.42]],
  tanegashima: [[130.85, 30.35], [131.05, 30.55], [131.05, 30.80], [130.90, 30.60]],
  izuoshima: [[139.33, 34.68], [139.45, 34.70], [139.42, 34.80], [139.33, 34.75]],
};

// 山（錐體）[lon, lat, 高度m, 半徑m, 是否積雪]
export const MOUNTAINS = [
  [120.96, 23.47, 3952, 30000, true],  // 玉山
  [121.23, 24.38, 3886, 26000, true],  // 雪山
  [121.30, 24.10, 3400, 24000, false],
  [121.10, 23.80, 3300, 24000, false],
  [121.45, 24.65, 2600, 20000, false],
  [120.90, 23.00, 2800, 22000, false],
  [120.80, 22.50, 1800, 16000, false],
  [121.55, 25.17, 1100, 9000, false],  // 七星山
  [138.73, 35.36, 3776, 22000, true],  // 富士山
  [138.25, 35.70, 3190, 28000, true],  // 南阿爾卑斯
  [137.65, 36.30, 3180, 30000, true],  // 北阿爾卑斯
  [139.50, 36.80, 2500, 30000, false],
  [140.10, 37.60, 2000, 30000, false],
  [140.80, 39.20, 1800, 40000, false],
  [139.15, 35.45, 1600, 15000, false], // 丹澤
  [136.80, 35.90, 2700, 22000, true],  // 白山
  [135.70, 34.20, 1900, 25000, false], // 紀伊
  [133.20, 35.20, 1700, 30000, false], // 中國山地
  [133.50, 33.80, 1900, 25000, false], // 四國山地
  [131.10, 32.90, 1590, 20000, false], // 阿蘇
  [130.65, 31.60, 1100, 14000, false], // 櫻島
  [131.10, 32.30, 1700, 22000, false], // 九州山地
  [130.53, 30.34, 1936, 9000, false],  // 屋久島
  [128.00, 26.70, 500, 8000, false],
];

// 機場與跑道。heading = 真航向（度）
export const AIRPORTS = {
  TSA: {
    name: '臺北松山機場', icao: 'RCSS',
    runways: [{ id:'10/28', lon:121.5525, lat:25.0694, heading:95, length:2605, width:60 }],
    city: { lon:121.55, lat:25.049, radius:2600, count:250 },
  },
  HND: {
    name:'東京羽田機場', icao:'RJTT', flat:'box',
    runways:[{ id:'16R/34L', lon:139.779, lat:35.546, heading:337, length:3000, width:60, ils:'34L' }],
    city:{ lon:139.733, lat:35.555, radius:3600, count:310 },
  },
  FUK: {
    name:'福岡機場', icao:'RJFF',
    runways:[{ id:'16L/34R', lon:130.451, lat:33.585, heading:151, length:2800, width:60, ils:'16L' }],
    city:{ lon:130.401, lat:33.59, radius:5200, count:900 },
  },
  CTS: {
    name:'新千歲機場', icao:'RJCC',
    runways:[{ id:'01L/19R', lon:141.689, lat:42.775, heading:0, length:3000, width:60, ils:'01L' }],
    city:{ lon:141.645, lat:42.822, radius:3200, count:245 },
  },
  TPE: {
    name: '臺灣桃園國際機場', icao: 'RCTP',
    runways: [
      { id: '05L/23R', lon: 121.2240, lat: 25.0835, heading: 53, length: 3660, width: 60 },
      { id: '05R/23L', lon: 121.2360, lat: 25.0700, heading: 53, length: 3800, width: 60 },
    ],
    city: { lon: 121.31, lat: 24.99, radius: 6000, count: 900 },
  },
  NRT: {
    name: '成田國際機場', icao: 'RJAA',
    runways: [
      { id: '16R/34L', lon: 140.3864, lat: 35.7647, heading: 337, length: 4000, width: 60, ils: '34L' },
      { id: '16L/34R', lon: 140.3870, lat: 35.8020, heading: 337, length: 2500, width: 60 },
    ],
    city: { lon: 140.30, lat: 35.77, radius: 5000, count: 500 },
  },
  // 關西機場在海上人工島：flat: 'box' 只在跑道周圍做出陸地，不做圓形壓平
  KIX: {
    name: '關西國際機場', icao: 'RJBB', flat: 'box',
    runways: [
      { id: '06R/24L', lon: 135.2445, lat: 34.4320, heading: 58, length: 3500, width: 60, ils: '06R' },
    ],
    city: { lon: 135.29, lat: 34.40, radius: 1500, count: 40 },
  },
  // 那霸機場臨海，從北邊進場 18 號跑道
  OKA: {
    name: '那霸機場', icao: 'ROAH', flat: 'box',
    runways: [
      { id: '18/36', lon: 127.6465, lat: 26.1958, heading: 181, length: 3000, width: 60, ils: '18' },
    ],
    city: { lon: 127.672, lat: 26.205, radius: 2500, count: 160 },
  },
};

// These are simplified game airfields and fictional routes, unsuitable for navigation.
export const ORIGINS = {
  TPE:{ zh:'桃園', name:'台灣桃園', city:'Taipei Taoyuan', tower:'Taipei', rwyId:'05R', rwy:'zero five right' },
  TSA:{ zh:'松山', name:'台北松山', city:'Taipei Songshan', tower:'Songshan', rwyId:'10', rwy:'one zero' },
};

// 目的地（廣播、介面用文字）
export const DESTS = {
  NRT: { code: 'NRT', zh: '東京成田', full: 'Tokyo Narita International Airport', fullZh: '東京成田國際機場', city: 'Tokyo Narita',
    tower: 'Narita Tower', approach: 'Narita Approach', rwy: 'three four left', rwyId: '34L', time: 'about three hours', timeZh: '約三小時', km: 2180 },
  KIX: { code: 'KIX', zh: '大阪關西', full: 'Kansai International Airport', fullZh: '大阪關西國際機場', city: 'Osaka Kansai',
    tower: 'Kansai Tower', approach: 'Kansai Approach', rwy: 'zero six right', rwyId: '06R', time: 'about two and a half hours', timeZh: '約兩個半小時', km: 1720 },
  OKA: { code: 'OKA', zh: '沖繩那霸', full: 'Naha Airport', fullZh: '沖繩那霸機場', city: 'Okinawa Naha',
    tower: 'Naha Tower', approach: 'Naha Approach', rwy: 'one eight', rwyId: '18', time: 'about one hour and fifteen minutes', timeZh: '約一小時十五分', km: 650 },
  HND: { code:'HND', zh:'東京羽田', full:'Tokyo Haneda Airport', fullZh:'東京羽田機場', city:'Tokyo Haneda',
    tower:'Tokyo Tower', approach:'Tokyo Approach', rwy:'three four left', rwyId:'34L', time:'about three hours', timeZh:'約三小時', km:2120 },
  FUK: { code:'FUK', zh:'福岡', full:'Fukuoka Airport', fullZh:'福岡機場', city:'Fukuoka',
    tower:'Fukuoka Tower', approach:'Fukuoka Approach', rwy:'one six left', rwyId:'16L', time:'about two hours', timeZh:'約兩小時', km:1300 },
  CTS: { code:'CTS', zh:'札幌新千歲', full:'New Chitose Airport', fullZh:'新千歲機場', city:'Sapporo Chitose',
    tower:'Chitose Tower', approach:'Chitose Approach', rwy:'zero one left', rwyId:'01L', time:'about four hours', timeZh:'約四小時', km:2720 },
};

export const EXTRA_CITIES = [
  { lon:141.35, lat:43.06, radius:6500, count:720 },
  { lon:140.73, lat:41.77, radius:3200, count:270 },
  { lon: 121.52, lat: 25.05, radius: 12000, count: 1400 }, // 臺北
  { lon: 139.75, lat: 35.68, radius: 22000, count: 2600 }, // 東京
  { lon: 140.12, lat: 35.61, radius: 9000, count: 700 },   // 千葉
  { lon: 139.63, lat: 35.45, radius: 10000, count: 900 },  // 橫濱
  { lon: 127.68, lat: 26.21, radius: 6000, count: 400 },   // 那霸
  { lon: 130.55, lat: 31.59, radius: 6000, count: 400 },   // 鹿兒島
  { lon: 135.50, lat: 34.69, radius: 14000, count: 1400 }, // 大阪
  { lon: 136.90, lat: 35.18, radius: 10000, count: 900 },  // 名古屋
];

// 航路：TPE 05R 起飛 → 沿琉球群島 → 紀伊半島外海 → 成田 34L ILS 進場
export const ROUTES = {
  KIX: [
    { name: 'TPE', lon: 121.2360, lat: 25.0700 },
    { name: 'ABBEY', lon: 122.30, lat: 25.75 },
    { name: 'SALMI', lon: 124.60, lat: 26.70 },
    { name: 'OKINA', lon: 127.70, lat: 27.40 },
    { name: 'AMAMI', lon: 129.60, lat: 29.10 },
    { name: 'YAKSM', lon: 131.40, lat: 31.20 },
    { name: 'TOSA', lon: 133.40, lat: 32.80 },
    { name: 'KAIFU', lon: 134.60, lat: 33.90 },
    { name: 'FINAL', lon: 135.092, lat: 34.353 },   // 06R 五邊
    { name: 'KIX', lon: 135.2445, lat: 34.4320 },
  ],
  OKA: [
    { name: 'TPE', lon: 121.2360, lat: 25.0700 },
    { name: 'ABBEY', lon: 122.30, lat: 25.75 },
    { name: 'YONAG', lon: 124.80, lat: 26.40 },
    { name: 'KERAM', lon: 126.90, lat: 26.75 },
    { name: 'IF18', lon: 127.646, lat: 26.58 },
    { name: 'FINAL', lon: 127.646, lat: 26.343 },   // 18 號跑道五邊
    { name: 'OKA', lon: 127.6465, lat: 26.1958 },
  ],
};

export const ROUTE = [
  { name: 'TPE', lon: 121.2360, lat: 25.0700 },
  { name: 'ABBEY', lon: 122.30, lat: 25.75 },
  { name: 'SALMI', lon: 124.60, lat: 26.70 },
  { name: 'OKINA', lon: 127.70, lat: 27.40 },
  { name: 'AMAMI', lon: 129.60, lat: 29.10 },
  { name: 'YAKSM', lon: 131.40, lat: 31.20 },
  { name: 'MUROT', lon: 134.10, lat: 32.90 },
  { name: 'KUSHI', lon: 136.00, lat: 33.30 },
  { name: 'IZUOS', lon: 139.40, lat: 34.60 },
  { name: 'BOSO', lon: 140.25, lat: 35.05 },
  { name: 'FINAL', lon: 140.52, lat: 35.52 },  // 34L 五邊（約 15nm）
  { name: 'NRT', lon: 140.3864, lat: 35.7647 },
];
ROUTES.NRT = ROUTE;

// Line up the last leg on the simulated runway using the game's flat projection.
function arrival(code, legs) {
  const {lon,lat,heading} = AIRPORTS[code].runways[0];
  const angle = heading * Math.PI / 180;
  const {x,z} = toWorld(lon,lat);
  const intercept = distance => toLonLat(x - Math.sin(angle)*distance,z + Math.cos(angle)*distance);
  return [...legs, { name:'ALIGN', ...intercept(36500) }, { name:'FINAL', ...intercept(18200) }, { name:code, lon, lat }];
}
ROUTES.HND = arrival('HND', [...ROUTE.slice(0,9), { name:'BAY', lon:139.94, lat:35.02 }]);
ROUTES.FUK = arrival('FUK', [...ROUTE.slice(0,5),
  { name:'SATSUMA', lon:129.55, lat:31.49 }, { name:'NAGASAKI', lon:129.59, lat:32.84 },
  { name:'GENKAI', lon:129.85, lat:33.91 }]);
ROUTES.CTS = arrival('CTS', [...ROUTE.slice(0,8),
  { name:'ALPS', lon:137.65, lat:36.42 }, { name:'NIIGATA', lon:139.02, lat:37.94 },
  { name:'AKITA', lon:140.11, lat:39.71 }, { name:'TSUGARU', lon:140.84, lat:41.43 },
  { name:'HIDAKA', lon:141.69, lat:42.02 }]);

export function flightRoute(dest, origin = 'TPE') {
  const route = ROUTES[dest];
  if (origin !== 'TSA') return route;
  const {lon,lat} = AIRPORTS.TSA.runways[0];
  return [{ name:'TSA',lon,lat }, { name:'EAST',lon:121.91,lat:25.045 }, ...route.slice(1)];
}

// 輕鬆模式的觀景中心與飛越高度（公尺）
const taipei = { name: '台北 101', lon: 121.5645, lat: 25.034, height: 350, altitude: 650, range: 1250 };
export const TOURS = {
  HND: [taipei,
    { name:'橫濱港', lon:139.632, lat:35.456, height:180, altitude:765, range:1910, heading:55 },
    { name:'東京鐵塔', lon:139.7454, lat:35.6586, height:206, altitude:575, range:1030, heading:10, speed:105 }],
  FUK: [taipei,
    { name:'櫻島', lon:130.66, lat:31.592, height:800, altitude:3150, range:10800, rate:4 },
    { name:'福岡塔', lon:130.3515, lat:33.593, height:135, altitude:452, range:920, heading:275, speed:105 }],
  CTS: [taipei,
    { name:'函館灣', lon:140.709, lat:41.77, height:60, altitude:2420, range:5440, heading:200, rate:3 },
    { name:'札幌電視塔', lon:141.356, lat:43.061, height:120, altitude:393, range:850, heading:20, speed:100 }],
  NRT: [taipei,
    { name: '富士山', lon: 138.73, lat: 35.36, height: 2900, altitude: 4900, range: 11500, speed: 210, rate: 5 },
    { name: '東京晴空塔', lon: 139.8107, lat: 35.7101, height: 400, altitude: 710, range: 1330 }],
  KIX: [taipei,
    { name: '屋久島', lon: 130.53, lat: 30.34, height: 1100, altitude: 3800, range: 18800, speed: 190, rate: 5 },
    { name: '明石海峽大橋', lon: 135.022, lat: 34.617, height: 120, altitude: 830, range: 3190, span: 2380, heading: 33, rate: 2 }],
  OKA: [taipei,
    { name: '慶良間群島', lon: 127.35, lat: 26.20, height: 50, altitude: 2950, range: 4200, rate: 4 },
    { name: '沖繩西海岸', lon: 127.719, lat: 26.32, height: 0, altitude: 800, range: 3600, heading: 0, rate: 2 }],
};
