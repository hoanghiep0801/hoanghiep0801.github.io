'use strict';

(() => {
  const dialog = document.querySelector('.case-dialog');
  const image = dialog.querySelector('img');
  const video = dialog.querySelector('video');
  const title = dialog.querySelector('h2');
  const playButton = dialog.querySelector('.case-play');
  const stillButton = dialog.querySelector('.case-still');
  const status = dialog.querySelector('.case-viewer-status');
  let trigger;

  function stopVideo() {
    video.pause();
    video.removeAttribute('src');
    video.removeAttribute('poster');
    video.load();
  }

  document.querySelector('.case-content').addEventListener('click', event => {
    const button = event.target.closest('.case-piece');
    if (!button || dialog.open) return;
    trigger = button;
    title.textContent = button.dataset.title;
    image.alt = button.dataset.title;
    image.src = button.querySelector('img').src;
    image.hidden = false;
    video.hidden = true;
    stillButton.hidden = true;
    playButton.hidden = false;
    playButton.textContent = 'Play ' + button.dataset.kind.toLowerCase();
    status.textContent = '';
    dialog.showModal();
  });

  playButton.addEventListener('click', () => {
    if (!trigger || !dialog.open) return;
    image.hidden = true;
    video.poster = image.src;
    video.src = trigger.dataset.video;
    video.setAttribute('aria-label', trigger.dataset.title + ' ' + trigger.dataset.kind);
    video.hidden = false;
    playButton.hidden = true;
    stillButton.hidden = false;
    stillButton.focus({ preventScroll: true });
    video.play().catch(() => {
      if (dialog.open && !video.hidden && !video.error) status.textContent = 'Use the video controls to play.';
    });
  });

  stillButton.addEventListener('click', () => {
    video.hidden = true;
    stopVideo();
    image.hidden = false;
    playButton.hidden = false;
    stillButton.hidden = true;
    status.textContent = '';
    playButton.focus({ preventScroll: true });
  });

  dialog.querySelector('.case-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    video.hidden = true;
    stopVideo();
    image.removeAttribute('src');
    trigger?.focus({ preventScroll: true });
    trigger = undefined;
  });
  video.addEventListener('error', () => {
    if (dialog.open && !video.hidden) status.textContent = 'The video could not load. You can still view the image.';
  });
})();
