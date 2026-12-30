// A single control for all decorative motion. Film playback is always user-initiated.
const pause = document.querySelector('.nav button');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
function setQuiet(quiet) {
  document.documentElement.classList.toggle('quiet',quiet);
  pause.textContent = quiet ? pause.dataset.on : pause.dataset.off;
}
setQuiet(motion.matches);
motion.addEventListener('change', () => setQuiet(motion.matches));
pause.hidden = false;
pause.onclick = () => setQuiet(!document.documentElement.classList.contains('quiet'));

for (const gallery of document.querySelectorAll('[data-gallery]')) {
  const buttons = gallery.querySelectorAll('.tabs button');
  const frames = gallery.querySelectorAll('.frame');
  function select(index) {
    buttons.forEach((button,i) => {
      button.setAttribute('aria-pressed',String(i === index));
      frames[i].hidden = i !== index;
    });
  }
  buttons.forEach((button,i) => button.onclick = () => select(i));
  select(0);
}
for (const input of document.querySelectorAll('.compare input')) {
  const update = () => {
    input.parentElement.style.setProperty('--split',input.value+'%');
    input.setAttribute('aria-valuetext',input.value+'%');
  };
  input.oninput = update;
  update();
}
