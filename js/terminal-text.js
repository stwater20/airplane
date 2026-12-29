// 大廳與飛行中的英文文案。航跡、相簿與進度的存檔一律以中文原名為鍵，兩種語言共用同一份紀錄。
export const en = document.documentElement.lang === 'en';
export const t = (zh, english) => en ? english : zh;
const chapters = {
  HND:['Tokyo Haneda · Port lights', 'Fuji detour', 'Fly over Yokohama as the last sunlight catches the Ferris wheel. By the time you reach Tokyo, the orange lattice of Tokyo Tower glows above the streets.'],
  FUK:['Fukuoka · Volcanic coast', 'Aso loop', 'Trace the slopes of Sakurajima down to the bay, then fly north over Kyushu. Look for the slender Fukuoka Tower on the shore as the water turns gold.'],
  CTS:['Sapporo · Northern dusk', 'Lake Shikotsu', 'Cross the Tsugaru Strait and head north from Hakodate Bay. Follow the lights of Odori Park to the red TV tower on the last pass over Sapporo.'],
  NRT:['Tokyo · Snow and city lights', 'Sumida blossoms', 'Cross the snowy summit of Mount Fuji before Tokyo lights up. The detour follows the cherry trees on the Sumida River.'],
  KIX:['Osaka · Sunset strait', 'Kobe after dark', 'Follow the mountains of Yakushima to the Akashi Kaikyo Bridge. Take the detour for an evening over Kobe Harbor.'],
  OKA:['Okinawa · Coral sea', 'Island sunrise', 'Watch the ocean turn turquoise before sunset on the west coast. The detour adds a sunrise over Turtle Island.'],
};
export const chapterText = (code, chapter) => {
  const [title,extra,story] = chapters[code];
  return en ? { ...chapter, title, extra, story } : chapter;
};
const stops = {
  '橫濱港':'Yokohama Harbor',
  '東京鐵塔':'Tokyo Tower',
  '櫻島':'Sakurajima',
  '阿蘇山':'Mount Aso',
  '福岡塔':'Fukuoka Tower',
  '函館灣':'Hakodate Bay',
  '支笏湖':'Lake Shikotsu',
  '札幌電視塔':'Sapporo TV Tower',
  '台北 101':'Taipei 101', '富士山':'Mount Fuji', '隅田川櫻堤':'Sumida River', '東京晴空塔':'Tokyo Skytree',
  '屋久島':'Yakushima', '明石海峽大橋':'Akashi Kaikyo Bridge', '神戶港':'Kobe Harbor',
  '龜山島':'Turtle Island','慶良間群島':'Kerama Islands','沖繩西海岸':'West Okinawa',
};
export const stopName = name => t(name,stops[name] || name);
export const cityName = dest => t(dest.zh,dest.city);
const guides = {
  '橫濱港':'Follow the shoreline to the Ferris wheel. Frame the circle against the tall waterfront buildings.',
  '東京鐵塔':'Look for the orange lattice. Release the shutter as its observation deck clears your wing.',
  '櫻島':'Follow the slopes down to Kagoshima Bay and include a strip of coastline.',
  '阿蘇山':'Place the nearest ridge low in the frame so the peaks behind it stay visible.',
  '福岡塔':'Watch for the glass spire on Hakata Bay. Shoot when the tip clears the wing.',
  '函館灣':'Find the peninsula jutting into the bay and frame the town between the hills and the sea.',
  '支笏湖':'Look for the water enclosed by mountain ranges. Catch their overlapping silhouettes at dusk.',
  '札幌電視塔':'Follow the park lights to the red tower. Shoot as the antenna emerges beside the aircraft.',
  '台北 101':'See the tower that rises in stacked sections? Taipei 101 is shaped like a stalk of bamboo.',
  '富士山':'Dark green forest begins below the snow line. Wait until the wing drops below the summit, then take the photo.',
  '隅田川櫻堤':'Cherry trees line the Sumida River, and two red bridges frame the view.',
  '東京晴空塔':'Skytree has two observation decks high above the packed streets. Which one are we level with?',
  '屋久島':"Yakushima's ridges run all the way to the coast. Watch the cloud shadows drift over the forest.",
  '明石海峽大橋':'One end of the bridge is on Honshu, the other on Awaji Island. Try to fit both towers in the frame.',
  '神戶港':'The slim red tower by the pier is Kobe Port Tower. The waterfront lights up after dark.',
  '龜山島':"That ridge looks like a turtle's back above the water. We're just off the coast of Yilan.",
  '慶良間群島':'The dark water is open sea and the bright turquoise is shallow reef. Look for white sand around the small islands.',
  '沖繩西海岸':'Naha is just around the coast. Take one last photo where the sea meets the sky.',
};
export const guideText = (name, zh) => t(zh,guides[name] || zh);
const tasks = {
  weather:['Through the rain','Fly through ring 4 in rain and stay level in turbulence.'],
  explore:['Explorer','Take a photo at every stop on the same flight.'],
  sleigh:['Catch the sleigh','Fly through 3 rings in a row while climbing to reach the sleigh ahead.'],
  low:['Low pass','Cross two of the final three rings with a bank of 10° or less.'],
};
export const missionText = (id, task) => en ? { ...task, title:tasks[id][0], hint:tasks[id][1] } : task;
export const ranks = ['Cadet','First officer','Captain','Senior captain','Instructor','Honorary captain'];
const colors = {classic:'Classic',sunset:'Sunset',sakura:'Sakura',matcha:'Matcha',boba:'Boba',midnight:'Midnight',hacker:'Hacker',gold:'Gold',winter:'Christmas red'};
export const paintName = livery => t(livery.name, colors[livery.id]);
const badges = {
  first:['First flight', 'Complete a flight'], butter:['Soft landing','Land below 150 fpm'],
  combo10:['In a row','Fly through 10 consecutive rings'], allrings:['Clean sweep','Hit all 16 rings'],
  perfect5:['Precision','Get 5 perfect hits in one flight'], night:['Night owl','Complete a night flight'],
  dawn:['Daybreak','Complete a dawn flight'], daily:['Daily pilot','Finish a daily flight'],
  collector:['Collector','Collect four liveries'], ssr:['Golden ticket','Draw the gold livery'],
  photo:['Photographer','Take a photo in flight'], veteran:['Veteran','Complete 10 flights'],
  comfort:['Five stars','Land with 95% passenger satisfaction'], kix:['Kansai','Land at Osaka Kansai'],
  oka:['Island time','Land at Okinawa Naha'], allroutes:['Frequent flyer','Visit any three destinations'],
  japan:['Across Japan','Fly to all six Japanese airports manually'],
  rain:['Storm chaser','Finish a rainy flight'],snow:['Snow day','Finish a flight in the snow'],sleigh:['Sleigh chaser','Catch the sleigh on the Christmas flight'],
  tp101:['Taipei 101','Pass Taipei 101 at low altitude'],
  skytree:['Tokyo Skytree','Fly close to Tokyo Skytree'],capsule:['Treasure hunter','Break the floating capsule'],
  ufo:['Close encounter','Find a UFO at night'],paper:['Paper pilot','Unlock the paper plane'],
  rainbow:['Air show','Unlock the rainbow trail'],
};
export const badgeText = a => en && badges[a.id] ? { ...a, name:badges[a.id][0], desc:badges[a.id][1] } : a;
