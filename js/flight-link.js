// Only public flight settings travel in a link. Milestones and collections stay local.
import { DESTS, ORIGINS } from './geo.js?v=20261230103636';
const options = {
  origin: Object.keys(ORIGINS),
  dest: Object.keys(DESTS),
  plane: ['narrow','wide','biz','paper'],
  mode: ['casual','auto','cinema','pro'],
  tod: ['story','day','dawn','sunset','night','random'],
  weather: ['dynamic','clear','rain','snow','random'],
  intro: ['gate','runway'],
  branch: ['0','1'],
};

export function readPlan(query, paperUnlocked) {
  const choice = {};
  for (const [key, values] of Object.entries(options)) {
    const value = query.get(key);
    if (values.includes(value)) choice[key] = value;
  }
  if (choice.plane === 'paper' && !paperUnlocked) choice.plane = 'narrow';
  if (!choice.dest || choice.mode === 'pro') delete choice.branch;
  return choice;
}

export function flightLink(base, settings) {
  const url = new URL(base);
  url.search = '';
  url.hash = '';
  for (const [key,values] of Object.entries(options)) {
    if (values.includes(settings[key])) url.searchParams.set(key,settings[key]);
  }
  return url.href;
}

export async function postcard(art, city, details, notice, origin, code) {
  await art.decode();
  const canvas = document.createElement('canvas');
  canvas.width = 1536;
  canvas.height = 1190;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fffaf0';
  ctx.fillRect(0,0,1536,1190);
  ctx.drawImage(art,48,48,1440,810);
  ctx.fillStyle = '#073f3d';
  ctx.font = '700 69px "Songti TC",Georgia,serif';
  ctx.fillText(city,62,963,1060);
  ctx.font = '500 36px system-ui';
  ctx.fillText(details,64,1030,1380);
  ctx.save();
  ctx.translate(1354,935);
  ctx.rotate(-.09);
  ctx.strokeStyle=ctx.fillStyle='#ab522f';
  ctx.lineWidth=5;
  ctx.strokeRect(-119,-46,238,92);
  ctx.font='700 61px monospace';
  ctx.textAlign='center';
  ctx.fillText(code,0,21);
  ctx.restore();
  ctx.strokeStyle = '#94a69b';
  ctx.setLineDash([10,9]);
  ctx.beginPath(); ctx.moveTo(64,1074); ctx.lineTo(1472,1074); ctx.stroke();
  ctx.font = '600 28px system-ui';
  ctx.fillText('SecTools Airlines   /   airplane.sectools.tw',64,1134);
  ctx.textAlign = 'right';
  ctx.fillText(notice,1472,1134,720);
  const blob = await new Promise(resolve => canvas.toBlob(resolve));
  if (!blob) throw new Error('Postcard unavailable');
  const a = document.createElement('a');
  a.href=URL.createObjectURL(blob);
  a.download='SecTools-'+origin+'-'+code+'.png';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
