'use strict';

(() => {
  const navigation = document.querySelector('.case-nav');
  const links = [...navigation.querySelectorAll('a')];
  const content = document.querySelector('.case-content');
  const groups = new Map([...content.querySelectorAll('.case-section')].map(section => [section.id, {
    section, cards: [...section.querySelectorAll('.case-piece')],
  }]));
  const dialog = document.querySelector('.case-dialog');
  const image = dialog.querySelector('img');
  const video = dialog.querySelector('video');
  const title = dialog.querySelector('h2');
  const playButton = dialog.querySelector('.case-play');
  const stillButton = dialog.querySelector('.case-still');
  const status = dialog.querySelector('.case-viewer-status');
  const counter = dialog.querySelector('.case-viewer-index');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const compact = matchMedia('(max-width: 760px)');
  const hover = matchMedia('(hover: hover) and (pointer: fine)');
  const intersections = new Map();
  let selectedGroup, viewerGroup, currentIndex, swipeStart, pendingSectionFocus;
  let previewCard, previewVideo, previewDelay, previewFrame;
  let motion = true;
  try { motion = localStorage.getItem('hiep-portfolio-motion') !== 'off'; } catch { /* deny storage is supported */ }

  const activeCard = () => viewerGroup?.cards[currentIndex];

  function stopPreview() {
    clearTimeout(previewDelay);
    previewCard?.removeAttribute('data-playing');
    if (previewVideo) {
      previewVideo.pause();
      previewVideo.removeAttribute('src');
      previewVideo.load();
      previewVideo.remove();
    }
    previewCard = undefined;
    previewVideo = undefined;
  }

  function previewsAllowed() {
    return motion && !reduced.matches && !document.hidden && !dialog.open;
  }

  function queuePreview(card) {
    if (card === previewCard) return;
    stopPreview();
    if (!card || !previewsAllowed() || card.getClientRects().length === 0) return;
    previewCard = card;
    previewDelay = setTimeout(() => {
      if (previewCard !== card || !previewsAllowed() || card.getClientRects().length === 0) return;
      const clip = document.createElement('video');
      clip.className = 'case-preview';
      clip.muted = true;
      clip.defaultMuted = true;
      clip.loop = true;
      clip.playsInline = true;
      clip.preload = 'none';
      clip.setAttribute('aria-hidden', 'true');
      clip.addEventListener('playing', () => {
        if (previewVideo === clip) card.setAttribute('data-playing', '');
      });
      clip.addEventListener('error', () => { if (previewVideo === clip) stopPreview(); });
      previewVideo = clip;
      card.querySelector('.case-artwork').append(clip);
      clip.src = card.dataset.preview || card.dataset.video;
      clip.play().catch(() => { if (previewVideo === clip) stopPreview(); });
    }, compact.matches ? 420 : 160);
  }

  function scheduleMobilePreview() {
    if (!compact.matches || previewFrame) return;
    previewFrame = requestAnimationFrame(() => {
      previewFrame = 0;
      if (!previewsAllowed()) { stopPreview(); return; }
      let best, distance = Infinity;
      for (const card of selectedGroup.cards) {
        if ((intersections.get(card) || 0) < 0.65) continue;
        const box = card.getBoundingClientRect();
        if (!box.height) continue;
        const next = Math.abs(box.top + box.height / 2 - innerHeight * 0.54);
        if (next < distance) { best = card; distance = next; }
      }
      queuePreview(best);
    });
  }

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) intersections.set(entry.target, entry.intersectionRatio);
      scheduleMobilePreview();
    }, { threshold: [0, 0.65, 1] });
    for (const group of groups.values()) group.cards.forEach(card => observer.observe(card));
  }

  content.addEventListener('pointerover', event => {
    const card = event.target.closest('.case-piece');
    if (!compact.matches && hover.matches && event.pointerType === 'mouse' && card && !card.contains(event.relatedTarget)) queuePreview(card);
  });
  content.addEventListener('pointerout', event => {
    if (!compact.matches && previewCard?.contains(event.target) && !previewCard.contains(event.relatedTarget)) stopPreview();
  });
  content.addEventListener('focusin', event => {
    if (!compact.matches && event.target.matches('.case-piece:focus-visible')) queuePreview(event.target);
  });
  content.addEventListener('focusout', event => {
    if (!compact.matches && previewCard === event.target) stopPreview();
  });
  window.addEventListener('scroll', scheduleMobilePreview, { passive: true });
  for (const setting of [compact, reduced]) setting.addEventListener('change', () => {
    stopPreview();
    scheduleMobilePreview();
  });
  window.addEventListener('pagehide', stopPreview);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { stopPreview(); video.pause(); }
    else scheduleMobilePreview();
  });

  function chooseSection(id) {
    const group = groups.get(id);
    if (!group || group === selectedGroup) return;
    stopPreview();
    selectedGroup = group;
    for (const [key, value] of groups) value.section.hidden = key !== id;
    for (const link of links) {
      if (link.hash === '#'+id) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
    scheduleMobilePreview();
  }

  function followSectionLink(event) {
    const link = event.target.closest('a');
    if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const id = link.hash.slice(1);
    pendingSectionFocus = event.currentTarget === navigation ? undefined : id;
    chooseSection(id);
  }
  navigation.addEventListener('click', followSectionLink);
  content.querySelectorAll('.case-section-nav').forEach(nav => nav.addEventListener('click', followSectionLink));
  window.addEventListener('hashchange', () => {
    const id = location.hash.slice(1);
    chooseSection(id || 'asset');
    const group = groups.get(id);
    group?.section.scrollIntoView({ block: 'start' });
    if (pendingSectionFocus === id) group?.section.querySelector('h2').focus({ preventScroll: true });
    pendingSectionFocus = undefined;
  });
  content.dataset.tabs = '';
  const initial = location.hash.slice(1);
  chooseSection(groups.has(initial) ? initial : 'asset');
  if (groups.has(initial)) requestAnimationFrame(() => groups.get(initial).section.scrollIntoView({ block: 'start' }));

  function stopVideo() {
    video.pause();
    video.removeAttribute('src');
    video.removeAttribute('poster');
    video.load();
  }

  function showStill() {
    video.hidden = true;
    stopVideo();
    image.hidden = false;
    stillButton.hidden = true;
    playButton.hidden = false;
    status.textContent = '';
  }

  function playCurrent(moveFocus) {
    const card = activeCard();
    if (!card || !dialog.open) return;
    image.hidden = true;
    video.poster = image.src;
    video.src = card.dataset.video;
    video.setAttribute('aria-label', card.dataset.title + ' ' + card.dataset.kind);
    video.hidden = false;
    playButton.hidden = true;
    stillButton.hidden = false;
    if (moveFocus) stillButton.focus({ preventScroll: true });
    video.play().catch(error => {
      if (error.name !== 'AbortError' && activeCard() === card && dialog.open && !video.hidden && !video.error) status.textContent = 'Use the video controls to play.';
    });
  }

  function showEntry(index, continueVideo = false) {
    const total = viewerGroup.cards.length;
    currentIndex = (index + total) % total;
    const card = activeCard();
    showStill();
    title.textContent = card.dataset.title;
    image.alt = card.dataset.title;
    image.src = card.querySelector('img').src;
    playButton.textContent = 'Play ' + card.dataset.kind.toLowerCase();
    counter.textContent = `${currentIndex + 1} / ${total}`;
    if (continueVideo) playCurrent(false);
  }

  content.addEventListener('click', event => {
    const card = event.target.closest('.case-piece');
    if (!card || dialog.open) return;
    stopPreview();
    viewerGroup = groups.get(card.closest('.case-section').id);
    showEntry(viewerGroup.cards.indexOf(card));
    dialog.showModal();
  });

  playButton.addEventListener('click', () => playCurrent(true));
  stillButton.addEventListener('click', () => {
    showStill();
    playButton.focus({ preventScroll: true });
  });
  function move(step) {
    if (dialog.open && viewerGroup) showEntry(currentIndex + step, !video.hidden);
  }
  dialog.querySelector('.case-previous').addEventListener('click', () => move(-1));
  dialog.querySelector('.case-next').addEventListener('click', () => move(1));
  dialog.addEventListener('keydown', event => {
    if (!event.target.closest('video') && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      event.preventDefault();
      move(event.key === 'ArrowLeft' ? -1 : 1);
    }
  });
  image.addEventListener('touchstart', event => {
    swipeStart = event.touches.length === 1 ? { x: event.touches[0].clientX, y: event.touches[0].clientY } : undefined;
  }, { passive: true });
  image.addEventListener('touchend', event => {
    if (!swipeStart) return;
    const dx = event.changedTouches[0].clientX - swipeStart.x;
    const dy = event.changedTouches[0].clientY - swipeStart.y;
    swipeStart = undefined;
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) move(dx < 0 ? 1 : -1);
  }, { passive: true });
  image.addEventListener('touchcancel', () => { swipeStart = undefined; }, { passive: true });

  dialog.querySelector('.case-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    showStill();
    image.removeAttribute('src');
    const card = activeCard();
    const details = card?.closest('details');
    if (details) details.open = true;
    card?.focus({ preventScroll: true });
    viewerGroup = undefined;
    scheduleMobilePreview();
  });
  video.addEventListener('error', () => {
    if (dialog.open && !video.hidden) status.textContent = 'The video could not load. You can still view the image.';
  });
})();
