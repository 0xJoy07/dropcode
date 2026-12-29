const walk = document.querySelector('.walk');
const steps = [...document.querySelectorAll('.walk-steps button')];
const play = document.querySelector('#play');
let index = 0;
let timer;

function showStep(next) {
  index = next;
  walk.dataset.step = index;
  steps.forEach((step, i) => step.setAttribute('aria-current', i === index ? 'step' : 'false'));
  document.querySelector('#deviceState').textContent = ['Waiting', 'Waiting', 'K7QM', 'File opened'][index];
}

function run(playing) {
  clearInterval(timer);
  timer = playing ? setInterval(() => showStep((index + 1) % steps.length), 3100) : null;
  play.textContent = playing ? 'Pause' : 'Play';
  document.body.classList.toggle('paused', !playing);
}

steps.forEach((step, i) => step.addEventListener('click', () => {
  run(false);
  showStep(i);
}));
play.addEventListener('click', () => run(!timer));
showStep(0);
run(!matchMedia('(prefers-reduced-motion: reduce)').matches);
