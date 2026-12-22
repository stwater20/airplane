// 共用手機選單
const trigger = document.querySelector('.navToggle');
const links = document.getElementById('headLinks');
function toggleNav(open) {
  trigger.setAttribute('aria-expanded', String(open));
  links.classList.toggle('expanded', open);
}
trigger.addEventListener('click', () => {
  const open = !links.classList.contains('expanded');
  toggleNav(open);
  if (open) links.firstElementChild.focus();
});
document.addEventListener('click', event => {
  if (!trigger.contains(event.target)) toggleNav(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && links.classList.contains('expanded')) {
    toggleNav(false);
    trigger.focus();
  }
});
document.addEventListener('focusin', event => {
  if (!event.target.closest('.masthead')) toggleNav(false);
});
