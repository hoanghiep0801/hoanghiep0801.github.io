'use strict';

(() => {
  const publicOrigin = 'https://hoanghiep0801.github.io';
  const service = 'https://hoang-hiep-private-portfolio.hoang-hiep-private-portfolio.workers.dev/mode';
  const get = id => document.getElementById(id);
  const grid = document.querySelector('#work .project-grid');
  const count = document.querySelector('#work .project-count');
  const originalCount = grid.querySelectorAll('.project-card').length;
  const toggle = get('private-mode-toggle');
  const status = get('private-mode-status');
  const unlock = get('private-unlock');
  const form = get('private-unlock-form');
  const errorMessage = get('private-unlock-error');
  const password = get('private-password');
  const gallery = get('private-project');
  const artwork = get('private-project-image');
  const caption = get('private-project-caption');
  const previous = get('private-previous');
  const next = get('private-next');

  let mode, activeProject, activeArtwork, attempt, checkTimer, expirationTimer;
  let imageIndex = 0;

  async function request(path, { token, body, signal, keepalive } = {}) {
    const headers = {};
    if (token) headers.Authorization = 'Bearer ' + token;
    if (body) headers['Content-Type'] = 'application/json';
    const response = await fetch(service + path, {
      method: body ? 'POST' : 'GET', headers, body: body && JSON.stringify(body),
      credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', redirect: 'error', signal, keepalive,
    });
    if (!response.ok) {
      const payload = await response.json().catch(() => null);
      throw Object.assign(new Error(payload?.error || 'Private Mode is temporarily unavailable.'), { status: response.status });
    }
    return response;
  }

  function updateToggle(unlocked, extra = 0) {
    toggle.toggleAttribute('data-unlocked', unlocked);
    toggle.querySelector('span').textContent = unlocked ? 'Lock Private Mode' : 'Private Mode';
    if (unlocked) toggle.removeAttribute('aria-haspopup');
    else toggle.setAttribute('aria-haspopup', 'dialog');
    count.textContent = String(originalCount + extra).padStart(2, '0') + ' PROJECTS';
  }

  function lock(message, endSession = false) {
    const saved = mode;
    mode = undefined;
    saved?.controller.abort();
    clearInterval(checkTimer);
    clearTimeout(expirationTimer);
    const hadGallery = gallery.open;
    if (hadGallery) gallery.close();
    clearGallery();
    grid.querySelectorAll('[data-private-project]').forEach(card => card.remove());
    document.body.classList.remove('private-mode-shield');
    updateToggle(false);
    status.textContent = message;
    if (hadGallery) toggle.focus({ preventScroll: true });
    if (saved && endSession) request('/lock', { token: saved.token, body: {}, keepalive: true }).catch(() => {});
  }

  function clearGallery() {
    activeArtwork?.abort();
    activeProject = undefined;
    artwork.replaceChildren();
    caption.textContent = '';
    ['title', 'category', 'description', 'credit', 'position'].forEach(name => {
      get('private-project-' + name).textContent = '';
    });
  }

  async function verifyMode() {
    const saved = mode;
    if (!saved || saved.checking || document.hidden) return;
    saved.checking = true;
    try {
      await request('/session', { token: saved.token, signal: saved.controller.signal });
      if (mode === saved && !document.hidden) document.body.classList.remove('private-mode-shield');
    } catch (error) {
      if (mode === saved) lock(error.status === 401 ? 'Private access has ended. Enter a valid password to unlock it again.' : 'Private Mode locked because the connection was interrupted.');
    } finally {
      saved.checking = false;
    }
  }

  function makeArtwork(bitmap, label, mark) {
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', label);
    const field = canvas.getContext('2d');
    field.drawImage(bitmap, 0, 0);
    const size = Math.max(20, Math.round(Math.min(canvas.width, canvas.height) * .028));
    field.font = '600 ' + size + 'px monospace';
    field.textAlign = 'center';
    field.textBaseline = 'middle';
    field.translate(canvas.width / 2, canvas.height / 2);
    field.rotate(-.28);
    field.fillStyle = 'rgba(255,255,255,.57)';
    field.strokeStyle = 'rgba(0,0,0,.54)';
    field.lineWidth = size / 10;
    for (const y of [-canvas.height * .2, 0, canvas.height * .2]) {
      field.strokeText(mark, 0, y, canvas.width * .75);
      field.fillText(mark, 0, y, canvas.width * .75);
    }
    return canvas;
  }

  async function loadArtwork(image, target, saved, signal) {
    try {
      const response = await request(image.url, { token: saved.token, signal });
      const blob = await response.blob();
      const bitmap = await createImageBitmap(blob);
      try {
        if (!signal.aborted && mode === saved) target.prepend(makeArtwork(bitmap, image.label, saved.watermark));
      } finally {
        bitmap.close();
      }
    } catch (error) {
      if (signal.aborted || mode !== saved) return;
      if (error.status === 401) lock('Private access has ended.');
      else if (target === artwork) caption.textContent = 'Image could not load. Select another image or reopen the project.';
    }
  }

  function showArtwork(index) {
    if (!activeProject || !mode) return;
    activeArtwork?.abort();
    activeArtwork = new AbortController();
    const images = activeProject.images;
    imageIndex = (index + images.length) % images.length;
    previous.disabled = next.disabled = images.length < 2;
    caption.textContent = images[imageIndex].label;
    get('private-project-position').textContent = (imageIndex + 1) + ' / ' + images.length;
    artwork.replaceChildren();
    loadArtwork(images[imageIndex], artwork, mode, activeArtwork.signal);
  }

  function openProject(project) {
    if (!mode) return;
    activeProject = project;
    for (const field of ['title', 'category', 'description', 'credit']) {
      get('private-project-' + field).textContent = project[field];
    }
    gallery.showModal();
    gallery.scrollTop = 0;
    showArtwork(0);
  }

  function makeCard(project, saved) {
    const card = document.createElement('article');
    card.className = 'project-card private-mode-card';
    card.dataset.privateProject = '';
    const cover = document.createElement('button');
    cover.type = 'button';
    cover.className = 'project-image';
    cover.setAttribute('aria-label', 'View ' + project.title);
    const badge = document.createElement('span');
    badge.className = 'image-index';
    badge.textContent = 'PRIVATE PROJECT';
    const arrow = document.createElement('span');
    arrow.className = 'project-open';
    arrow.setAttribute('aria-hidden', 'true');
    arrow.textContent = '↗';
    cover.append(badge, arrow);
    const meta = document.createElement('div');
    meta.className = 'project-meta';
    const info = document.createElement('div');
    const heading = document.createElement('h3');
    const link = document.createElement('button');
    link.type = 'button';
    link.textContent = project.title;
    heading.append(link);
    const category = document.createElement('p');
    category.textContent = project.category;
    info.append(heading, category);
    meta.append(info);
    card.append(cover, meta);
    for (const button of [cover, link]) button.addEventListener('click', () => openProject(project));
    loadArtwork(project.images[0], cover, saved, saved.controller.signal);
    return card;
  }

  toggle.hidden = false;
  toggle.addEventListener('click', () => {
    if (mode) {
      lock('Private Mode locked.', true);
      return;
    }
    if (location.origin !== publicOrigin) {
      const link = document.createElement('a');
      link.href = publicOrigin + '/#work';
      link.textContent = 'Open the published portfolio to unlock private projects ↗';
      status.replaceChildren(link);
      return;
    }
    errorMessage.textContent = '';
    unlock.showModal();
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const submit = form.querySelector('button[type="submit"]');
    const pending = new AbortController();
    attempt = pending;
    submit.disabled = true;
    errorMessage.textContent = '';
    const input = password.value;
    password.value = '';
    try {
      const session = await (await request('/unlock', { body: { password: input }, signal: pending.signal })).json();
      const expiresIn = (session.expiresAt - session.serverTime) * 1000;
      const options = { token: session.token, signal: pending.signal };
      const [identity, listing] = await Promise.all([request('/session', options), request('/projects', options)]);
      const [{ watermark }, { projects }] = await Promise.all([identity.json(), listing.json()]);
      if (pending.signal.aborted || !unlock.open) return;
      const saved = { token: session.token, watermark, controller: new AbortController() };
      mode = saved;
      grid.prepend(...projects.map(project => makeCard(project, saved)));
      updateToggle(true, projects.length);
      status.textContent = projects.length === 1 ? '1 private project unlocked.' : projects.length + ' private projects unlocked.';
      unlock.close();
      checkTimer = setInterval(verifyMode, 30000);
      expirationTimer = setTimeout(() => lock('Private access has expired.'), expiresIn);
      if (document.hidden) document.body.classList.add('private-mode-shield');
    } catch (error) {
      if (!pending.signal.aborted) {
        errorMessage.textContent = error.status ? error.message : 'Could not connect. Please try again.';
        password.focus();
      }
    } finally {
      if (attempt === pending) {
        attempt = undefined;
        submit.disabled = false;
      }
    }
  });

  unlock.querySelector('.private-dialog-close').addEventListener('click', () => unlock.close());
  unlock.addEventListener('close', () => { attempt?.abort(); password.value = ''; });
  gallery.querySelector('.private-dialog-close').addEventListener('click', () => gallery.close());
  gallery.addEventListener('close', () => { if (!gallery.open) clearGallery(); });
  previous.addEventListener('click', () => showArtwork(imageIndex - 1));
  next.addEventListener('click', () => showArtwork(imageIndex + 1));
  gallery.addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    showArtwork(imageIndex + (event.key === 'ArrowRight' ? 1 : -1));
  });
  for (const surface of [grid, gallery]) {
    for (const eventName of ['contextmenu', 'dragstart']) {
      surface.addEventListener(eventName, event => {
        if (event.target.closest('[data-private-project], #private-project')) event.preventDefault();
      });
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (!mode) return;
    if (document.hidden) document.body.classList.add('private-mode-shield');
    else verifyMode();
  });
  window.addEventListener('pagehide', () => {
    attempt?.abort();
    if (mode) lock('');
  });
})();
