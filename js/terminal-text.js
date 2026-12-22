// Lobby copy only. Keep the original Chinese keys in the flight log and photo store.
export const en = document.documentElement.lang === 'en';
export const t = (zh, english) => en ? english : zh;
const chapters = {
  NRT:['Tokyo · Snow and city lights', 'Sumida blossoms', 'Cross the snowy summit of Mount Fuji before Tokyo lights up. The detour follows the cherry trees on the Sumida River.'],
  KIX:['Osaka · Sunset strait', 'Kobe after dark', 'Follow the mountains of Yakushima to the Akashi Kaikyo Bridge. Take the detour for an evening over Kobe Harbor.'],
  OKA:['Okinawa · Coral sea', 'Island sunrise', 'Watch the ocean turn turquoise before sunset on the west coast. The detour adds a sunrise over Turtle Island.'],
};
export const chapterText = (code, chapter) => {
  const [title,extra,story] = chapters[code];
  return en ? { ...chapter, title, extra, story } : chapter;
};
const stops = {
  '台北 101':'Taipei 101', '富士山':'Mount Fuji', '隅田川櫻堤':'Sumida River', '東京晴空塔':'Tokyo Skytree',
  '屋久島':'Yakushima', '明石海峽大橋':'Akashi Kaikyo Bridge', '神戶港':'Kobe Harbor',
  '龜山島':'Turtle Island','慶良間群島':'Kerama Islands','沖繩西海岸':'West Okinawa',
};
export const stopName = name => t(name,stops[name] || name);
const tasks = {
  weather:['Through the rain','Fly through ring 4 in rain and stay level in turbulence.'],
  explore:['Explorer','Take a photo at every stop on the same flight.'],
  low:['Low pass','Cross two of the final three rings with a bank of 10° or less.'],
};
export const missionText = (id, task) => en ? { ...task, title:tasks[id][0], hint:tasks[id][1] } : task;
export const ranks = ['Cadet','First officer','Captain','Senior captain','Instructor','Honorary captain'];
const colors = {classic:'Classic',sunset:'Sunset',sakura:'Sakura',matcha:'Matcha',boba:'Boba',midnight:'Midnight',hacker:'Hacker',gold:'Gold'};
export const paintName = livery => t(livery.name, colors[livery.id]);
const badges = {
  first:['First flight', 'Complete a flight'], butter:['Soft landing','Land below 150 fpm'],
  combo10:['In a row','Fly through 10 consecutive rings'], allrings:['Clean sweep','Hit all 16 rings'],
  perfect5:['Precision','Get 5 perfect hits in one flight'], night:['Night owl','Complete a night flight'],
  dawn:['Daybreak','Complete a dawn flight'], daily:['Daily pilot','Finish a daily flight'],
  collector:['Collector','Collect four liveries'], ssr:['Golden ticket','Draw the gold livery'],
  photo:['Photographer','Take a photo in flight'], veteran:['Veteran','Complete 10 flights'],
  comfort:['Five stars','Land with 95% passenger satisfaction'], kix:['Kansai','Land at Osaka Kansai'],
  oka:['Island time','Land at Okinawa Naha'], allroutes:['Frequent flyer','Visit all three destinations'],
  rain:['Storm chaser','Finish a rainy flight'],tp101:['Taipei 101','Pass Taipei 101 at low altitude'],
  skytree:['Tokyo Skytree','Fly close to Tokyo Skytree'],capsule:['Treasure hunter','Break the floating capsule'],
  ufo:['Close encounter','Find a UFO at night'],paper:['Paper pilot','Unlock the paper plane'],
  rainbow:['Air show','Unlock the rainbow trail'],
};
export const badgeText = a => en && badges[a.id] ? { ...a, name:badges[a.id][0], desc:badges[a.id][1] } : a;
