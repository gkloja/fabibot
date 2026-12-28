(function () {
  'use strict';
  const api = window.FabiStickerApi;
  const config = window.FABI_FIGURINHAS_CONFIG;
  const $ = selector => document.querySelector(selector);
  const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  const icon = name => '<svg class="icon" aria-hidden="true"><use href="#i-' + name + '"/></svg>';
  const fold = value => String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const favoritesKey = 'fabi_sticker_favorites_v1';
  const favoriteTokenKey = 'fabi_sticker_favorite_token_v1';
  const cartKey = 'fabi_sticker_cart_v1';
  const orderKey = 'fabi_sticker_pending_order_v1';
  const historyKey = 'fabi_sticker_order_history_v1';
  const themeKey = 'fabi_sticker_theme_v1';
  const defaultPriceCents = 15;
  const priceOf = item => Math.max(1, Number(item && item.priceCents) || (item && item.temAudio ? 25 : defaultPriceCents));
  const priceLabel = item => formatMoney(priceOf(item));
  const storeWhatsapp = String(config.storeWhatsapp || '5521975176938').replace(/\D/g, '');
  let favoriteToken = '';
  try { favoriteToken = localStorage.getItem(favoriteTokenKey) || ''; if (!/^[a-zA-Z0-9_-]{16,120}$/.test(favoriteToken)) { favoriteToken = (crypto.randomUUID ? crypto.randomUUID().replace(/-/g, '') : String(Date.now()) + Math.random().toString(36).slice(2)); localStorage.setItem(favoriteTokenKey, favoriteToken); } } catch (_) { favoriteToken = 'anon' + Date.now().toString(36); }
  const boostPlanLabels = { 1: '1 dia', 2: '2 dias', 7: '7 dias', 14: '14 dias', 30: '1 mês' };
  const boostPlanPrices = { 1: 100, 2: 180, 7: 500, 14: 900, 30: 1500 };
  const boostOrderKey = 'fabi_sticker_pending_boost_v1';
  const firstPageSize = matchMedia('(max-width: 760px)').matches ? 12 : config.pageSize;
  const state = { items: [], index: {}, packs: [], packsLoaded: false, boosts: new Map(), catalogMode: 'stickers', filter: 'all', origin: 'official', query: '', category: 'all', sort: 'random', visitOrder: new Map(), limit: firstPageSize, packLimit: firstPageSize, favorites: new Set(), cart: new Set(), current: null, currentPack: null, source: 'loading', loading: false, activeTab: 'preview', toastTimer: null, lastFocused: null, lastPackFocused: null, previewGeneration: 0, mediaGeneration: 0, exampleVideoFailed: false, activeOrderId: '', pollTimer: null, redeemedStatusTimer: null, pollAttempts: 0, pendingQr: '', pendingCopy: '', redeemCode: '', reviewToken: '', reviewProducts: [], reviewedProducts: new Set(), boostOrderId: '', boostPollTimer: null, boostPollAttempts: 0, boostStickerId: '' };
  try {
    const saved = JSON.parse(localStorage.getItem(favoritesKey) || '[]');
    if (Array.isArray(saved)) state.favorites = new Set(saved.filter(id => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(id)).slice(0, 2000));
  } catch (_) { /* Local storage may be disabled. The gallery still works. */ }

  try {
    const savedCart = JSON.parse(localStorage.getItem(cartKey) || '[]');
    if (Array.isArray(savedCart)) state.cart = new Set(savedCart.map(value => {
      if (typeof value !== 'string') return '';
      const match = /^(sticker|pack):([a-zA-Z0-9_-]{1,80})$/.exec(value);
      if (match) return value;
      return /^[a-zA-Z0-9_-]{1,80}$/.test(value) ? 'sticker:' + value : '';
    }).filter(Boolean).slice(0, 40));
  } catch (_) { /* Cart still works for this visit when storage is blocked. */ }

  const formatMoney = cents => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const prefersStill = () => matchMedia('(prefers-reduced-motion: reduce)').matches || Boolean(navigator.connection && navigator.connection.saveData);
  let communityVideoObserver = null;
  let catalogVideoObserver = null;
  let catalogGeneration = 0;
  const syncDialogLock = () => document.body.classList.toggle('modal-open', Boolean(document.querySelector('dialog[open]')));

  function assignVisitOrder(items) {
    return items.map(item => {
      const id = String(item.id);
      if (!state.visitOrder.has(id)) state.visitOrder.set(id, Math.random());
      return Object.assign({}, item, { visitOrder: state.visitOrder.get(id) });
    });
  }

  function toast(message) {
    clearTimeout(state.toastTimer);
    const node = document.createElement('div');
    node.className = 'toast';
    node.textContent = message;
    $('#toastStack').replaceChildren(node);
    state.toastTimer = setTimeout(() => $('#toastStack').replaceChildren(), 4200);
  }

  function updateSavedCount() {
    $('#savedCount').textContent = String(state.favorites.size);
    $('#savedButton').setAttribute('aria-pressed', String(state.filter === 'favorites'));
    if (state.current) {
      const isSaved = state.favorites.has(state.current.id);
      $('#previewSave').setAttribute('aria-pressed', String(isSaved));
      $('#previewSave').innerHTML = icon('heart') + (isSaved ? 'Remover das favoritas' : 'Salvar nas favoritas');
    }
  }

  function persistCart() {
    try { localStorage.setItem(cartKey, JSON.stringify([...state.cart])); } catch (_) { /* Optional persistence. */ }
  }

  function cartSignature() { return [...state.cart].sort().join('|'); }

  function parseCartKey(key) {
    const match = /^(sticker|pack):([a-zA-Z0-9_-]{1,80})$/.exec(String(key || ''));
    return match ? { type: match[1], id: match[2] } : null;
  }

  function packById(id) { return state.packs.find(pack => pack.id === id); }
  function memberIds(pack) { return pack && Array.isArray(pack.stickerIds) ? pack.stickerIds : []; }
  function packMembers(pack) { return memberIds(pack).map(id => state.items.find(item => item.id === id)).filter(Boolean); }
  function packSinglesCents(pack) { return packMembers(pack).reduce((sum, item) => sum + priceOf(item), 0); }
  function packPriceCents(pack) { return Math.round(packSinglesCents(pack) * 0.85); }
  function stickerMedia(item) {
    if (!item) return { media: {}, image: '' };
    const media = api.staticMedia(item, state.index);
    let image = media.poster || '';
    if (!image && state.source === 'live') {
      try { image = api.mediaUrl(item); } catch (_) { /* A missing poster should not break the pack view. */ }
    }
    return { media, image };
  }
  function stickerImageHTML(item, image, className, alt) {
    return image
      ? '<img class="' + escape(className) + '" src="' + escape(image) + '" alt="' + escape(alt || item.nome) + '" loading="lazy" decoding="async" data-sticker-id="' + escape(item.id) + '">'
      : '<span class="pack-sticker-placeholder" aria-hidden="true">' + icon('play') + '</span>';
  }
  function stickerVisualHTML(item, view, className, alt) {
    if (item && item.isAnimated && view.media && view.media.preview) {
      return '<video class="' + escape(className) + '" src="' + escape(view.media.preview) + '"' + (view.image ? ' poster="' + escape(view.image) + '"' : '') + ' muted autoplay loop playsinline preload="auto" aria-label="Prévia animada de ' + escape(alt || item.nome) + '" data-pack-motion></video>';
    }
    return stickerImageHTML(item, view.image, className, alt);
  }
  function startPackMotionVideos(scope) {
    scope.querySelectorAll('video[data-pack-motion]').forEach(video => {
      video.muted = true;
      video.autoplay = true;
      video.loop = true;
      video.playsInline = true;
      try {
        const playback = video.play();
        if (playback && typeof playback.catch === 'function') playback.catch(() => {});
      } catch (_) { /* O pôster continua visível se o navegador impedir a reprodução. */ }
    });
  }
  function startCatalogMotionVideos(scope) {
    const videos = [...scope.querySelectorAll('video[data-catalog-motion]')];
    if (!videos.length) return;
    const activate = video => {
      if (!video.dataset.catalogSrc) return;
      video.muted = true;
      video.autoplay = true;
      video.loop = true;
      video.playsInline = true;
      if (!video.getAttribute('src')) {
        video.src = video.dataset.catalogSrc;
        video.load();
      }
      try {
        const playback = video.play();
        if (playback && typeof playback.catch === 'function') playback.catch(() => {});
      } catch (_) { /* O pôster continua visível se o navegador impedir a reprodução. */ }
    };
    const deactivate = video => {
      if (!video.getAttribute('src')) return;
      video.pause();
      video.removeAttribute('src');
      video.load();
    };
    if (!('IntersectionObserver' in window)) {
      videos.forEach(activate);
      return;
    }
    if (!catalogVideoObserver) catalogVideoObserver = new IntersectionObserver(entries => {
      entries.forEach(entry => entry.isIntersecting ? activate(entry.target) : deactivate(entry.target));
    }, { rootMargin: '60px 0px', threshold: 0.01 });
    videos.forEach(video => catalogVideoObserver.observe(video));
  }
  function disposeCatalogVideos(scope) {
    if (!catalogVideoObserver || !scope) return;
    scope.querySelectorAll('video[data-catalog-motion]').forEach(video => catalogVideoObserver.unobserve(video));
  }
  function catalogMotionHTML(item, media, className, alt, hidden = false) {
    if (!item || !item.isAnimated || prefersStill() || !media || !media.preview) return '';
    const poster = media.poster || '';
    return '<video class="' + escape(className) + '" data-catalog-src="' + escape(media.preview) + '"' + (poster ? ' poster="' + escape(poster) + '"' : '') + ' muted autoplay loop playsinline preload="none"' + (hidden ? ' aria-hidden="true"' : ' aria-label="Prévia animada de ' + escape(alt || item.nome) + '"') + ' data-catalog-motion></video>';
  }
  function cartStickerIds() {
    const ids = new Set();
    state.cart.forEach(key => {
      const entry = parseCartKey(key);
      if (!entry) return;
      if (entry.type === 'sticker') ids.add(entry.id);
      else memberIds(packById(entry.id)).forEach(id => ids.add(id));
    });
    return ids;
  }

  function applyTheme(theme) {
    if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
    else delete document.documentElement.dataset.theme;
    const effective = theme === 'light' || (theme !== 'dark' && matchMedia('(prefers-color-scheme: light)').matches) ? 'light' : 'dark';
    const button = $('#themeToggle');
    if (button) {
      button.setAttribute('aria-label', effective === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro');
      button.setAttribute('title', effective === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro');
      button.innerHTML = icon(effective === 'dark' ? 'sun' : 'moon');
    }
  }

  function restoreTheme() {
    let saved = '';
    try { saved = localStorage.getItem(themeKey) || ''; } catch (_) { /* Optional preference. */ }
    applyTheme(saved === 'light' || saved === 'dark' ? saved : 'system');
  }

  function toggleFavorite(id) {
    if (state.favorites.has(id)) state.favorites.delete(id); else state.favorites.add(id);
    let persisted = true;
    try { localStorage.setItem(favoritesKey, JSON.stringify([...state.favorites])); }
    catch (_) { persisted = false; }
    updateSavedCount();
    api.recordFavorite(id, state.favorites.has(id) ? 'add' : 'remove', favoriteToken).catch(() => {});
    if (state.filter === 'favorites') render();
    else document.querySelectorAll('.card-save').forEach(button => {
      const isSaved = state.favorites.has(button.dataset.id);
      button.setAttribute('aria-pressed', String(isSaved));
      button.setAttribute('aria-label', (isSaved ? 'Remover ' : 'Salvar ') + button.dataset.name + (isSaved ? ' das favoritas' : ' nas favoritas'));
    });
    toast(persisted ? (state.favorites.has(id) ? 'Figurinha salva nas favoritas.' : 'Figurinha removida das favoritas.') : 'Favorita salva só nesta visita. O navegador bloqueou o armazenamento.');
  }

  // Origem da figurinha: oficiais não têm `source`; criações da comunidade
  // recebem `source: 'community'` (e id prefixado `creator_`). Função pura,
  // usada por filteredItems() e pelos testes de filtro por origem.
  function matchOrigin(item, origin) {
    if (origin === 'official') return item.source !== 'community';
    if (origin === 'community') return item.source === 'community';
    return true;
  }

  function catalogCategories() {
    const source = state.catalogMode === 'packs'
      ? state.packs.map(pack => pack.category)
      : state.items.filter(item => matchOrigin(item, state.origin)).map(item => item.categoria);
    return [...new Set(source)].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }

  function filteredItems() {
    const query = fold(state.query.trim());
    return state.items.filter(item => {
      // Destaques pagos permanecem visíveis no topo mesmo quando os filtros ativos os excluiriam.
      if (state.boosts.has(item.id)) return true;
      if (!matchOrigin(item, state.origin)) return false;
      if (state.filter === 'audio' && !item.temAudio) return false;
      if (state.filter === 'no-audio' && item.temAudio) return false;
      if (state.filter === 'animated' && !item.isAnimated) return false;
      if (state.filter === 'favorites' && !state.favorites.has(item.id)) return false;
      if (state.category !== 'all' && item.categoria !== state.category) return false;
      return !query || fold([item.nome, item.id, item.author, item.packname, item.descricao, item.personagem, ...item.tags].join(' ')).includes(query);
    }).sort((a, b) => {
      const boostedA = state.boosts.has(a.id) ? 1 : 0;
      const boostedB = state.boosts.has(b.id) ? 1 : 0;
      if (boostedA !== boostedB) return boostedB - boostedA;
      if (state.sort === 'random') return ((state.boosts.get(b.id)?.startsAt || '').localeCompare(state.boosts.get(a.id)?.startsAt || '')) || (a.visitOrder - b.visitOrder) || a.id.localeCompare(b.id, 'pt-BR', { numeric: true });
      if (state.sort === 'popular') return ((b.compras || 0) * 1000000 + (b.favoritos || 0) * 1000 + (b.visualizacoes || 0)) - ((a.compras || 0) * 1000000 + (a.favoritos || 0) * 1000 + (a.visualizacoes || 0)) || a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true });
      if (state.sort === 'most-purchased') return b.compras - a.compras || a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true });
      if (state.sort === 'most-favorited') return b.favoritos - a.favoritos || a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true });
      if (state.sort === 'name') return a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true });
      const dateA = Date.parse(a.criadoEm) || 0;
      const dateB = Date.parse(b.criadoEm) || 0;
      const dateDiff = state.sort === 'oldest' ? dateA - dateB : dateB - dateA;
      return dateDiff || a.id.localeCompare(b.id, 'pt-BR', { numeric: true });
    });
  }

  function fallbackHTML(message) {
    return '<span class="media-fallback">' + icon('play') + '<span>' + escape(message) + '</span></span>';
  }

  function bindImageFallbacks(scope) {
    scope.querySelectorAll('img[data-sticker-id]').forEach(image => {
      image.addEventListener('error', () => {
        const item = state.items.find(entry => entry.id === image.dataset.stickerId);
        const fallbackUrl = image.dataset.fallback ? new URL(image.dataset.fallback, location.href).href : '';
        if (fallbackUrl && !image.dataset.fallbackUsed && fallbackUrl !== image.src) {
          image.dataset.fallbackUsed = '1';
          image.src = fallbackUrl;
        } else if (item && !image.dataset.retried && (item.source === 'community' || state.source === 'live')) {
          image.dataset.retried = '1';
          const retryUrl = api.mediaUrl(item);
          if (retryUrl && retryUrl !== image.src) {
            image.src = retryUrl;
            return;
          }
          image.replaceWith(Object.assign(document.createElement('span'), { className: 'media-fallback', textContent: 'Prévia indisponível. Abra para ver as opções.' }));
        } else {
          image.replaceWith(Object.assign(document.createElement('span'), { className: 'media-fallback', textContent: 'Prévia indisponível. Abra para ver as opções.' }));
        }
      });
    });
  }

  function communityVideoFallback(video) {
    if (!video.isConnected) return;
    if (communityVideoObserver) communityVideoObserver.unobserve(video);
    const poster = video.getAttribute('poster') || '';
    if (!poster) {
      video.replaceWith(Object.assign(document.createElement('span'), { className: 'media-fallback', textContent: 'Prévia indisponível. Abra para ver as opções.' }));
      return;
    }
    const image = document.createElement('img');
    image.src = poster;
    image.alt = video.dataset.fallbackAlt || '';
    image.loading = 'lazy';
    image.decoding = 'async';
    image.addEventListener('error', () => {
      if (image.isConnected) image.replaceWith(Object.assign(document.createElement('span'), { className: 'media-fallback', textContent: 'Prévia indisponível. Abra para ver as opções.' }));
    }, { once: true });
    video.replaceWith(image);
  }

  function pauseCommunityVideo(video) {
    video.pause();
    video.autoplay = false;
    video.preload = 'none';
    if (video.hasAttribute('src')) {
      video.removeAttribute('src');
      video.load();
    }
  }

  function startCommunityVideo(video) {
    if (!video.isConnected || prefersStill() || document.hidden) { pauseCommunityVideo(video); return; }
    const source = video.dataset.communitySrc || '';
    if (!source) { communityVideoFallback(video); return; }
    if (video.getAttribute('src') !== source) {
      video.preload = 'metadata';
      video.autoplay = true;
      video.setAttribute('src', source);
      video.load();
    }
    if (!video.paused) return;
    try {
      const playback = video.play();
      if (playback && typeof playback.catch === 'function') playback.catch(() => communityVideoFallback(video));
    } catch (_) {
      communityVideoFallback(video);
    }
  }

  function bindCommunityVideos(scope = document) {
    scope.querySelectorAll('video[data-community-video]').forEach(video => {
      if (video.dataset.communityBound) return;
      video.dataset.communityBound = '1';
      video.dataset.communitySrc = video.dataset.communitySrc || video.getAttribute('src') || '';
      video.removeAttribute('src');
      video.muted = true;
      video.loop = true;
      video.autoplay = false;
      video.removeAttribute('autoplay');
      video.playsInline = true;
      video.preload = 'none';
      video.addEventListener('error', () => communityVideoFallback(video), { once: true });
      if (typeof IntersectionObserver !== 'function') {
        communityVideoFallback(video);
        return;
      }
      if (!communityVideoObserver) {
        communityVideoObserver = new IntersectionObserver(entries => {
          entries.forEach(entry => {
            const target = entry.target;
            if (!target.isConnected) { communityVideoObserver.unobserve(target); return; }
            if (entry.isIntersecting && !prefersStill() && !document.hidden) startCommunityVideo(target);
            else pauseCommunityVideo(target);
          });
        }, { rootMargin: '100px 0px', threshold: 0.01 });
      }
      communityVideoObserver.observe(video);
    });
  }

  function disposeCommunityVideos(scope) {
    if (!scope) return;
    scope.querySelectorAll('video[data-community-video]').forEach(video => {
      if (communityVideoObserver) communityVideoObserver.unobserve(video);
      pauseCommunityVideo(video);
    });
  }

  function cardHTML(item) {
    const media = api.staticMedia(item, state.index);
    const communityAnimated = item.source === 'community' && item.isAnimated && Boolean(media.preview) && !prefersStill();
    const animated = item.source !== 'community' && state.source === 'live' && item.isAnimated && Boolean(media.preview) && !prefersStill();
    const image = media.poster || (item.source !== 'community' && state.source === 'live' ? api.mediaUrl(item) : '');
    const isSaved = state.favorites.has(item.id);
    const inCart = state.cart.has('sticker:' + item.id);
    const boosted = state.boosts.has(item.id);
    const fallback = media.poster || '';
    const previewMedia = (communityAnimated || animated)
      ? catalogMotionHTML(item, media, 'community-motion', item.nome, true) + '<span class="watermark" aria-hidden="true">FABI BOT</span>'
      : (image ? '<img src="' + escape(image) + '" alt="' + escape(item.nome) + '" width="360" height="360" loading="lazy" decoding="async" data-sticker-id="' + escape(item.id) + '" data-fallback="' + escape(fallback) + '"><span class="watermark" aria-hidden="true">FABI BOT</span>' : fallbackHTML('Prévia disponível apenas pelo backend.'));
    return '<article class="sticker-card' + (boosted ? ' is-boosted' : '') + '" data-id="' + escape(item.id) + '">' +
      '<button class="card-preview" type="button" data-action="preview" data-id="' + escape(item.id) + '" aria-label="Ver prévia de ' + escape(item.nome) + '">' +
      previewMedia +
      (boosted ? '<span class="boost-card-badge" aria-label="Figurinha em destaque">✦ EM DESTAQUE</span>' : '') +
      '<span class="card-play">' + icon('play') + 'Ver exemplo</span></button>' +
      '<button class="card-save" type="button" data-action="favorite" data-id="' + escape(item.id) + '" data-name="' + escape(item.nome) + '" aria-pressed="' + isSaved + '" aria-label="' + (isSaved ? 'Remover ' : 'Salvar ') + escape(item.nome) + (isSaved ? ' das favoritas' : ' nas favoritas') + '">' + icon('heart') + '</button>' +
      '<div class="card-info"><div class="card-kicker"><span>' + (item.source === 'community' ? '<b class="source-badge community">COMUNIDADE</b>' : '<b class="source-badge official">FABI OFICIAL</b>') + '<span>' + escape(item.id.replace('_', ' #')) + '</span></span><span>' + priceLabel(item) + '</span></div>' +
      '<h3 class="card-title" title="' + escape(item.nome) + '">' + escape(item.nome) + '</h3><p class="card-author">por ' + escape(item.author || 'Fabi Bot') + '</p><div class="card-bottom">'+
      '<span class="audio-badge ' + (item.temAudio ? 'has-audio' : 'no-audio') + '">' + icon(item.temAudio ? 'sound' : 'play') + (item.temAudio ? 'COM SOM' : 'SEM ÁUDIO') + '</span>' +
      '<button class="card-cart-button" type="button" data-action="cart-add" data-id="' + escape(item.id) + '" aria-pressed="' + inCart + '">' + (inCart ? 'No carrinho ✓' : '+ Carrinho') + '</button></div>' +
      '<div class="card-stats"><span>' + icon('eye') + escape(String(item.visualizacoes || 0)) + ' visualizações</span><span>' + icon('heart') + escape(String(item.favoritos || 0)) + '</span><span>' + icon('cart') + escape(String(item.compras || 0)) + '</span></div>' +
      '<div class="card-links"><button class="card-view-button" type="button" data-action="preview" data-id="' + escape(item.id) + '">Ver detalhes' + icon('arrow') + '</button><a class="card-seo-link" href="/figurinhas/' + encodeURIComponent(item.id) + '">Página pública</a><button class="boost-card-mini" type="button" data-action="boost-open" data-id="' + escape(item.id) + '" title="Turbinar esta figurinha">' + (boosted ? '✦ Turbinar +' : '✦ Turbinar') + '</button></div>' +
      '<button class="share-card-action" type="button" data-action="share" data-id="' + escape(item.id) + '">' + (item.source === 'community' ? '🔗 Compartilhar figurinha' : '🔗 Compartilhar e ganhar 20%') + '</button></div></article>';
  }

  function stopHoverVideos() {
    document.querySelectorAll('.card-hover-video').forEach(video => { video.pause(); video.removeAttribute('src'); video.load(); video.remove(); });
  }

  function bindHoverPreviews() {
    if (!matchMedia('(hover: hover) and (pointer: fine)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches || (navigator.connection && navigator.connection.saveData)) return;
    $('#catalogGrid').querySelectorAll('button[data-preview]').forEach(button => {
      let timer;
      let video;
      const stop = () => {
        clearTimeout(timer);
        if (video) { video.pause(); video.removeAttribute('src'); video.load(); video.remove(); video = null; }
      };
      button.addEventListener('mouseenter', () => {
        timer = setTimeout(() => {
          if (!button.isConnected) return;
          video = document.createElement('video');
          video.className = 'card-hover-video';
          video.muted = true;
          video.loop = true;
          video.playsInline = true;
          video.setAttribute('aria-hidden', 'true');
          video.src = button.dataset.preview;
          const currentVideo = video;
          currentVideo.addEventListener('playing', () => currentVideo.classList.add('ready'), { once: true });
          currentVideo.addEventListener('error', stop, { once: true });
          button.appendChild(currentVideo);
          currentVideo.play().catch(stop);
        }, 180);
      });
      button.addEventListener('mouseleave', stop);
    });
  }

  function protectMedia(scope = document) {
    scope.querySelectorAll('video').forEach(video => { video.setAttribute('controlsList', 'nodownload noplaybackrate'); video.setAttribute('disablepictureinpicture', ''); });
  }

  function openTutorial() {
    const dialog = $('#tutorialDialog');
    const video = $('#tutorialVideo');
    if (!dialog || !video) return;
    const primary = api.tutorialUrl();
    video.onerror = () => {
      if (video.dataset.fallbackUsed) return;
      video.dataset.fallbackUsed = '1';
      video.src = '/assets/tutorial-codigo-whatsapp.mp4';
      video.load();
    };
    video.dataset.fallbackUsed = '';
    video.src = primary;
    try { video.poster = api.proxyUrl('/figurinhas_media/tutorial-como-receber.webp'); } catch (_) { video.removeAttribute('poster'); }
    video.load();
    if (!dialog.open) dialog.showModal();
    document.body.classList.add('modal-open');
  }

  function packCollageHTML(pack, cover, coverMedia, image) {
    const members = packMembers(pack);
    const miniatures = members.slice(0, 5).map((item, index) => {
      const itemView = stickerMedia(item);
      return '<span class="pack-cover-sticker pack-cover-sticker--' + ((index % 5) + 1) + '">' + stickerVisualHTML(item, itemView, 'pack-cover-sticker__image', '') + '</span>';
    }).join('');
    const background = image
      ? '<img class="pack-cover-background" src="' + escape(image) + '" alt="" loading="lazy" decoding="async" data-sticker-id="' + escape(cover.id) + '" data-fallback="' + escape(coverMedia.poster || '') + '"><span class="pack-cover-shade" aria-hidden="true"></span>'
      : '<span class="pack-cover-fallback">' + icon('play') + '</span>';
    return '<div class="pack-cover">' + background + '<div class="pack-cover-collage" aria-hidden="true">' + miniatures + '</div><span class="watermark" aria-hidden="true">FABI BOT</span><span class="pack-cover-count">' + memberIds(pack).length + ' figurinhas</span><span class="pack-discount">−15%</span><span class="pack-cover-cta">Ver composição ' + icon('arrow') + '</span></div>';
  }

  function packCardHTML(pack) {
    const members = packMembers(pack);
    const cover = state.items.find(item => item.id === pack.coverId) || members[0];
    const coverView = cover ? stickerMedia(cover) : { media: {}, image: '' };
    const complete = members.length === memberIds(pack).length;
    const regular = complete ? packSinglesCents(pack) : 0;
    const packPrice = Math.round(regular * 0.85);
    const hasAudio = members.some(item => item.temAudio);
    const animated = members.some(item => item.isAnimated);
    const inCart = state.cart.has('pack:' + pack.id);
    const edition = pack.number ? 'Edição ' + pack.number : pack.baseName;
    return '<article class="pack-card" data-action="pack-view" data-pack-id="' + escape(pack.id) + '" tabindex="0" role="button" aria-label="Ver as figurinhas do pack ' + escape(pack.name) + '">' +
      packCollageHTML(pack, cover, coverView.media, coverView.image) +
      '<div class="pack-card-info"><div class="pack-kicker"><span>' + escape(edition) + '</span><span>' + escape(pack.category) + '</span></div>' +
      '<h3>' + escape(pack.name) + '</h3><p class="pack-description">' + escape(pack.description || 'Uma coleção pronta para levar suas reações ao WhatsApp.') + '</p>' +
      '<div class="pack-indicators"><span class="audio-badge ' + (hasAudio ? 'has-audio' : 'no-audio') + '">' + icon(hasAudio ? 'sound' : 'play') + (hasAudio ? 'COM SOM' : 'SEM ÁUDIO') + '</span><span class="pack-motion-badge">' + (animated ? icon('play') + 'ANIMADAS' : 'ESTÁTICAS') + '</span></div>' +
      '<div class="pack-price-details"><span>Soma avulsa <s>' + (complete ? formatMoney(regular) : '—') + '</s></span><span>Economize 15% <b>' + (complete ? '−' + formatMoney(regular - packPrice) : '—') + '</b></span></div>' +
      '<div class="pack-card-bottom"><strong>' + (complete ? formatMoney(packPrice) : '—') + '</strong><button class="card-cart-button" type="button" data-action="pack-add" data-pack-id="' + escape(pack.id) + '" aria-pressed="' + inCart + '"' + (!complete ? ' disabled' : '') + '>' + (inCart ? 'No carrinho ✓' : complete ? '+ Adicionar pack' : 'Itens indisponíveis') + '</button></div></div></article>';
  }

  function packStickerHTML(item, index) {
    const view = stickerMedia(item);
    const badges = [item.temAudio ? 'som' : '', item.isAnimated ? 'animada' : ''].filter(Boolean).join(' · ');
    return '<button class="pack-detail-sticker" type="button" data-action="pack-sticker-preview" data-id="' + escape(item.id) + '" aria-label="Abrir prévia de ' + escape(item.nome) + '"><span class="pack-detail-sticker__media">' + stickerVisualHTML(item, view, 'pack-detail-sticker__image', item.nome) + '<span class="pack-detail-sticker__number">' + String(index + 1).padStart(2, '0') + '</span>' + (item.isAnimated ? '<span class="pack-detail-sticker__motion">' + icon('play') + '</span>' : '') + '</span><strong>' + escape(item.nome) + '</strong><small>' + escape(badges || 'estática') + '</small></button>';
  }

  function renderPacks() {
    $('.type-filters').hidden = true;
    $('.origin-switch').hidden = true;
    $('#sortSelect').parentElement.hidden = true;
    stopHoverVideos();
    const query = fold(state.query.trim());
    const packs = state.packs.filter(pack => {
      if (state.category !== 'all' && pack.category !== state.category) return false;
      return !query || fold([pack.name, pack.baseName, pack.category, pack.description, pack.id].join(' ')).includes(query);
    });
    const visible = packs.slice(0, state.packLimit);
    $('#catalogGrid').hidden = true;
    $('#packGrid').hidden = false;
    $('#packGrid').innerHTML = visible.map(packCardHTML).join('');
    $('#packGrid').setAttribute('aria-busy', String(!state.packsLoaded));
    $('#catalogEmpty').hidden = true;
    $('#packEmpty').hidden = packs.length !== 0;
    $('#loadMoreButton').hidden = packs.length <= state.packLimit;
    $('#loadMoreButton').innerHTML = 'Ver mais packs' + icon('arrow');
    $('#searchClear').hidden = !state.query;
    $('#resultCount').textContent = packs.length === 1 ? '1 pack encontrado' : packs.length + ' packs encontrados';
    if (packs.length > state.packLimit) $('#resultCount').textContent += ' · mostrando ' + visible.length;
    const emptyTitle = $('#packEmpty').querySelector('h3');
    const emptyDescription = $('#packEmpty').querySelector('p');
    if (!state.packs.length) {
      emptyTitle.textContent = 'Nenhum pack publicado por enquanto.';
      emptyDescription.textContent = 'Estamos preparando coleções especiais. Enquanto isso, monte seu carrinho com figurinhas avulsas.';
    } else {
      emptyTitle.textContent = 'Nenhum pack com esses filtros.';
      emptyDescription.textContent = 'Tente outra busca ou categoria para encontrar uma coleção.';
    }
    document.querySelectorAll('[data-catalog-tab]').forEach(button => {
      const active = button.dataset.catalogTab === state.catalogMode;
      if (button.matches('[role="tab"]')) { button.classList.toggle('active', active); button.setAttribute('aria-selected', String(active)); }
    });
    bindImageFallbacks($('#packGrid'));
    startPackMotionVideos($('#packGrid'));
    updateCartButtons();
    updateSavedCount();
  }

  function updatePackDialogAction() {
    const button = $('#packDialogAdd');
    const pack = state.currentPack;
    if (!button || !pack) return;
    const complete = packMembers(pack).length === memberIds(pack).length;
    const inCart = state.cart.has('pack:' + pack.id);
    button.disabled = !complete || inCart;
    button.textContent = inCart ? 'No carrinho ✓' : complete ? 'Adicionar pack ao carrinho' : 'Itens indisponíveis';
    button.setAttribute('aria-pressed', String(inCart));
  }

  function openPack(id) {
    const pack = packById(id);
    const dialog = $('#packDialog');
    if (!pack || !dialog) return;
    if ($('#previewDialog')?.open) $('#previewDialog').close();
    state.currentPack = pack;
    state.lastPackFocused = document.activeElement;
    const members = packMembers(pack);
    const ids = memberIds(pack);
    const complete = members.length === ids.length;
    const hasAudio = members.some(item => item.temAudio);
    const animated = members.some(item => item.isAnimated);
    $('#packDialogTitle').textContent = pack.name;
    $('#packDialogMeta').textContent = members.length + ' de ' + ids.length + ' figurinhas disponíveis' + (pack.category ? ' · ' + pack.category : '');
    $('#packDialogDescription').textContent = pack.description || 'Uma coleção pronta para levar suas reações ao WhatsApp.';
    $('#packDialogBadges').innerHTML = '<span>' + icon(hasAudio ? 'sound' : 'play') + (hasAudio ? 'Com áudio' : 'Sem áudio') + '</span><span>' + (animated ? icon('play') + 'Animadas' : 'Estáticas') + '</span><span>−15% no pack</span>';
    $('#packDialogShowcase').innerHTML = members.length ? members.map(packStickerHTML).join('') : '<div class="pack-dialog-empty">As figurinhas deste pack ainda estão sendo preparadas.</div>';
    $('#packDialogAvailability').textContent = complete ? 'Toque em uma miniatura para abrir a prévia individual.' : 'Algumas figurinhas ainda não estão disponíveis na vitrine.';
    $('#packDialogPrice').textContent = complete ? formatMoney(packPriceCents(pack)) : '—';
    $('#packDialogAdd').dataset.packId = pack.id;
    updatePackDialogAction();
    bindImageFallbacks($('#packDialogShowcase'));
    startPackMotionVideos($('#packDialogShowcase'));
    if (!dialog.open) dialog.showModal();
    document.body.classList.add('modal-open');
    $('#closePack').focus();
  }

  function closePack() {
    syncDialogLock();
    const focused = state.lastPackFocused;
    state.currentPack = null;
    state.lastPackFocused = null;
    if (focused && focused.isConnected) focused.focus();
  }

  function render() {
    if (state.catalogMode === 'packs') { renderPacks(); return; }
    $('#catalogGrid').hidden = false;
    $('#packGrid').hidden = true;
    $('#packEmpty').hidden = true;
    $('.type-filters').hidden = false;
    $('.origin-switch').hidden = false;
    syncOriginButtons();
    $('#sortSelect').parentElement.hidden = false;
    document.querySelectorAll('[data-catalog-tab]').forEach(button => {
      if (button.matches('[role="tab"]')) { button.classList.toggle('active', button.dataset.catalogTab === 'stickers'); button.setAttribute('aria-selected', String(button.dataset.catalogTab === 'stickers')); }
    });
    stopHoverVideos();
    const items = filteredItems();
    const visible = items.slice(0, state.limit);
    const grid = $('#catalogGrid');
    disposeCommunityVideos(grid);
    disposeCatalogVideos(grid);
    grid.innerHTML = visible.map(cardHTML).join('');
    grid.setAttribute('aria-busy', String(state.loading));
    $('#catalogEmpty').hidden = items.length !== 0;
    $('#loadMoreButton').hidden = items.length <= state.limit;
    $('#loadMoreButton').innerHTML = 'Ver mais figurinhas' + icon('arrow');
    $('#searchClear').hidden = !state.query;
    $('#resultCount').textContent = items.length === 1 ? '1 figurinha encontrada' : items.length + ' figurinhas encontradas';
    if (items.length > state.limit) $('#resultCount').textContent += ' · mostrando ' + visible.length;
    document.querySelectorAll('[data-filter]').forEach(button => {
      const active = button.dataset.filter === state.filter;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    if (state.source === 'error' && !state.items.length) {
      $('#emptyTitle').textContent = 'O catálogo não respondeu.';
      $('#emptyDescription').textContent = 'Confira a conexão do backend e tente atualizar a galeria. Nenhum pedido foi enviado.';
      $('#resetButton').hidden = true;
    } else if (!state.items.length) {
      $('#emptyTitle').textContent = 'O catálogo ainda está vazio.';
      $('#emptyDescription').textContent = 'O catálogo do bot ainda não tem figurinhas para exibir.';
      $('#resetButton').hidden = true;
    } else {
      $('#emptyTitle').textContent = state.filter === 'favorites' ? 'Sua coleção começa com um coração.' : 'Nenhuma reação com esse filtro.';
      $('#emptyDescription').textContent = state.filter === 'favorites' ? 'Salve uma figurinha no coração do cartão. Se você já salvou, confira a busca e a categoria.' : 'Tente outro nome, ID, tag ou categoria.';
      $('#resetButton').hidden = false;
    }
    updateSavedCount();
    bindImageFallbacks(grid);
    startCatalogMotionVideos(grid);
    bindCommunityVideos(grid);
    protectMedia(grid);
    updateCartButtons();
  }

  function renderPopularity() {
    const target = $('#popularityLeaders');
    if (!target) return;
    disposeCommunityVideos(target);
    disposeCatalogVideos(target);
    const metrics = [
      { key: 'compras', label: 'Mais compradas', icon: 'cart' },
      { key: 'favoritos', label: 'Mais queridas', icon: 'heart' },
      { key: 'visualizacoes', label: 'Mais vistas', icon: 'eye' }
    ];
    target.innerHTML = metrics.map(metric => {
      const item = [...state.items].sort((a, b) => (Number(b[metric.key]) || 0) - (Number(a[metric.key]) || 0))[0];
      if (!item) return '<div class="popularity-leader is-empty"><small>' + metric.label + '</small><b>Ainda começando</b></div>';
      const media = api.staticMedia(item, state.index);
      const poster = String(media.poster || (item.source === 'community' ? '' : (state.source === 'live' ? api.mediaUrl(item) : '')));
      let thumbnail = '<span class="popularity-leader__media" aria-hidden="true">' + icon('play') + '</span>';
      if (!prefersStill() && item.isAnimated && media.preview) {
        thumbnail = '<span class="popularity-leader__media">' + catalogMotionHTML(item, media, 'community-motion', item.nome, true) + '</span>';
      } else if (!poster && !prefersStill() && state.source === 'live' && item.isAnimated) {
        thumbnail = '<span class="popularity-leader__media"><img src="' + escape(api.mediaUrl(item)) + '"' + (poster ? ' data-fallback="' + escape(poster) + '"' : '') + ' alt="" loading="lazy" decoding="async" data-sticker-id="' + escape(item.id) + '"></span>';
      } else if (poster) {
        thumbnail = '<span class="popularity-leader__media"><img src="' + escape(poster) + '" alt="" loading="lazy" decoding="async"></span>';
      }
      const amount = Number(item[metric.key]) || 0;
      const unit = metric.key === 'compras' ? 'compras' : metric.key === 'favoritos' ? 'corações' : 'visualizações';
      const description = metric.label + ': ' + item.nome + ', ' + amount + ' ' + unit;
      return '<button class="popularity-leader" type="button" data-action="preview" data-id="' + escape(item.id) + '" aria-label="' + escape(description) + '" title="' + escape(item.nome) + '">' +
        '<span class="popularity-leader__icon">' + icon(metric.icon) + '</span>' + thumbnail +
        '<span class="popularity-leader__copy"><small>' + metric.label + '</small><em>' + escape(String(amount)) + ' ' + unit + '</em></span></button>';
    }).join('');
    bindCommunityVideos(target);
    startCatalogMotionVideos(target);
    bindImageFallbacks(target);
  }

  function renderHero() {
    const boosted = [...state.boosts.values()]
      .map(boost => state.items.find(item => item.id === boost.id))
      .filter(Boolean)
      .slice(0, 2);
    const recent = state.items
      .filter(item => item.source !== 'community')
      .map((item, index) => {
        const createdAt = Date.parse(item.criadoEm || '');
        return { item, index, createdAt: Number.isFinite(createdAt) ? createdAt : null };
      })
      .sort((a, b) => {
        if (a.createdAt === null && b.createdAt !== null) return 1;
        if (a.createdAt !== null && b.createdAt === null) return -1;
        if (a.createdAt !== null && b.createdAt !== null && a.createdAt !== b.createdAt) {
          return b.createdAt - a.createdAt;
        }
        return a.index - b.index;
      })
      .slice(0, 2)
      .map(entry => entry.item);
    const selected = boosted.length ? boosted : recent;
    const collage = $('#heroCollage');
    disposeCommunityVideos(collage);
    disposeCatalogVideos(collage);
    if (!selected.length) {
      collage.innerHTML = '<div class="hero-card hero-card-main">' + fallbackHTML('O próximo play vem do catálogo.') + '</div>';
    } else {
      collage.innerHTML = selected.map((item, position) => {
        const media = api.staticMedia(item, state.index);
        const communityMotion = item.source === 'community' && item.isAnimated && Boolean(media.preview) && !prefersStill();
        const animated = item.source !== 'community' && state.source === 'live' && item.isAnimated && Boolean(media.preview) && !prefersStill();
        const image = media.poster || (item.source !== 'community' && state.source === 'live' ? api.mediaUrl(item) : '');
        const fallback = media.poster || '';
        const previewMedia = (communityMotion || animated)
          ? catalogMotionHTML(item, media, 'community-motion', item.nome, true) + '<span class="watermark" aria-hidden="true">FABI BOT</span>'
          : (image ? '<img src="' + escape(image) + '" alt="' + escape(item.nome) + '" width="360" height="360" loading="eager" data-sticker-id="' + escape(item.id) + '" data-fallback="' + escape(fallback) + '"><span class="watermark" aria-hidden="true">FABI BOT</span>' : fallbackHTML(item.nome));
        return '<button class="hero-card ' + (position ? 'hero-card-back' : 'hero-card-main') + (state.boosts.has(item.id) ? ' hero-card--boosted' : '') + '" type="button" data-action="preview" data-id="' + escape(item.id) + '" aria-label="Ver ' + escape(item.nome) + '">' +
          previewMedia +
          (state.boosts.has(item.id) ? '<span class="hero-boost-badge">✦ TURBINADA</span>' : '') +
          '<span class="hero-card-label">' + priceLabel(item) + ' · ' + (item.temAudio ? 'COM SOM' : 'SEM ÁUDIO') + '</span></button>';
      }).join('');
      bindImageFallbacks(collage);
      startCatalogMotionVideos(collage);
      bindCommunityVideos(collage);
    }
    // Números reais do catálogo carregado (nada de snapshot aqui): total,
    // oficiais (sem `source`) e packs publicados.
    const officialCount = state.items.filter(item => item.source !== 'community').length;
    const packCount = state.packs.length;
    $('#heroCount').textContent = state.items.length
      ? state.items.length + ' figurinhas · ' + officialCount + ' oficiais' + (packCount ? ' · ' + packCount + (packCount === 1 ? ' pack' : ' packs') : '')
      : 'Seu próximo meme está aqui';
    $('#surpriseButton').disabled = !state.items.length;
  }

  async function loadCatalog() {
    if (state.loading) return;
    state.visitOrder.clear();
    const requestGeneration = ++catalogGeneration;
    state.loading = true;
    $('#reloadButton').disabled = true;
    $('#connectionBox').className = 'connection-box loading';
    $('#connectionText').textContent = state.items.length ? 'Atualizando o catálogo ao vivo…' : 'Carregando a vitrine rápida…';
    $('#catalogGrid').setAttribute('aria-busy', 'true');
    const params = new URLSearchParams(location.search);
    const querySticker = params.get('sticker');
    const openBoostOnLoad = params.get('boost') === '1';
    const pathParts = location.pathname.replace(/\/+$/, '').split('/').filter(Boolean);
    const pathSticker = pathParts.length >= 2 && pathParts[0].toLowerCase() === 'figurinhas' ? decodeURIComponent(pathParts[1]) : '';
    const rawRequestedSticker = String(querySticker || pathSticker || '').trim();
    const requestedSticker = rawRequestedSticker.startsWith('creator_') || !rawRequestedSticker.startsWith('cria_')
      ? rawRequestedSticker
      : 'creator_' + rawRequestedSticker;
    let requestedStickerOpened = false;
    let liveDone = false;
    const renderLoadedCatalog = (result) => {
      const communityCount = state.items.filter(item => item.source === 'community').length;
      const time = new Date(result.loadedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      $('#connectionBox').className = 'connection-box ' + (result.source === 'snapshot' ? 'warning' : result.source === 'error' ? 'error' : '');
      $('#connectionText').textContent = result.source === 'live' ? 'Conectado ao bot · ' + state.items.length + ' figurinhas (' + communityCount + ' da comunidade) · atualizado às ' + time : result.source === 'snapshot' ? 'Catálogo de prévias do site · não está ao vivo. ' + result.error : 'Falha de conexão. ' + result.error;
      const select = $('#categorySelect');
      const categories = catalogCategories();
      select.innerHTML = '<option value="all">Todas as categorias</option>' + categories.map(category => '<option value="' + escape(category) + '">' + escape(category.charAt(0).toUpperCase() + category.slice(1)) + '</option>').join('');
      if (!categories.includes(state.category)) state.category = 'all';
      select.value = state.category;
      render();
      renderPopularity();
      renderHero();
      renderCart();
    };
    const maybeOpenRequested = () => {
      if (!requestedStickerOpened && requestedSticker && state.items.some(item => item.id === requestedSticker)) {
        if (openBoostOnLoad) openBoost(requestedSticker);
        else openPreview(requestedSticker);
        requestedStickerOpened = true;
      }
    };
    // Packs, boosts e comunidade não seguram a primeira vitrine.
    const packsRequest = api.packs().catch(() => []);
    const boostsRequest = api.activeBoosts().catch(() => []);
    const communityRequest = api.creatorCatalog().catch(() => []);
    const indexRequest = api.mediaIndex().catch(() => ({}));
    indexRequest.then(index => { if (requestGeneration === catalogGeneration) state.index = index; });
    // 1) Vitrine rápida do snapshot local (pré-carregado) enquanto o bot responde.
    const catalogRequest = api.catalog(snapshotItems => {
      if (requestGeneration !== catalogGeneration || liveDone || state.items.length) return;
      state.items = assignVisitOrder(snapshotItems);
      state.source = 'snapshot';
      indexRequest.then(index => {
        if (requestGeneration !== catalogGeneration || liveDone) return;
        state.index = index;
        renderLoadedCatalog({ source: 'snapshot', loadedAt: Date.now(), error: 'Atualizando ao vivo…' });
        $('#connectionText').textContent = 'Vitrine rápida carregada · atualizando preços e novidades ao vivo…';
        maybeOpenRequested();
      });
    });
    // 2) Catálogo ao vivo substitui o snapshot assim que chega.
    const [result, index] = await Promise.all([catalogRequest, indexRequest]);
    if (requestGeneration !== catalogGeneration) return;
    liveDone = true;
    const communityKept = state.items.filter(item => item.source === 'community');
    state.items = assignVisitOrder(result.items.concat(communityKept));
    state.index = index;
    state.source = result.source;
    state.loading = false;
    $('#reloadButton').disabled = false;
    renderLoadedCatalog(result);
    maybeOpenRequested();
    if (params.get('carrinho') === '1') openCart();
    packsRequest.then(packs => {
      if (requestGeneration !== catalogGeneration) return;
      state.packs = packs;
      state.packsLoaded = true;
      renderHero();
      renderCart();
      if (state.catalogMode === 'packs') render();
      const requestedPack = params.get('pack');
      if (!requestedStickerOpened && requestedPack && state.packs.some(pack => pack.id === requestedPack)) openPack(requestedPack);
    });
    boostsRequest.then(boosts => {
      if (requestGeneration !== catalogGeneration) return;
      state.boosts = new Map(boosts.filter(boost => boost && typeof boost.id === 'string' && Number.isFinite(Date.parse(boost.endsAt)) && Date.parse(boost.endsAt) > Date.now()).map(boost => [boost.id, boost]));
      if (state.boosts.size) { render(); renderHero(); }
    });
    communityRequest.then(community => {
      if (requestGeneration !== catalogGeneration || !community.length) return;
      const aplicar = () => {
        if (requestGeneration !== catalogGeneration) return;
        state.items = assignVisitOrder(state.items.filter(item => item.source !== 'community').concat(community));
        renderLoadedCatalog(result);
        maybeOpenRequested();
      };
      // Comunidade entra depois da primeira pintura, sem travar a loja oficial.
      if (state.origin === 'official' && 'requestIdleCallback' in window) requestIdleCallback(aplicar, { timeout: 2500 });
      else aplicar();
    });
  }

  function setFilter(filter) {
    state.catalogMode = 'stickers';
    state.filter = filter;
    state.category = 'all';
    const categories = catalogCategories();
    $('#categorySelect').innerHTML = '<option value="all">Todas as categorias</option>' + categories.map(category => '<option value="' + escape(category) + '">' + escape(category.charAt(0).toUpperCase() + category.slice(1)) + '</option>').join('');
    $('#categorySelect').value = 'all';
    state.limit = firstPageSize;
    render();
  }

  function syncOriginButtons() {
    document.querySelectorAll('[data-origin]').forEach(button => {
      const active = button.dataset.origin === state.origin;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }

  function setOrigin(origin) {
    if (origin !== 'official' && origin !== 'community' && origin !== 'all') return;
    state.origin = origin;
    state.category = 'all';
    state.limit = firstPageSize;
    const categories = catalogCategories();
    $('#categorySelect').innerHTML = '<option value="all">Todas as categorias</option>' + categories.map(category => '<option value="' + escape(category) + '">' + escape(category.charAt(0).toUpperCase() + category.slice(1)) + '</option>').join('');
    $('#categorySelect').value = 'all';
    syncOriginButtons();
    render();
  }

  function stopMedia() {
    const container = $('#previewMedia');
    disposeCommunityVideos(container);
    container.querySelectorAll('video').forEach(video => { video.pause(); video.removeAttribute('src'); video.load(); });
    container.querySelectorAll('audio').forEach(audio => { audio.pause(); audio.removeAttribute('src'); audio.load(); });
  }

  function showPreviewMedia(tab) {
    const item = state.current;
    if (!item) return;
    const mediaGeneration = ++state.mediaGeneration;
    stopMedia();
    state.activeTab = tab;
    const media = api.staticMedia(item, state.index);
    const container = $('#previewMedia');
    container.replaceChildren();
    container.classList.remove('has-whatsapp-demo');
    $('#previewTab').classList.toggle('active', tab === 'preview');
    $('#previewTab').setAttribute('aria-pressed', String(tab === 'preview'));
    $('#exampleTab').classList.toggle('active', tab === 'example');
    $('#exampleTab').setAttribute('aria-pressed', String(tab === 'example'));
    // O vídeo de exemplo (gravado com /salvarexemplo ou gerado pelo bot) sempre
    // tem prioridade: é nele que a figurinha e o áudio aparecem juntos.
    if (tab === 'example' && media.example && !state.exampleVideoFailed) {
      const video = document.createElement('video');
      video.controls = true;
      video.controlsList = 'nodownload noplaybackrate';
      video.disablePictureInPicture = true;
      video.playsInline = true;
      video.autoplay = true;
      video.loop = true;
      video.muted = false;
      video.preload = 'auto';
      video.src = media.example;
      if (media.poster) video.poster = media.poster;
      video.setAttribute('aria-label', 'Vídeo da figurinha no WhatsApp com o áudio original');
      const soundButton = document.createElement('button');
      soundButton.type = 'button';
      soundButton.className = 'preview-sound-toggle';
      soundButton.innerHTML = icon('sound') + '<span>Ouvir com som</span>';
      soundButton.setAttribute('aria-label', 'Reproduzir o exemplo com o áudio original');
      const audioLongo = Number(item.audioSeconds) > 16;
      const audioNote = audioLongo
        ? 'Figurinha e áudio original reproduzindo juntos; o exemplo usa os primeiros 15 s do áudio.'
        : 'Figurinha e áudio original reproduzindo juntos, como no WhatsApp.';
      const mutedNote = audioLongo
        ? 'Exemplo no WhatsApp com a figurinha e os primeiros 15 s do áudio original. Toque em “Ouvir com som” para escutar.'
        : 'Exemplo no WhatsApp com a figurinha e o áudio original. Toque em “Ouvir com som” para escutar.';
      const markAudioPlaying = () => {
        if (video.muted) return false;
        soundButton.remove();
        $('#previewMediaNote').textContent = audioNote;
        return true;
      };
      const fallBackToMuted = () => {
        video.muted = true;
        video.autoplay = true;
        $('#previewMediaNote').textContent = mutedNote;
        try {
          const mutedPlayback = video.play();
          if (mutedPlayback && typeof mutedPlayback.catch === 'function') mutedPlayback.catch(() => {});
        } catch (_) { /* Os controles continuam disponíveis mesmo sem autoplay. */ }
      };
      soundButton.addEventListener('click', () => {
        video.muted = false;
        try { video.currentTime = 0; } catch (_) { /* O vídeo pode ainda não ter metadados. */ }
        const playback = video.play();
        if (playback && typeof playback.then === 'function') playback.then(markAudioPlaying).catch(() => { $('#previewMediaNote').textContent = 'Toque novamente em “Ouvir com som” para liberar o áudio.'; });
        else markAudioPlaying();
      });
      video.addEventListener('error', () => {
        if (state.current !== item || state.activeTab !== tab || state.mediaGeneration !== mediaGeneration || !container.contains(video)) return;
        if (item.temAudio && item.arquivoAudio) {
          state.exampleVideoFailed = true;
          showPreviewMedia('example');
          return;
        }
        showPreviewMedia('preview');
        $('#previewMediaNote').textContent = 'Não foi possível carregar o vídeo de exemplo; a figurinha animada continua disponível.';
      }, { once: true });
      container.appendChild(video);
      container.appendChild(soundButton);
      const watermark = document.createElement('span');
      watermark.className = 'watermark video-watermark';
      watermark.setAttribute('aria-hidden', 'true');
      watermark.textContent = 'FABI BOT';
      container.appendChild(watermark);
      $('#previewMediaNote').textContent = 'Tentando iniciar com o áudio original…';
      try {
        const playback = video.play();
        if (playback && typeof playback.then === 'function') playback.then(markAudioPlaying).catch(fallBackToMuted);
        else markAudioPlaying();
      } catch (_) { fallBackToMuted(); }
      return;
    }
    if (tab === 'example' && item.temAudio && item.arquivoAudio) {
      const chat = document.createElement('div');
      chat.className = 'whatsapp-demo';
      chat.setAttribute('role', 'group');
      chat.setAttribute('aria-label', 'Demonstração simulada de figurinha animada com áudio');

      const header = document.createElement('div');
      header.className = 'whatsapp-demo__header';
      const avatar = document.createElement('span');
      avatar.className = 'whatsapp-demo__avatar';
      avatar.textContent = 'F';
      const headerText = document.createElement('span');
      headerText.className = 'whatsapp-demo__header-text';
      const headerTitle = document.createElement('strong');
      headerTitle.textContent = 'Conversa';
      const headerSubtitle = document.createElement('small');
      headerSubtitle.textContent = 'prévia simulada';
      headerText.append(headerTitle, headerSubtitle);
      header.append(avatar, headerText);

      const body = document.createElement('div');
      body.className = 'whatsapp-demo__body';
      const date = document.createElement('span');
      date.className = 'whatsapp-demo__date';
      date.textContent = 'HOJE · DEMONSTRAÇÃO';
      const bubble = document.createElement('div');
      bubble.className = 'whatsapp-demo__bubble';
      const stickerWrap = document.createElement('div');
      stickerWrap.className = 'whatsapp-demo__sticker-wrap';
      const image = document.createElement('img');
      image.className = 'whatsapp-demo__sticker';
      image.src = api.mediaUrl(item);
      image.alt = 'Figurinha animada: ' + item.nome;
      image.addEventListener('error', () => {
        if (state.current === item && state.activeTab === tab && state.mediaGeneration === mediaGeneration && container.contains(image)) {
          $('#previewMediaNote').textContent = 'Não foi possível carregar o WebP original nesta demonstração.';
        }
      }, { once: true });
      const watermark = document.createElement('span');
      watermark.className = 'watermark whatsapp-demo__watermark';
      watermark.setAttribute('aria-hidden', 'true');
      watermark.textContent = 'FABI BOT';
      stickerWrap.append(image, watermark);

      const audioLabel = document.createElement('span');
      audioLabel.className = 'whatsapp-demo__audio-label';
      audioLabel.textContent = 'SOM ORIGINAL' + (item.audioSeconds ? ' · ' + item.audioSeconds.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' s' : '');
      const player = document.createElement('div');
      player.className = 'whatsapp-demo__player';
      const playButton = document.createElement('button');
      playButton.className = 'whatsapp-demo__play';
      playButton.type = 'button';
      const setPlayButton = (playing, label) => {
        playButton.innerHTML = (playing ? '<span class="whatsapp-demo__pause-icon" aria-hidden="true">Ⅱ</span>' : icon('play')) + '<span>' + label + '</span>';
        playButton.setAttribute('aria-label', label);
      };
      setPlayButton(false, 'Ouvir áudio');
      const progress = document.createElement('input');
      progress.className = 'whatsapp-demo__progress';
      progress.type = 'range';
      progress.min = '0';
      progress.max = '1000';
      progress.value = '0';
      progress.disabled = true;
      progress.setAttribute('aria-label', 'Progresso do áudio');
      const time = document.createElement('output');
      time.className = 'whatsapp-demo__time';
      time.setAttribute('aria-live', 'off');
      const formatTime = value => {
        const seconds = Math.max(0, Math.floor(Number(value) || 0));
        return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
      };
      const audio = document.createElement('audio');
      audio.preload = 'metadata';
      audio.autoplay = true;
      audio.src = api.mediaUrl(item, 'audio');
      audio.hidden = true;
      audio.tabIndex = -1;
      audio.setAttribute('aria-hidden', 'true');
      const syncProgress = () => {
        const duration = Number.isFinite(audio.duration) ? audio.duration : (Number(item.audioSeconds) || 0);
        const current = Number(audio.currentTime) || 0;
        progress.value = String(duration > 0 ? Math.round(Math.min(1, current / duration) * 1000) : 0);
        progress.disabled = !Number.isFinite(audio.duration) || audio.duration <= 0;
        time.textContent = formatTime(current) + ' / ' + formatTime(duration);
      };
      playButton.addEventListener('click', () => {
        if (!audio.paused) { audio.pause(); return; }
        const playback = audio.play();
        if (playback && typeof playback.catch === 'function') playback.catch(() => {
          if (state.current === item && state.activeTab === tab && state.mediaGeneration === mediaGeneration && container.contains(audio)) {
            setPlayButton(false, 'Tentar novamente');
            $('#previewMediaNote').textContent = 'O navegador bloqueou a reprodução. Toque em “Tentar novamente” para ouvir o áudio original.';
          }
        });
      });
      progress.addEventListener('input', () => {
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          audio.currentTime = (Number(progress.value) / 1000) * audio.duration;
          syncProgress();
        }
      });
      audio.addEventListener('loadedmetadata', syncProgress);
      audio.addEventListener('durationchange', syncProgress);
      audio.addEventListener('timeupdate', syncProgress);
      audio.addEventListener('play', () => {
        setPlayButton(true, 'Pausar áudio');
        if (state.current === item && state.activeTab === tab && state.mediaGeneration === mediaGeneration && container.contains(audio)) {
          $('#previewMediaNote').textContent = 'Áudio original reproduzindo junto com o WebP animado.';
        }
      });
      audio.addEventListener('pause', () => setPlayButton(false, audio.ended ? 'Ouvir novamente' : 'Ouvir áudio'));
      audio.addEventListener('ended', () => { syncProgress(); setPlayButton(false, 'Ouvir novamente'); });
      audio.addEventListener('error', () => {
        if (state.current === item && state.activeTab === tab && state.mediaGeneration === mediaGeneration && container.contains(audio)) {
          playButton.disabled = true;
          setPlayButton(false, 'Áudio indisponível');
          $('#previewMediaNote').textContent = 'A animação está disponível, mas o navegador não conseguiu reproduzir o áudio OGG/Opus.';
        }
      }, { once: true });
      player.append(playButton, progress, time, audio);

      bubble.append(stickerWrap, audioLabel, player);
      body.append(date, bubble);
      const footer = document.createElement('div');
      footer.className = 'whatsapp-demo__footer';
      footer.textContent = 'SIMULAÇÃO · WEBP + ÁUDIO ORIGINAIS';
      chat.append(header, body, footer);
      container.classList.add('has-whatsapp-demo');
      container.appendChild(chat);
      syncProgress();
      $('#previewMediaNote').textContent = 'Tentando iniciar a figurinha e o áudio original juntos…';
      try {
        const playback = audio.play();
        if (playback && typeof playback.then === 'function') {
          playback.then(() => {
            if (state.current === item && state.activeTab === tab && state.mediaGeneration === mediaGeneration && container.contains(audio)) {
              $('#previewMediaNote').textContent = 'Figurinha e áudio original reproduzindo juntos, como no WhatsApp.';
            }
          }).catch(() => {
            if (state.current === item && state.activeTab === tab && state.mediaGeneration === mediaGeneration && container.contains(audio)) {
              $('#previewMediaNote').textContent = 'O navegador bloqueou o áudio automático. Toque em “Ouvir áudio” para iniciar.';
            }
          });
        }
      } catch (_) {
        $('#previewMediaNote').textContent = 'O navegador bloqueou o áudio automático. Toque em “Ouvir áudio” para iniciar.';
      }
      return;
    }
    // A prévia oficial em MP4 é mais nítida que o WebP animado em telas grandes.
    if (tab === 'preview' && item.source !== 'community' && media.preview && item.isAnimated) {
      const video = document.createElement('video');
      video.muted = true;
      video.loop = true;
      video.autoplay = true;
      video.playsInline = true;
      video.preload = 'auto';
      video.src = media.preview;
      if (media.poster) video.poster = media.poster;
      video.setAttribute('aria-label', 'Figurinha original em animação: ' + item.nome);
      video.addEventListener('error', () => {
        if (state.current !== item || state.activeTab !== tab || state.mediaGeneration !== mediaGeneration || !container.contains(video)) return;
        showPreviewMedia('preview');
      }, { once: true });
      container.appendChild(video);
      const watermark = document.createElement('span');
      watermark.className = 'watermark video-watermark';
      watermark.setAttribute('aria-hidden', 'true');
      watermark.textContent = 'FABI BOT';
      container.appendChild(watermark);
      try {
        const playback = video.play();
        if (playback && typeof playback.catch === 'function') playback.catch(() => {});
      } catch (_) { /* A prévia continua visível pelo pôster. */ }
      $('#previewMediaNote').textContent = item.isAnimated ? 'Figurinha original em loop. A marca-d’água aparece apenas nesta prévia.' : 'Prévia estática da figurinha original.';
      return;
    }
    if (item.source === 'community' && media.preview && !prefersStill()) {
      const video = document.createElement('video');
      video.dataset.communitySrc = media.preview;
      video.poster = media.poster || '';
      video.muted = true;
      video.loop = true;
      video.autoplay = false;
      video.playsInline = true;
      video.preload = 'none';
      video.setAttribute('aria-label', 'Prévia animada da criação da comunidade');
      video.dataset.communityVideo = '';
      video.dataset.fallbackAlt = item.nome;
      container.appendChild(video);
      const watermark = document.createElement('span');
      watermark.className = 'watermark video-watermark';
      watermark.setAttribute('aria-hidden', 'true');
      watermark.textContent = 'FABI BOT';
      container.appendChild(watermark);
      bindCommunityVideos(container);
      $('#previewMediaNote').textContent = 'Prévia animada da comunidade. A marca-d’água aparece apenas na vitrine.';
      return;
    }
    const source = state.source === 'live' ? api.mediaUrl(item) : media.poster;
    if (source) {
      const image = document.createElement('img');
      image.className = 'preview-sticker-original';
      image.src = source;
      image.alt = item.nome;
      image.addEventListener('error', () => {
        if (state.current === item && state.activeTab === tab && state.mediaGeneration === mediaGeneration && container.contains(image)) container.innerHTML = fallbackHTML('A prévia da figurinha não respondeu.');
      }, { once: true });
      container.appendChild(image);
      const watermark = document.createElement('span');
      watermark.className = 'watermark';
      watermark.setAttribute('aria-hidden', 'true');
      watermark.textContent = 'FABI BOT';
      container.appendChild(watermark);
      $('#previewMediaNote').textContent = item.isAnimated ? 'WebP animado original. A marca-d’água aparece apenas nesta prévia.' : 'Prévia estática da figurinha original.';
    } else {
      container.innerHTML = fallbackHTML('Não há prévia disponível para esta figurinha.');
      $('#previewMediaNote').textContent = 'As prévias locais estão associadas ao ID e à versão do registro do catálogo.';
    }
  }

  function openPreview(id) {
    const item = state.items.find(entry => entry.id === id);
    if (!item) return;
    if ($('#creatorProfileDialog')?.open) $('#creatorProfileDialog').close();
    stopHoverVideos();
    ++state.previewGeneration;
    state.lastFocused = document.activeElement;
    state.current = item;
    state.exampleVideoFailed = false;
    api.recordView(item.id, favoriteToken).catch(() => {});
    history.replaceState(null, '', '/figurinhas?sticker=' + encodeURIComponent(item.id));
    $('#previewId').textContent = item.id.toUpperCase();
    $('#previewTitle').textContent = item.nome;
    $('#previewBadges').innerHTML = [item.temAudio ? 'Com áudio' : 'Sem áudio', item.isAnimated ? 'Animada' : 'Estática', item.categoria].map(label => '<span>' + escape(label) + '</span>').join('');
    $('#previewMeta').textContent = [item.packname, item.tamanho ? Math.round(item.tamanho / 1024) + ' KB' : '', item.audioSeconds ? item.audioSeconds.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' s de áudio' : ''].filter(Boolean).join(' · ');
    const creatorBox = $('#previewCreator');
    if (creatorBox) {
      creatorBox.hidden = item.source !== 'community';
      if (item.source === 'community') {
        const creator = item.creator || {};
        $('#previewCreatorAvatar').src = creator.avatarUrl || '/assets/fabi-logo.webp';
        $('#previewCreatorName').textContent = item.author || creator.displayName || creator.username || 'Criador Fabi';
        $('#previewCreatorProfile').dataset.handle = creator.handle || creator.username || item.creatorSlug || '';
      }
    }
    $('#previewStatus').textContent = state.source !== 'live' ? 'Prévia do pacote local. O checkout exige conexão ativa com o catálogo do bot.' : '';
    const productMedia = api.staticMedia(item, state.index);
    const audioDemoAvailable = item.temAudio && !!item.arquivoAudio;
    $('#exampleTab').disabled = !(productMedia.example || audioDemoAvailable);
    $('#previewAddToCart').setAttribute('aria-pressed', String(state.cart.has('sticker:' + item.id)));
    $('#previewAddToCart').textContent = state.cart.has('sticker:' + item.id) ? 'No carrinho · ' + priceLabel(item) : 'Adicionar ao carrinho · ' + priceLabel(item);
    $('#previewBoostButton').dataset.id = item.id;
    const shareMain = $('#previewShareMain');
    if (shareMain) shareMain.textContent = item.source === 'community' ? '🔗 Compartilhar figurinha' : '🔗 Compartilhar e ganhar 20%';
    const shareHint = $('#previewShareHint');
    if (shareHint) shareHint.textContent = item.source === 'community' ? 'Figurinha da comunidade: o criador ganha 80% da venda.' : 'Se alguém comprar pelo seu link, você ganha 20% na carteira.';
    updateSavedCount();
    updateCartButtons();
    const initialTab = productMedia.example || audioDemoAvailable ? 'example' : 'preview';
    showPreviewMedia(initialTab);
    if (!$('#previewDialog').open) $('#previewDialog').showModal();
    document.body.classList.add('modal-open');
    $('#closePreview').focus();
  }

  function closePreview() {
    ++state.previewGeneration;
    ++state.mediaGeneration;
    stopMedia();
    syncDialogLock();
    state.current = null;
    const url = new URL(location.href);
    if (url.searchParams.has('sticker')) { url.searchParams.delete('sticker'); history.replaceState(null, '', url.pathname + (url.search ? url.search : '') + url.hash); }
    const focused = state.lastFocused;
    if (focused && focused.isConnected) focused.focus();
  }


  function openCreatorProfile(handle) {
    const items = state.items.filter(item => item.source === 'community' && ((item.creator && (item.creator.handle || item.creator.username) === handle) || item.creatorSlug === handle));
    const first = items[0];
    if (!first) return toast('Este perfil ainda não tem criações públicas.');
    const creator = first.creator || {};
    const views = items.reduce((total, item) => total + Math.max(0, Number(item.visualizacoes) || 0), 0);
    const purchases = items.reduce((total, item) => total + Math.max(0, Number(item.compras) || 0), 0);
    const handleText = String(creator.handle || creator.username || first.creatorSlug || '').replace(/^@/, '');
    const createdAt = Date.parse(creator.createdAt);
    $('#creatorProfileDialogAvatar').src = creator.avatarUrl || '/assets/fabi-logo.webp';
    $('#creatorProfileDialogAvatar').alt = 'Foto de ' + (first.author || creator.displayName || creator.username || 'criador');
    $('#creatorProfileDialogName').textContent = first.author || creator.displayName || creator.username || 'Criador Fabi';
    $('#creatorProfileDialogHandle').textContent = handleText ? '@' + handleText : 'Comunidade Fabi Creator';
    $('#creatorProfileDialogBio').textContent = creator.bio || 'Ideias que viram reação e deixam qualquer conversa mais divertida.';
    $('#creatorProfileMemberSince').textContent = Number.isFinite(createdAt) ? 'Na comunidade desde ' + new Date(createdAt).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }) : 'Criador da comunidade Fabi Bot';
    $('#creatorProfileCreationsStat').textContent = items.length.toLocaleString('pt-BR');
    $('#creatorProfilePurchasesStat').textContent = purchases.toLocaleString('pt-BR');
    $('#creatorProfileViewsStat').textContent = views.toLocaleString('pt-BR');
    $('#creatorProfileCount').textContent = String(items.length);
    const profileGrid = $('#creatorProfileGrid');
    disposeCommunityVideos(profileGrid);
    profileGrid.innerHTML = items.map(item => {
      const media = api.staticMedia(item, state.index);
      const animated = !prefersStill() && item.source === 'community' && item.isAnimated && Boolean(media.preview);
      const thumbnail = animated
        ? '<video class="community-motion" data-community-src="' + escape(media.preview) + '"' + (media.poster ? ' poster="' + escape(media.poster) + '"' : '') + ' muted loop playsinline preload="none" aria-hidden="true" data-community-video></video>'
        : (media.poster ? '<img src="' + escape(media.poster) + '" alt="" loading="lazy">' : icon('play'));
      return '<button class="creator-mini-card" type="button" data-action="preview" data-id="' + escape(item.id) + '"><span class="creator-mini-card__image">' + thumbnail + '<span class="creator-mini-card__play">' + icon('play') + '</span></span><strong>' + escape(item.nome) + '</strong><small>' + escape(String(item.visualizacoes || 0)) + ' visualizações · ' + escape(String(item.compras || 0)) + ' escolhas</small></button>';
    }).join('');
    bindCommunityVideos(profileGrid);
    if (!$('#creatorProfileDialog').open) $('#creatorProfileDialog').showModal();
    document.body.classList.add('modal-open');
  }

  function shareSticker(kind, item) {
    const selected = item || state.current;
    if (!selected) return;
    /* Com carteira, o link carrega a comissão de 20%; sem carteira, o modal
       de ativação abre primeiro e o compartilhamento continua depois. */
    if (window.FabiCarteira && typeof window.FabiCarteira.share === 'function') {
      window.FabiCarteira.share({
        url: location.origin + '/figurinhas?sticker=' + encodeURIComponent(selected.id),
        text: 'Olha essa figurinha da Fabi Bot: ' + selected.nome,
        title: selected.nome + ' | Fabi Bot',
        via: kind,
        tipo: selected.source === 'community' ? 'creator' : 'oficial'
      });
      return;
    }
    const url = location.origin + '/figurinhas?sticker=' + encodeURIComponent(selected.id);
    const text = 'Olha essa figurinha da Fabi Bot: ' + selected.nome;
    const statusNode = $('#previewStatus');
    const copyLink = () => {
      if (statusNode) return copyText(url, statusNode, 'Link copiado.');
      if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(url).then(() => toast('Link da figurinha copiado.')).catch(() => toast('Não foi possível copiar automaticamente o link.'));
      const textarea = document.createElement('textarea');
      textarea.value = url; textarea.setAttribute('readonly', ''); textarea.className = 'copy-fallback';
      document.body.appendChild(textarea); textarea.select();
      const copied = document.execCommand('copy'); textarea.remove();
      toast(copied ? 'Link da figurinha copiado.' : 'Não foi possível copiar automaticamente o link.');
    };
    if (kind === 'copy') return copyLink();
    const fallbackShare = () => {
      if (!navigator.share) return copyLink();
      try {
        const pending = navigator.share({ title: selected.nome + ' | Fabi Bot', text, url });
        if (pending && typeof pending.catch === 'function') pending.catch(error => { if (error.name !== 'AbortError') copyLink(); });
      } catch (error) { if (error.name !== 'AbortError') copyLink(); }
    };
    const openShareWindow = shareUrl => {
      let opened = null;
      try { opened = window.open(shareUrl, '_blank'); } catch (_) {}
      if (opened) { try { opened.opener = null; } catch (_) {} }
      else fallbackShare();
    };
    if (kind === 'whatsapp') return openShareWindow('https://wa.me/?text=' + encodeURIComponent(text + ' ' + url));
    if (kind === 'facebook') return openShareWindow('https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(url));
    if (kind === 'x') return openShareWindow('https://twitter.com/intent/tweet?text=' + encodeURIComponent(text) + '&url=' + encodeURIComponent(url));
    fallbackShare();
  }

  function sharePack() {
    const pack = state.currentPack;
    if (!pack) return;
    const url = location.origin + '/figurinhas/pack/' + encodeURIComponent(pack.id);
    const text = 'Olha esse pack de figurinhas da Fabi Bot: ' + pack.name;
    if (window.FabiCarteira && typeof window.FabiCarteira.share === 'function') {
      window.FabiCarteira.share({ url, text, title: pack.name + ' | Fabi Bot', via: 'native', tipo: 'pack' });
      return;
    }
    if (navigator.share) {
      const pending = navigator.share({ title: pack.name + ' | Fabi Bot', text, url });
      if (pending && typeof pending.catch === 'function') pending.catch(() => {});
    } else if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(url).then(() => toast('Link do pack copiado.')).catch(() => toast('Não foi possível copiar o link do pack.'));
    }
  }

  function updateCartButtons() {
    document.querySelectorAll('[data-action="cart-add"]').forEach(button => {
      const key = 'sticker:' + button.dataset.id;
      const inCart = state.cart.has(key);
      const covered = !inCart && cartStickerIds().has(button.dataset.id);
      button.setAttribute('aria-pressed', String(inCart));
      button.disabled = covered;
      button.textContent = inCart ? 'No carrinho ✓' : covered ? 'Incluída em pack' : '+ Carrinho';
    });
    document.querySelectorAll('[data-action="pack-add"]').forEach(button => {
      const key = 'pack:' + button.dataset.packId;
      button.setAttribute('aria-pressed', String(state.cart.has(key)));
    });
    if (state.current) {
      const inCart = state.cart.has('sticker:' + state.current.id);
      const covered = !inCart && cartStickerIds().has(state.current.id);
      $('#previewAddToCart').setAttribute('aria-pressed', String(inCart));
      $('#previewAddToCart').disabled = covered;
      $('#previewAddToCart').textContent = inCart ? 'No carrinho · ' + priceLabel(state.current) : covered ? 'Incluída em pack' : 'Adicionar ao carrinho · ' + priceLabel(state.current);
    }
  }

  function renderCart() {
    const validStickers = new Set(state.items.map(item => item.id));
    const includedUnits = new Set();
    state.cart = new Set([...state.cart].filter(key => {
      const entry = parseCartKey(key);
      if (!entry) return false;
      if (entry.type === 'sticker' && !validStickers.has(entry.id)) return false;
      const pack = entry.type === 'pack' ? packById(entry.id) : null;
      if (entry.type === 'pack' && state.packsLoaded && (!pack || memberIds(pack).length < 2 || memberIds(pack).length > 30 || packMembers(pack).length !== memberIds(pack).length)) return false;
      const units = entry.type === 'sticker' ? [entry.id] : memberIds(pack);
      if (units.some(id => includedUnits.has(id)) || includedUnits.size + units.length > 40) return false;
      units.forEach(id => includedUnits.add(id));
      return true;
    }));
    persistCart();
    const lines = [...state.cart].map(key => ({ key, entry: parseCartKey(key) })).filter(line => line.entry);
    const units = cartStickerIds();
    const estimatedTotal = lines.reduce((total, line) => {
      if (line.entry.type === 'sticker') return total + priceOf(state.items.find(item => item.id === line.entry.id));
      const pack = packById(line.entry.id);
      return total + (pack ? packPriceCents(pack) : 0);
    }, 0);
    $('#cartCount').textContent = String(lines.length);
    const navBadge = document.getElementById('navCartCount');
    if (navBadge) { navBadge.textContent = String(lines.length); navBadge.hidden = lines.length === 0; }
    document.dispatchEvent(new CustomEvent('fabi-cart-changed'));
    $('#cartEmpty').hidden = lines.length > 0;
    $('#cartSummary').hidden = lines.length === 0;
    $('#checkoutButton').disabled = lines.length === 0 || units.size > 40 || state.source !== 'live';
    $('#cartQuantityText').textContent = units.size + (units.size === 1 ? ' figurinha' : ' figurinhas') + ' · ' + lines.length + (lines.length === 1 ? ' item' : ' itens');
    $('#cartTotal').textContent = formatMoney(estimatedTotal);
    $('#cartItems').innerHTML = lines.map(line => {
      const { type, id } = line.entry;
      if (type === 'sticker') {
        const item = state.items.find(entry => entry.id === id);
        if (!item) return '';
        const media = api.staticMedia(item, state.index);
        const image = media.poster || (state.source === 'live' ? api.mediaUrl(item) : '');
        return '<div class="cart-line"><div class="cart-thumb">' + (image ? '<img src="' + escape(image) + '" alt="" loading="lazy"><span class="watermark" aria-hidden="true">FABI BOT</span>' : '') + '</div><div class="cart-line-info"><strong>' + escape(item.nome) + '</strong><small>Avulsa · ' + escape(item.id) + ' · ' + priceLabel(item) + (item.temAudio ? ' · COM SOM' : ' · SEM ÁUDIO') + '</small></div><button class="cart-remove" type="button" data-action="cart-remove" data-key="' + escape(line.key) + '" aria-label="Remover ' + escape(item.nome) + '">Remover</button></div>';
      }
      const pack = packById(id);
      if (!pack) return '';
      const members = packMembers(pack);
      const cover = state.items.find(item => item.id === memberIds(pack)[0]) || state.items.find(item => item.id === pack.coverId) || members[0];
      const media = cover ? api.staticMedia(cover, state.index) : {};
      const image = cover ? (media.poster || (state.source === 'live' ? api.mediaUrl(cover) : '')) : '';
      return '<div class="cart-line"><div class="cart-thumb">' + (image ? '<img src="' + escape(image) + '" alt="" loading="lazy"><span class="watermark" aria-hidden="true">FABI BOT</span>' : '') + '</div><div class="cart-line-info"><strong>' + escape(pack.name) + '</strong><small>Pack · ' + memberIds(pack).length + ' figurinhas · −15% · ' + formatMoney(packPriceCents(pack)) + '</small></div><button class="cart-remove" type="button" data-action="cart-remove" data-key="' + escape(line.key) + '" aria-label="Remover pack ' + escape(pack.name) + '">Remover</button></div>';
    }).join('');
    if (state.source !== 'live') $('#checkoutStatus').textContent = 'Checkout indisponível: conecte-se ao catálogo ao vivo do bot.';
    updateCartButtons();
  }

  document.addEventListener('contextmenu', event => { if (event.target.closest('video')) event.preventDefault(); });

  function addToCart(id) {
    const item = state.items.find(entry => entry.id === id);
    if (!item) return;
    const key = 'sticker:' + id;
    if (state.cart.has(key)) { toast('Essa figurinha já está no carrinho.'); return; }
    if (cartStickerIds().has(id)) { toast('Essa figurinha já está incluída em um pack do carrinho.'); return; }
    if (state.cart.size >= 40) { toast('Limite de 40 itens por pedido. Remova uma linha antes de adicionar.'); return; }
    if (cartStickerIds().size >= 40) { toast('O limite de entrega é 40 figurinhas por pedido.'); return; }
    invalidatePendingOrder('Sua seleção mudou. Gere um novo PIX para o carrinho atualizado.');
    state.cart.add(key);
    renderCart();
    render();
    toast('Adicionada ao carrinho · ' + priceLabel(item) + (item.temAudio ? ' · com som.' : ' · sem áudio.'));
  }

  function addPackToCart(id) {
    const pack = packById(id);
    if (!pack) return;
    const ids = memberIds(pack);
    if (ids.length < 2 || ids.length > 30) { toast('Este pack não tem uma quantidade válida de figurinhas.'); return; }
    if (packMembers(pack).length !== ids.length) { toast('Algumas figurinhas deste pack não estão disponíveis na vitrine.'); return; }
    if (state.cart.has('pack:' + id)) { toast('Este pack já está no carrinho.'); return; }
    if (state.cart.size >= 40) { toast('Limite de 40 itens por pedido. Remova uma linha antes de adicionar.'); return; }
    const existing = cartStickerIds();
    const overlap = ids.filter(stickerId => existing.has(stickerId));
    if (overlap.length) { toast('Este pack se sobrepõe a ' + overlap.length + (overlap.length === 1 ? ' figurinha' : ' figurinhas') + ' já selecionada(s). Remova o item repetido antes de adicionar.'); return; }
    if (existing.size + ids.length > 40) { toast('O limite de entrega é 40 figurinhas por pedido.'); return; }
    invalidatePendingOrder('Sua seleção mudou. Gere um novo PIX para o carrinho atualizado.');
    state.cart.add('pack:' + id);
    renderCart();
    render();
    toast('Pack adicionado · ' + ids.length + ' figurinhas com 15% de desconto.');
  }

  function removeFromCart(key) {
    if (!state.cart.has(key)) return;
    invalidatePendingOrder('Sua seleção mudou. Gere um novo PIX para o carrinho atualizado.');
    state.cart.delete(key);
    renderCart();
    render();
  }

  function restorePendingOrder() {
    try {
      const saved = JSON.parse(localStorage.getItem(orderKey) || 'null');
      const oldSignature = typeof saved?.cartSignature === 'string' ? saved.cartSignature.split('|').map(value => value.startsWith('sticker:') || value.startsWith('pack:') ? value : 'sticker:' + value).sort().join('|') : '';
      if (!saved || !/^[a-f0-9-]{36}$/i.test(saved.orderId || '') || (!saved.redeemCode && oldSignature !== cartSignature())) {
        localStorage.removeItem(orderKey);
        return;
      }
      state.activeOrderId = saved.orderId;
      state.pendingQr = saved.qrCode || '';
      state.pendingCopy = saved.copyPaste || '';
      state.redeemCode = typeof saved.redeemCode === 'string' ? saved.redeemCode : '';
      state.reviewToken = typeof saved.reviewToken === 'string' ? saved.reviewToken : '';
      state.reviewProducts = Array.isArray(saved.reviewProducts) ? saved.reviewProducts : [];
      state.reviewedProducts = new Set(Array.isArray(saved.reviewedProductIds) ? saved.reviewedProductIds.map(String) : []);
      if (state.redeemCode) {
        void refreshRedeemStatus();
        state.redeemedStatusTimer = setInterval(refreshRedeemStatus, 15000);
      }
    } catch (_) { /* Ignore corrupt local order data. */ }
  }

  function rememberRedeemedOrder() {
    try {
      const history = JSON.parse(localStorage.getItem(historyKey) || '[]');
      const next = Array.isArray(history) ? history.filter(item => item && item.orderId !== state.activeOrderId) : [];
      next.unshift({ orderId: state.activeOrderId, redeemedAt: new Date().toISOString(), codeHint: state.redeemCode ? '…' + state.redeemCode.slice(-6) : '' });
      localStorage.setItem(historyKey, JSON.stringify(next.slice(0, 20)));
    } catch (_) { /* History is optional and never blocks new purchases. */ }
  }


  // Avaliação real de comprador: aparece após pagamento confirmado, uma por
  // produto do pedido (oficial, Creator ou pack — inclusive produtos novos).
  function captureReviewInvite(result) {
    if (!result || typeof result !== 'object') return;
    if (typeof result.reviewToken === 'string' && result.reviewToken) state.reviewToken = result.reviewToken;
    if (Array.isArray(result.reviewProducts) && result.reviewProducts.length) state.reviewProducts = result.reviewProducts;
    if (Array.isArray(result.reviewedProductIds)) result.reviewedProductIds.forEach(id => state.reviewedProducts.add(String(id)));
    persistReviewInvite();
    renderReviewBox();
  }
  function persistReviewInvite() {
    try {
      const saved = JSON.parse(localStorage.getItem(orderKey) || 'null') || {};
      localStorage.setItem(orderKey, JSON.stringify({ ...saved, orderId: state.activeOrderId,
        redeemCode: state.redeemCode || saved.redeemCode || '', reviewToken: state.reviewToken,
        reviewProducts: state.reviewProducts, reviewedProductIds: [...state.reviewedProducts] }));
    } catch (_) { /* Avaliação é opcional; nunca trava a compra. */ }
  }
  function renderReviewBox() {
    const box = $('#reviewBox');
    if (!box) return;
    const pending = state.reviewProducts.filter(product => !state.reviewedProducts.has(String(product.productId)));
    if (!state.reviewToken || !pending.length) { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    box.innerHTML = '<h4>⭐ Avalie sua compra</h4><p>Sua avaliação real aparece na página da figurinha e ajuda outras pessoas. Nome só se você quiser.</p>'
      + pending.map(product => `<div class="review-item" data-product="${escape(product.productId)}">
          <strong>${escape(product.name || product.productId)}</strong>
          <div class="review-stars" role="radiogroup" aria-label="Nota para ${escape(product.name || product.productId)}">
            ${[1,2,3,4,5].map(n => `<button type="button" data-rating="${n}" aria-label="${n} estrela${n > 1 ? 's' : ''}">★</button>`).join('')}
          </div>
          <textarea maxlength="500" rows="2" placeholder="Comentário (opcional)"></textarea>
          <input maxlength="40" placeholder="Seu nome (opcional)">
          <button class="button button-full" type="button" data-submit-review>Enviar avaliação</button>
          <p class="review-status" aria-live="polite"></p>
        </div>`).join('')
      + '<button class="inline-button" type="button" id="dismissReview">Agora não</button>';
    box.querySelectorAll('.review-item').forEach(item => {
      let rating = 0;
      const stars = [...item.querySelectorAll('[data-rating]')];
      stars.forEach(button => button.addEventListener('click', () => {
        rating = Number(button.dataset.rating);
        stars.forEach(star => star.classList.toggle('on', Number(star.dataset.rating) <= rating));
      }));
      item.querySelector('[data-submit-review]').addEventListener('click', async event => {
        const status = item.querySelector('.review-status');
        if (!rating) { status.textContent = 'Escolha de 1 a 5 estrelas.'; return; }
        event.target.disabled = true;
        try {
          const result = await api.submitReview(state.activeOrderId, state.reviewToken, item.dataset.product, rating,
            item.querySelector('textarea').value, item.querySelector('input').value);
          state.reviewedProducts.add(String(item.dataset.product));
          persistReviewInvite();
          status.textContent = result.status === 'pendente'
            ? 'Obrigado! Sua avaliação foi recebida e passará por uma conferência rápida.'
            : 'Obrigado! Avaliação publicada.';
          setTimeout(renderReviewBox, 1600);
        } catch (error) {
          status.textContent = error.message || 'Não foi possível enviar agora.';
          event.target.disabled = false;
        }
      });
    });
    const dismiss = $('#dismissReview');
    if (dismiss) dismiss.addEventListener('click', () => { box.hidden = true; });
  }

  async function refreshRedeemStatus() {
    if (!state.activeOrderId || !state.redeemCode) return false;
    try {
      const result = await api.checkStickerPayment(state.activeOrderId);
      captureReviewInvite(result);
      if (result && (result.redeemed === true || result.status === 'redeemed')) {
        rememberRedeemedOrder();
        clearInterval(state.redeemedStatusTimer);
        state.redeemedStatusTimer = null;
        clearInterval(state.pollTimer);
        state.pollTimer = null;
        state.pendingQr = ''; state.pendingCopy = ''; state.redeemCode = '';
        persistReviewInvite();
        $('#redeemCodeBox').hidden = true;
        renderCart();
        const pendingReviews = state.reviewProducts.filter(product => !state.reviewedProducts.has(String(product.productId)));
        if (state.reviewToken && pendingReviews.length) {
          $('#checkoutPanel').hidden = false;
          $('#checkoutTitle').textContent = 'Figurinhas recebidas! 🎉';
          $('#checkoutStatus').textContent = 'Resgate concluído. Que tal avaliar sua compra? Leva 10 segundos.';
          renderReviewBox();
        } else {
          state.activeOrderId = '';
          try { localStorage.removeItem(orderKey); } catch (_) {}
          $('#checkoutPanel').hidden = true;
        }
        toast('Resgate concluído. O código foi arquivado no histórico.');
        return true;
      }
    } catch (_) { /* A temporary network error must not remove the active code. */ }
    return false;
  }

  function invalidatePendingOrder(message) {
    if (!state.activeOrderId || state.redeemCode) return;
    clearInterval(state.pollTimer);
    state.pollTimer = null;
    state.activeOrderId = ''; state.pendingQr = ''; state.pendingCopy = '';
    try { localStorage.removeItem(orderKey); } catch (_) { /* Optional. */ }
    $('#checkoutPanel').hidden = true;
    $('#cartSummary').hidden = state.cart.size === 0;
    $('#cartEmpty').hidden = state.cart.size > 0;
    if (message) $('#checkoutStatus').textContent = message;
  }

  function setPaymentConfirmedView(confirmed) {
    $('#pixQrImage').hidden = confirmed;
    $('#pixCopyPaste').hidden = confirmed;
    $('#copyPixButton').hidden = confirmed;
    const pixLabel = $('.pix-copy-label');
    if (pixLabel) pixLabel.hidden = confirmed;
  }

  function openCart() {
    if (!$('#cartDialog').open) $('#cartDialog').showModal();
    document.body.classList.add('modal-open');
    $('#closeCart').focus();
    if (state.redeemCode) {
      $('#cartSummary').hidden = true; $('#cartEmpty').hidden = true; $('#checkoutPanel').hidden = false;
      setPaymentConfirmedView(true);
      $('#checkoutTitle').textContent = 'Pagamento confirmado';
      $('#checkoutStatus').textContent = 'Código de uso único recuperado deste navegador. Envie no privado da Fabi Bot.';
      $('#redeemCode').textContent = state.redeemCode; $('#redeemCodeBox').hidden = false;
      $('#sendRedeemToWhatsApp').href = 'https://wa.me/' + storeWhatsapp + '?text=' + encodeURIComponent('Olá! Quero receber minhas figurinhas. Código: ' + state.redeemCode);
    } else if (state.activeOrderId && state.pendingCopy) {
      $('#cartSummary').hidden = true; $('#cartEmpty').hidden = true; $('#checkoutPanel').hidden = false;
      setPaymentConfirmedView(false);
      $('#checkoutTitle').textContent = 'Aguardando pagamento';
      $('#checkoutStatus').textContent = 'PIX pendente. O código de resgate só aparece após a confirmação.';
      $('#pixCopyPaste').value = state.pendingCopy;
      let qrSrc = state.pendingQr;
      if (!/^(?:data:image\/|https?:\/\/)/i.test(qrSrc) && /^[A-Za-z0-9+/=]+$/.test(qrSrc)) qrSrc = 'data:image/png;base64,' + qrSrc;
      $('#pixQrImage').src = qrSrc; $('#pixQrImage').hidden = !qrSrc;
      if (!state.pollTimer) { state.pollAttempts = 0; state.pollTimer = setInterval(checkPaymentStatus, 5000); checkPaymentStatus(); }
    }
  }

  function closeCart() { syncDialogLock(); }

  function makeRequestId() {
    if (!window.crypto || !window.crypto.getRandomValues) return '';
    const bytes = new Uint8Array(16);
    window.crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = [...bytes].map(value => value.toString(16).padStart(2, '0')).join('');
    return hex.slice(0, 8) + '-' + hex.slice(8, 12) + '-' + hex.slice(12, 16) + '-' + hex.slice(16, 20) + '-' + hex.slice(20);
  }

  async function copyText(text, statusNode, success) {
    try {
      if (!navigator.clipboard || !window.isSecureContext) throw new Error('clipboard-unavailable');
      await navigator.clipboard.writeText(text);
      statusNode.textContent = success;
    } catch (_) {
      const textarea = document.createElement('textarea');
      textarea.value = text; textarea.setAttribute('readonly', ''); textarea.className = 'copy-fallback';
      document.body.appendChild(textarea); textarea.select();
      const copied = document.execCommand('copy'); textarea.remove();
      statusNode.textContent = copied ? success : 'A cópia automática foi bloqueada. Selecione e copie o texto manualmente.';
    }
  }

  function showRedeemCode(code) {
    clearInterval(state.pollTimer);
    state.pollTimer = null;
    state.redeemCode = code;
    $('#redeemCode').textContent = code;
    $('#redeemCodeBox').hidden = false;
    setPaymentConfirmedView(true);
    $('#checkoutTitle').textContent = 'Pagamento confirmado';
    $('#checkoutStatus').textContent = 'Seu código de uso único está pronto. Envie-o no privado da Fabi Bot.';
    $('#sendRedeemToWhatsApp').href = 'https://wa.me/' + storeWhatsapp + '?text=' + encodeURIComponent('Olá! Quero receber minhas figurinhas. Código: ' + code);
    state.cart.clear();
    persistCart();
    renderCart();
    let savedLocally = false;
    try {
      localStorage.setItem(orderKey, JSON.stringify({ orderId: state.activeOrderId, qrCode: state.pendingQr, copyPaste: state.pendingCopy, redeemCode: code }));
      const saved = JSON.parse(localStorage.getItem(orderKey) || 'null');
      savedLocally = Boolean(saved && saved.redeemCode === code);
    } catch (_) { /* The customer can still copy the code for this visit. */ }
    $('#checkoutStatus').textContent = savedLocally
      ? 'Código de uso único salvo neste navegador. Envie-o no privado da Fabi Bot.'
      : 'Código de uso único pronto. Copie-o e envie no privado da Fabi Bot para não perdê-lo.';
    if (!state.redeemedStatusTimer) state.redeemedStatusTimer = setInterval(refreshRedeemStatus, 15000);
    $('#checkoutPanel').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }

  async function checkPaymentStatus() {
    if (!state.activeOrderId || state.pollAttempts >= 360) { clearInterval(state.pollTimer); state.pollTimer = null; return; }
    state.pollAttempts += 1;
    try {
      const result = await api.checkStickerPayment(state.activeOrderId);
      captureReviewInvite(result);
      const code = result.redeemCode || result.code;
      if (result.approved === true && typeof code === 'string' && /^FABI-[A-F0-9]{20,32}$/.test(code)) { showRedeemCode(code); return; }
      $('#checkoutStatus').textContent = result.status === 'rejected' ? 'O pagamento não foi aprovado. Gere um novo PIX pelo carrinho.' : 'Aguardando confirmação do Mercado Pago…';
    } catch (error) {
      $('#checkoutStatus').textContent = 'Não foi possível atualizar o status agora: ' + error.message + ' A página tentará novamente.';
    }
  }

  async function startCheckout() {
    if (state.source !== 'live' || state.cart.size === 0) { $('#checkoutStatus').textContent = 'Checkout indisponível: confira a conexão do catálogo e tente novamente.'; return; }
    const email = $('#payerEmail').value.trim();
    if (!$('#payerEmail').reportValidity()) return;
    const requestId = makeRequestId();
    if (!requestId) { $('#checkoutStatus').textContent = 'Este navegador não oferece geração segura de identificadores. Atualize-o e tente novamente.'; return; }
    $('#checkoutButton').disabled = true;
    $('#cartSummary').hidden = true;
    $('#cartEmpty').hidden = true;
    $('#checkoutPanel').hidden = false;
    $('#backToCart').hidden = true;
    $('#redeemCodeBox').hidden = true;
    setPaymentConfirmedView(false);
    $('#pixQrImage').hidden = true;
    $('#pixCopyPaste').value = '';
    $('#checkoutTitle').textContent = 'Gerando PIX';
    $('#checkoutStatus').textContent = 'Solicitando o PIX ao servidor seguro…';
    try {
      const lineItems = [...state.cart].map(key => parseCartKey(key)).filter(Boolean);
      const result = await api.createStickerOrder(lineItems, email, requestId, window.FabiCarteira?.checkoutAttribution?.());
      const orderId = result.orderId || result.transactionId;
      const qrCode = String(result.qrCode || result.qr_code || '');
      const copyPaste = String(result.copyPaste || result.copy_paste || '');
      if (!/^[a-f0-9-]{36}$/i.test(String(orderId || '')) || !qrCode || !copyPaste) throw new Error('O servidor não retornou um pedido PIX completo. Nenhuma entrega foi liberada.');
      state.activeOrderId = orderId;
      state.redeemCode = '';
      state.pendingQr = qrCode;
      state.pendingCopy = copyPaste;
      state.pollAttempts = 0;
      let qrSrc = qrCode;
      if (!/^(?:data:image\/|https?:\/\/)/i.test(qrSrc) && /^[A-Za-z0-9+/=]+$/.test(qrSrc)) qrSrc = 'data:image/png;base64,' + qrSrc;
      $('#pixQrImage').src = qrSrc;
      $('#pixQrImage').hidden = false;
      $('#pixCopyPaste').value = copyPaste;
      $('#checkoutTitle').textContent = 'Pague com PIX';
      $('#checkoutStatus').textContent = 'Escaneie o QR Code ou copie o PIX. O código de resgate só aparece após a confirmação.';
      try { localStorage.setItem(orderKey, JSON.stringify({ orderId, qrCode, copyPaste, cartSignature: cartSignature() })); } catch (_) { /* Optional. */ }
      await checkPaymentStatus();
      if (!state.redeemCode && !state.pollTimer) state.pollTimer = setInterval(checkPaymentStatus, 5000);
    } catch (error) {
      $('#checkoutTitle').textContent = 'Não foi possível gerar o PIX';
      $('#checkoutStatus').textContent = error.message + ' Nenhuma figurinha foi enviada.';
      $('#backToCart').hidden = false;
    } finally {
      $('#checkoutButton').disabled = false;
    }
  }

  function openBoost(stickerId) {
    const item = state.items.find(entry => entry.id === stickerId);
    if (!item) return toast('Esta figurinha não está disponível para promoção.');
    state.boostStickerId = item.id;
    $('#boostSelectedSticker').textContent = item.nome + ' · ' + item.id.toUpperCase();
    $('#previewBoostButton').dataset.id = item.id;
    $('#boostPlanPanel').hidden = false;
    $('#boostCheckout').hidden = true;
    $('#boostSuccess').hidden = true;
    const dlg = $('#boostDialog');
    if (!dlg.open) dlg.showModal();
    syncDialogLock();
    $('#closeBoost').focus();
  }

  function setBoostPixVisible(confirmed) {
    $('#boostQrImage').hidden = confirmed;
    $('#boostPixCopy').hidden = confirmed;
    $('#boostCopyButton').hidden = confirmed;
    $('.boost-checkout .pix-copy-label').hidden = confirmed;
  }

  function renderBoostCheckout(result, saved = true) {
    const orderId = String(result.orderId || '');
    const qr = String(result.qrCode || '');
    const copy = String(result.copyPaste || '');
    if (!/^[a-f0-9-]{36}$/i.test(orderId) || !qr || !copy) throw new Error('O servidor não retornou um PIX válido. Nenhum destaque foi ativado.');
    state.boostOrderId = orderId;
    state.boostPollAttempts = 0;
    let src = qr;
    if (!/^(?:data:image\/|https?:\/\/)/i.test(src) && /^[A-Za-z0-9+/=]+$/.test(src)) src = 'data:image/png;base64,' + src;
    $('#boostQrImage').src = src;
    $('#boostQrImage').hidden = false;
    $('#boostPixCopy').value = copy;
    $('#boostPlanPanel').hidden = true;
    $('#boostCheckout').hidden = false;
    setBoostPixVisible(false);
    $('#boostCheckoutTitle').textContent = 'Pague com PIX';
    $('#boostCheckoutStatus').textContent = 'Escaneie o QR Code ou copie o PIX. A promoção só ativa após confirmação do Mercado Pago.';
    if (saved) {
      try { localStorage.setItem(boostOrderKey, JSON.stringify({ orderId, qrCode: qr, copyPaste: copy, stickerId: state.boostStickerId })); } catch (_) {}
    }
    if (!state.boostPollTimer) {
      checkBoostStatus();
      state.boostPollTimer = setInterval(checkBoostStatus, 5000);
    }
  }

  async function checkBoostStatus() {
    if (!state.boostOrderId || state.boostPollAttempts >= 720) { clearInterval(state.boostPollTimer); state.boostPollTimer = null; return; }
    state.boostPollAttempts += 1;
    try {
      const result = await api.checkBoostPayment(state.boostOrderId);
      if (result.approved === true && result.active === true) {
        clearInterval(state.boostPollTimer); state.boostPollTimer = null;
        setBoostPixVisible(true);
        $('#boostCheckoutTitle').textContent = 'Pagamento confirmado';
        $('#boostCheckoutStatus').textContent = 'O Mercado Pago confirmou. Sua promoção está ativa.';
        $('#boostSuccessText').textContent = 'Válida até ' + new Date(result.endsAt).toLocaleString('pt-BR') + '.';
        $('#boostSuccess').hidden = false;
        state.boosts.set(state.boostStickerId, { id: state.boostStickerId, startsAt: result.startsAt, endsAt: result.endsAt });
        render(); renderHero();
        try { localStorage.removeItem(boostOrderKey); } catch (_) {}
      } else if (['rejected', 'cancelled', 'refunded', 'charged_back', 'mismatch'].includes(String(result.status || ''))) {
        clearInterval(state.boostPollTimer); state.boostPollTimer = null;
        $('#boostCheckoutStatus').textContent = 'Este pagamento não foi aprovado. A promoção não foi ativada. Você pode voltar e gerar outro PIX.';
      } else {
        $('#boostCheckoutStatus').textContent = 'Aguardando confirmação do Mercado Pago…';
      }
    } catch (error) { $('#boostCheckoutStatus').textContent = 'Não foi possível consultar agora. Tentaremos novamente: ' + error.message; }
  }

  async function refreshActiveBoosts() {
    try {
      const boosts = await api.activeBoosts();
      const next = new Map(boosts.filter(boost => boost && typeof boost.id === 'string' && Number.isFinite(Date.parse(boost.endsAt)) && Date.parse(boost.endsAt) > Date.now()).map(boost => [boost.id, boost]));
      const changed = next.size !== state.boosts.size || [...next].some(([id, boost]) => {
        const current = state.boosts.get(id);
        return !current || current.endsAt !== boost.endsAt || current.startsAt !== boost.startsAt;
      });
      if (!changed) return;
      state.boosts = next;
      render();
      renderHero();
    } catch (_) { /* Uma falha transitória preserva os destaques já carregados. */ }
  }

  async function startBoostCheckout() {
    if (!state.boostStickerId || state.source !== 'live') { $('#boostCheckoutStatus').textContent = 'Promoção indisponível até a conexão ativa com o catálogo.'; return; }
    if (!$('#boostEmail').reportValidity()) return;
    const durationDays = Number(document.querySelector('input[name="boostDuration"]:checked')?.value);
    const requestId = makeRequestId();
    if (!requestId) { toast('Este navegador não permite gerar o identificador seguro do PIX.'); return; }
    $('#boostPayButton').disabled = true;
    $('#boostCheckout').hidden = false; $('#boostPlanPanel').hidden = true;
    $('#boostCheckoutTitle').textContent = 'Gerando PIX'; $('#boostCheckoutStatus').textContent = 'Solicitando o PIX ao Mercado Pago…';
    try {
      const result = await api.createBoostOrder(state.boostStickerId, durationDays, $('#boostEmail').value.trim(), requestId);
      renderBoostCheckout(result);
      $('#boostCheckoutStatus').textContent = 'PIX de ' + formatMoney(result.totalCents) + ' · ' + boostPlanLabels[durationDays] + '. Aguardando confirmação do Mercado Pago…';
    } catch (error) {
      $('#boostCheckoutTitle').textContent = 'Não foi possível gerar o PIX';
      $('#boostCheckoutStatus').textContent = error.message + ' Nenhuma promoção foi ativada.';
      $('#boostBack').hidden = false;
    } finally { $('#boostPayButton').disabled = false; }
  }

  document.addEventListener('click', event => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    if (button.dataset.action === 'boost-open') { openBoost(button.dataset.id || state.current?.id); return; }
    if (button.dataset.action === 'favorite') toggleFavorite(button.dataset.id);
    if (button.dataset.action === 'preview') openPreview(button.dataset.id);
    if (button.dataset.action === 'pack-view') openPack(button.dataset.packId);
    if (button.dataset.action === 'pack-sticker-preview') {
      if ($('#packDialog')?.open) $('#packDialog').close();
      openPreview(button.dataset.id);
    }
    if (button.dataset.action === 'cart-add') addToCart(button.dataset.id);
    if (button.dataset.action === 'pack-add') addPackToCart(button.dataset.packId);
    if (button.dataset.action === 'cart-remove') removeFromCart(button.dataset.key);
    if (button.dataset.action === 'tutorial') openTutorial();
    if (button.dataset.action === 'share') {
      const item = state.items.find(entry => entry.id === button.dataset.id);
      shareSticker('native', item);
    }
  });
  document.addEventListener('keydown', event => {
    const card = event.target.closest('[data-action="pack-view"]');
    if (!card || (event.key !== 'Enter' && event.key !== ' ')) return;
    if (event.target.closest('button, a, input, select, textarea')) return;
    event.preventDefault();
    openPack(card.dataset.packId);
  });
  document.querySelectorAll('[data-filter]').forEach(button => button.addEventListener('click', () => setFilter(button.dataset.filter)));
  document.querySelectorAll('[data-origin]').forEach(button => button.addEventListener('click', () => setOrigin(button.dataset.origin)));
  $('#savedButton').addEventListener('click', () => { setFilter(state.filter === 'favorites' ? 'all' : 'favorites'); $('#catalogo').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); });
  $('#searchInput').addEventListener('input', event => { state.query = event.target.value; state.limit = firstPageSize; state.packLimit = firstPageSize; render(); });
  $('#searchClear').addEventListener('click', () => { state.query = ''; $('#searchInput').value = ''; render(); $('#searchInput').focus(); });
  $('#categorySelect').addEventListener('change', event => { state.category = event.target.value; state.limit = firstPageSize; state.packLimit = firstPageSize; render(); });
  $('#sortSelect').addEventListener('change', event => { state.sort = event.target.value; render(); });
  $('#resetButton').addEventListener('click', () => { state.filter = 'all'; state.origin = 'official'; state.category = 'all'; state.query = ''; state.limit = firstPageSize; state.packLimit = firstPageSize; $('#searchInput').value = ''; $('#categorySelect').value = 'all'; syncOriginButtons(); render(); });
  $('#loadMoreButton').addEventListener('click', () => { if (state.catalogMode === 'packs') state.packLimit += config.pageSize; else state.limit += config.pageSize; render(); });
  document.querySelectorAll('[data-catalog-tab]').forEach(button => button.addEventListener('click', () => {
    const mode = button.dataset.catalogTab;
    if (mode !== 'stickers' && mode !== 'packs') return;
    state.catalogMode = mode;
    state.category = 'all';
    const categories = catalogCategories();
    $('#categorySelect').innerHTML = '<option value="all">Todas as categorias</option>' + categories.map(category => '<option value="' + escape(category) + '">' + escape(category.charAt(0).toUpperCase() + category.slice(1)) + '</option>').join('');
    $('#categorySelect').value = 'all';
    render();
  }));
  $('#reloadButton').addEventListener('click', loadCatalog);
  $('#surpriseButton').addEventListener('click', () => {
    if (!state.items.length) return;
    const pool = state.items.filter(item => item.temAudio);
    const items = pool.length ? pool : state.items;
    openPreview(items[Math.floor(Math.random() * items.length)].id);
  });
  $('#menuButton').addEventListener('click', () => { const open = $('#mobileMenu').hidden; $('#mobileMenu').hidden = !open; $('#menuButton').setAttribute('aria-expanded', String(open)); $('#menuButton').setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu'); });
  $('#mobileMenu').addEventListener('click', event => { if (event.target.closest('a')) { $('#mobileMenu').hidden = true; $('#menuButton').setAttribute('aria-expanded', 'false'); $('#menuButton').setAttribute('aria-label', 'Abrir menu'); } });
  $('#closePreview').addEventListener('click', () => $('#previewDialog').close());
  $('#previewDialog').addEventListener('close', closePreview);
  $('#previewDialog').addEventListener('click', event => {
    if (event.target !== $('#previewDialog')) return;
    const rect = $('#previewDialog').getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) $('#previewDialog').close();
  });
  $('#previewTab').addEventListener('click', () => showPreviewMedia('preview'));
  $('#exampleTab').addEventListener('click', () => showPreviewMedia('example'));
  $('#previewSave').addEventListener('click', () => { if (state.current) toggleFavorite(state.current.id); });
  $('#previewAddToCart').addEventListener('click', () => { if (state.current) { addToCart(state.current.id); $('#previewDialog').close(); openCart(); } });
  $('#closePack').addEventListener('click', () => $('#packDialog').close());
  $('#packDialog').addEventListener('close', closePack);
  $('#packDialog').addEventListener('click', event => {
    if (event.target !== $('#packDialog')) return;
    const rect = $('#packDialog').getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) $('#packDialog').close();
  });
  $('#packDialogShare')?.addEventListener('click', sharePack);
  $('#packDialogAdd').addEventListener('click', () => {
    if (!state.currentPack) return;
    addPackToCart(state.currentPack.id);
    updatePackDialogAction();
  });
  $('#previewCreatorProfile')?.addEventListener('click', () => openCreatorProfile($('#previewCreatorProfile').dataset.handle));
  document.querySelectorAll('[data-share]').forEach(button => button.addEventListener('click', () => shareSticker(button.dataset.share)));
  $('#closeCreatorProfile')?.addEventListener('click', () => $('#creatorProfileDialog').close());
  $('#creatorProfileDialog')?.addEventListener('close', () => {
    disposeCommunityVideos($('#creatorProfileGrid'));
    syncDialogLock();
  });
  $('#creatorProfileDialog')?.addEventListener('click', event => { if (event.target === $('#creatorProfileDialog')) $('#creatorProfileDialog').close(); });
  $('#cartButton').addEventListener('click', openCart);
  $('#themeToggle').addEventListener('click', () => {
    const light = document.documentElement.dataset.theme === 'light' || (!document.documentElement.dataset.theme && matchMedia('(prefers-color-scheme: light)').matches);
    const next = light ? 'dark' : 'light';
    try { localStorage.setItem(themeKey, next); } catch (_) { /* Optional preference. */ }
    applyTheme(next);
  });
  $('#closeCart').addEventListener('click', () => $('#cartDialog').close());
  $('#cartDialog').addEventListener('close', closeCart);
  $('#cartDialog').addEventListener('click', event => {
    if (event.target !== $('#cartDialog')) return;
    const rect = $('#cartDialog').getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) $('#cartDialog').close();
  });
  $('#continueShopping').addEventListener('click', () => $('#cartDialog').close());
  $('#backToCart').addEventListener('click', () => { $('#checkoutPanel').hidden = true; renderCart(); });
  $('#checkoutButton').addEventListener('click', startCheckout);
  $('#copyPixButton').addEventListener('click', () => copyText($('#pixCopyPaste').value, $('#checkoutStatus'), 'PIX copiado.'));
  $('#copyRedeemButton').addEventListener('click', () => copyText($('#redeemCode').textContent, $('#checkoutStatus'), 'Código de resgate copiado.'));
  $('#closeTutorial').addEventListener('click', () => $('#tutorialDialog').close());
  $('#closeBoost').addEventListener('click', () => $('#boostDialog').close());
  $('#boostDialog').addEventListener('close', syncDialogLock);
  $('#boostDialog').addEventListener('click', event => {
    if (event.target !== $('#boostDialog')) return;
    const rect = $('#boostDialog').getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) $('#boostDialog').close();
  });
  $('#boostPayButton').addEventListener('click', startBoostCheckout);
  $('#boostBack').addEventListener('click', () => { $('#boostCheckout').hidden = true; $('#boostPlanPanel').hidden = false; });
  $('#boostCopyButton').addEventListener('click', () => copyText($('#boostPixCopy').value, $('#boostCheckoutStatus'), 'PIX copiado.'));
  $('#tutorialDialog').addEventListener('close', () => { $('#tutorialVideo').pause(); $('#tutorialVideo').removeAttribute('src'); $('#tutorialVideo').load(); syncDialogLock(); });
  $('#tutorialDialog').addEventListener('click', event => { if (event.target === $('#tutorialDialog')) $('#tutorialDialog').close(); });

  window.addEventListener('storage', event => {
    if (event.key !== favoritesKey) return;
    try {
      const data = JSON.parse(event.newValue || '[]');
      if (Array.isArray(data)) { state.favorites = new Set(data.filter(id => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(id)).slice(0, 2000)); render(); }
    } catch (_) { /* Ignore invalid data from another tab. */ }
  });
  matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', () => {
    try { if (!localStorage.getItem(themeKey)) applyTheme('system'); } catch (_) { applyTheme('system'); }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stopMedia();
      stopHoverVideos();
      document.querySelectorAll('video[data-community-video]').forEach(pauseCommunityVideo);
      return;
    }
    if (communityVideoObserver) {
      document.querySelectorAll('video[data-community-video]').forEach(video => {
        communityVideoObserver.unobserve(video);
        communityVideoObserver.observe(video);
      });
    }
  });
  window.addEventListener('fabi-creator-published', () => { state.limit = firstPageSize; loadCatalog(); });
  $('#currentYear').textContent = String(new Date().getFullYear());
  restoreTheme();
  restorePendingOrder();
  try {
    const pendingBoost = JSON.parse(localStorage.getItem(boostOrderKey) || 'null');
    if (pendingBoost && /^[a-f0-9-]{36}$/i.test(String(pendingBoost.orderId || '')) && /^[a-zA-Z0-9_-]{1,80}$/.test(String(pendingBoost.stickerId || '')) && pendingBoost.qrCode && pendingBoost.copyPaste) {
      state.boostStickerId = pendingBoost.stickerId;
      renderBoostCheckout(pendingBoost, false);
      $('#boostCheckoutStatus').textContent = 'PIX pendente recuperado neste navegador. Aguardando o Mercado Pago…';
      setTimeout(() => { if (!$('#boostDialog').open) $('#boostDialog').showModal(); syncDialogLock(); }, 80);
    }
  } catch (_) { /* Dados locais inválidos não impedem a galeria. */ }
  updateSavedCount();
  if (state.redeemCode) {
    setTimeout(async () => {
      await refreshRedeemStatus();
      if (!state.redeemCode) return;
      openCart();
      $('#checkoutPanel').scrollIntoView({ behavior: 'auto', block: 'start' });
    }, 80);
  }
  // Origem inicial pela URL: a página SSR /figurinhas/oficial aponta para cá
  // com ?origem=oficial. Aceita os dois idiomas para não quebrar links.
  const initialOrigin = new URLSearchParams(location.search).get('origem');
  if (initialOrigin === 'oficial' || initialOrigin === 'official') state.origin = 'official';
  else if (initialOrigin === 'comunidade' || initialOrigin === 'community') state.origin = 'community';
  else if (initialOrigin === 'todas' || initialOrigin === 'all') state.origin = 'all';
  syncOriginButtons();
  loadCatalog().catch(error => {
    state.loading = false;
    state.source = 'error';
    $('#reloadButton').disabled = false;
    $('#connectionBox').className = 'connection-box error';
    $('#connectionText').textContent = 'Falha inesperada ao carregar a galeria: ' + error.message;
    render();
  });
  window.setInterval(() => { if (!document.hidden) refreshActiveBoosts(); }, 60000);
})();
