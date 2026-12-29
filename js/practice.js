// Match the game's 14-second landmark pass and inclusive four-second bonus zone.
const panel = document.querySelector('[data-practice]');
const button = panel.querySelector('button');
const label = button.querySelector('span');
const output = panel.querySelector('output');
const needle = panel.querySelector('.timing b');
const english = document.documentElement.lang === 'en';
const t = (zh, en) => english ? en : zh;
let start = null, frame;
panel.hidden = false;

function finish(seconds) {
  cancelAnimationFrame(frame);
  start = null;
  needle.style.left = Math.min(100, seconds / 14 * 100) + '%';
  label.textContent = t('再練一次','Try again');
  const score = seconds >= 5 && seconds <= 9 ? 300 : 100;
  output.textContent = seconds >= 14
    ? t('這次錯過了，試著在第 7 秒按下快門。','Time is up. Aim for 7 seconds next time.')
    : seconds.toFixed(2) + ' s · ' + score + t(' 分｜僅供練習',' points · Practice only');
}

function tick() {
  const elapsed = (performance.now() - start) / 1000;
  if (elapsed >= 14) return finish(elapsed);
  needle.style.left = elapsed / 14 * 100 + '%';
  frame = requestAnimationFrame(tick);
}

button.addEventListener('click', () => {
  if (start !== null) return finish((performance.now() - start) / 1000);
  start = performance.now();
  label.textContent = t('拍照','Take photo');
  output.textContent = t('第 5 至第 9 秒點擊拍照或按 F。','Tap the button or press F between 5 and 9 seconds.');
  tick();
});
document.addEventListener('keydown', event => {
  if (event.code === 'KeyF' && start !== null && !event.repeat && !event.metaKey && !event.ctrlKey) button.click();
});
