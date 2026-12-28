// Opens photos in a full-window viewer. Without it, the links simply open the image files.
const links = [...document.querySelectorAll('.gallery a')];
const viewer = document.querySelector('.viewer');
const image = viewer.querySelector('img');
let index = 0;

function show(i) {
  index = (i + links.length) % links.length;
  image.src = links[index].href;
  image.alt = links[index].querySelector('img').alt;
  viewer.querySelector('p').textContent = links[index].dataset.caption;
}

links.forEach((link, i) => link.addEventListener('click', event => {
  if (event.metaKey || event.ctrlKey || event.shiftKey) return; // keep "open in new tab"
  event.preventDefault();
  show(i);
  viewer.showModal();
}));
viewer.addEventListener('click', ({ target }) => {
  if (target.dataset.step) show(index + Number(target.dataset.step));
  if ('close' in target.dataset) viewer.close();
});
viewer.addEventListener('keydown', ({ key }) => {
  if (key === 'ArrowLeft') show(index - 1);
  if (key === 'ArrowRight') show(index + 1);
});
viewer.addEventListener('close', () => links[index].focus());
