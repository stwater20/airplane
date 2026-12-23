// 只有觀景航段走支線，跑道和專業航路共用原有設定。
import { TOURS } from './geo.js?v=20261223111858';

export const CHAPTERS = {
  NRT: {
    title:'東京・雪頂與燈火', extra:'隅田川花見', km:3500, at:2,
    stop:{ name:'隅田川櫻堤', lon:139.799, lat:35.712, height:26, altitude:425, range:770, heading:14, speed:112 },
    story:'白雪、粉櫻與點燈的晴空塔。沿著河岸找出兩座朱紅色的橋。', end:'night',
  },
  KIX: {
    title:'大阪・海峽晚霞', extra:'神戶港夜航', km:1700, at:3,
    stop:{ name:'神戶港', lon:135.187, lat:34.68, height:78, altitude:480, range:960, speed:110 },
    story:'穿過屋久島的雲影，沿著明石海峽的鋼纜追逐夕照，最後尋找港灣燈火。', end:'sunset',
  },
  OKA: {
    title:'沖繩・珊瑚海', extra:'東北角追日', km:650, at:1,
    stop:{ name:'龜山島', lon:121.95, lat:24.843, height:185, altitude:1330, range:4100, heading:5, rate:3 },
    story:'從東北角的島影一路向南，看海水由深藍轉成翠綠，等夕陽沉向西海岸。', end:'sunset',
  },
};
export function itinerary(dest, branch) {
  const stops = [...TOURS[dest]];
  const chapter = CHAPTERS[dest];
  if (branch) stops.splice(chapter.at, 0, chapter.stop);
  return stops;
}

export const GUIDES = {
  '台北 101':'看見那棟一節一節往上長的高樓了嗎？台北 101 的輪廓像一根青竹。',
  '富士山':'雪線下方是深綠色的山林。等機翼掠過山頂下方，再按下快門吧。',
  '隅田川櫻堤':'粉色的櫻花沿著隅田川綿延，河上的兩座紅橋正好替它們框出一幅畫。',
  '東京晴空塔':'從密密的街廓往上看，晴空塔有兩層展望台。猜猜我們飛得比哪一層高？',
  '屋久島':'屋久島的山稜一路延伸到海岸。從機翼望出去，雲影像是在森林裡散步。',
  '明石海峽大橋':'橋的兩端是本州和淡路島。等兩座橋塔都入鏡，就是今天的紀念照。',
  '神戶港':'碼頭旁那座細腰的紅塔是神戶港塔。入夜後，沿岸的燈會跟著亮起。',
  '龜山島':'看海面上起伏的山脊，像不像浮出水面的龜背？我們正飛過宜蘭外海。',
  '慶良間群島':'深色是外海，明亮的青綠色是淺灘。仔細看，還能找到環繞小島的白色沙岸。',
  '沖繩西海岸':'海岸一轉彎，就快到那霸了。留一張海天相接的照片，作為旅途的最後一頁吧。',
};

export const LEVELS = [
  [0,'見習飛行員'], [650,'副機長'], [1700,'航線機長'], [3500,'資深機長'], [6500,'教官機長'], [12000,'榮譽機長'],
];
export function rank(km) {
  const i = LEVELS.reduce((best,[threshold],index) => km >= threshold ? index : best, 0);
  return { level:i+1, name:LEVELS[i][1], from:LEVELS[i][0], next:LEVELS[i+1]?.[0] };
}

export const MISSIONS = {
  weather: { title:'穿越雨幕', hint:'雨天爬升穿過第 4 環，並在亂流中保持平穩', points:250 },
  explore: { title:'航線探索', hint:'在同一趟旅程拍下每一站風景', points:300 },
  sleigh: { title:'追上雪橇', hint:'爬升時連續穿過 3 環，追上前方的雪橇', points:250, event:true },
  low: { title:'低空飛越', hint:'進場最後 3 環中，至少 2 次穿環時坡度在 10° 內', points:250 },
};

// 聖誕夜航以「追上雪橇」取代雨天任務。
export const missionsFor = (plan) => Object.entries(MISSIONS).filter(([id, m]) => plan?.event ? id !== 'weather' : !m.event);

// 每段在轉場的淡出期間切換光線。玩家手選的固定時段與天氣優先。
export function lightAt(sim, stop) {
  const dest = sim.ap.dest;
  if (sim.plan.event) return stop === '東京晴空塔' || stop === 'land' ? 'night' : 'sunset';
  if (sim.plan.branch && dest === 'OKA' && ['depart','台北 101','龜山島'].includes(stop)) return 'dawn';
  if (stop === '神戶港' || stop === '東京晴空塔') return 'night';
  if (stop === '隅田川櫻堤' || stop === '明石海峽大橋' || stop === '沖繩西海岸') return 'sunset';
  if (stop === 'land') return sim.plan.branch && dest === 'KIX' ? 'night' : CHAPTERS[dest].end;
  return 'day';
}
