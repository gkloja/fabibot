/* Navegação compartilhada: loja, carteira (modal de afiliados), Creator (/criar-figurinha) e páginas públicas. */
(function () {
  'use strict';
  if (window.__fabiFigurinhasNav) return;
  window.__fabiFigurinhasNav = true;
  const script = document.currentScript;
  const path = location.pathname.replace(/\/+$/, '') || '/';
  const isStore = path === '/figurinhas';
  const configuredActive = script && script.dataset.active;
  const icons = {
    inicio: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
    modelos: '<rect x="3" y="5" width="13" height="16" rx="2"/><path d="M16 5l5 3v11a2 2 0 0 1-2 2h-3M7 10h5M7 14h5"/>',
    criar: '<path d="M12 5v14M5 12h14"/>',
    loja: '<path d="M4 7h16l-1.2 12a2 2 0 0 1-2 1.8H7.2a2 2 0 0 1-2-1.8L4 7Zm4 0a4 4 0 0 1 8 0"/>',
    carrinho: '<path d="M3 4h2l2.2 11.1a2 2 0 0 0 2 1.6h8.3a2 2 0 0 0 1.9-1.4L21 9H6"/><circle cx="10" cy="20" r="1"/><circle cx="18" cy="20" r="1"/>',
    carteira: '<path d="M3 7a2 2 0 0 1 2-2h13a1 1 0 0 1 1 1v2"/><path d="M3 7v10a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1H5a2 2 0 0 1-2-2Z"/><circle cx="16.5" cy="14" r="1.1"/>'
  };
  const href = {
    inicio: isStore ? '#inicio' : '/figurinhas',
    modelos: '/figurinhas/criar-carta',
    criar: '/criar-figurinha',
    carteira: '/criar-figurinha#myCreationsSection', /* fallback se fabi-carteira.js não carregar */
    loja: isStore ? '#catalogo' : '/figurinhas#catalogo',
    carrinho: '/figurinhas?carrinho=1#catalogo'
  };
  function inferredActive() {
    if (configuredActive) return configuredActive;
    if (path === '/figurinhas/criar-carta') return 'modelos';
    if (path === '/criar-figurinha') return 'criar';
    if (/^\/figurinhas\/(oficial|categoria\/|pack\/)/.test(path) || /^\/figurinhas\/[a-zA-Z0-9_-]+$/.test(path)) return 'loja';
    if (isStore && location.hash === '#catalogo') return 'loja';
    if (isStore && location.hash === '#criador') return 'criar';
    return isStore ? 'inicio' : 'loja';
  }
  if (isStore && location.hash === '#modelos') location.replace('/criar-figurinha#modelos');
  let active = inferredActive();
  const nav = document.createElement('nav');
  nav.className = 'fabi-fig-nav fabi-nav5';
  nav.setAttribute('aria-label', 'Navegação de figurinhas');
  nav.innerHTML =
    '<a class="fabi-fig-nav__item fabi-nav5__item" href="' + href.inicio + '" data-fnav="inicio"><svg viewBox="0 0 24 24" aria-hidden="true">' + icons.inicio + '</svg><span>Início</span></a>' +
    '<button class="fabi-fig-nav__item fabi-nav5__item" type="button" data-fnav="carteira" data-fabi-carteira-open aria-haspopup="dialog" aria-label="Abrir carteira e ganhar 20% compartilhando"><svg viewBox="0 0 24 24" aria-hidden="true">' + icons.carteira + '</svg><span>Carteira</span></button>' +
    '<a class="fabi-fig-nav__item fabi-fig-nav__criar fabi-nav5__item fabi-nav5__criar" href="' + href.criar + '" data-fnav="criar" aria-label="Criar figurinha do seu vídeo e ganhar 80%"><svg viewBox="0 0 24 24" aria-hidden="true">' + icons.criar + '</svg><span>Criar</span></a>' +
    '<a class="fabi-fig-nav__item fabi-nav5__item" href="' + href.loja + '" data-fnav="loja"><svg viewBox="0 0 24 24" aria-hidden="true">' + icons.loja + '</svg><span>Figurinhas</span></a>' +
    (isStore
      ? '<button class="fabi-fig-nav__item fabi-nav5__item" id="navCartButton" type="button" data-fnav="carrinho" aria-haspopup="dialog" aria-controls="cartDialog" aria-label="Abrir carrinho"><svg viewBox="0 0 24 24" aria-hidden="true">' + icons.carrinho + '</svg><span>Carrinho</span><b class="fabi-fig-nav__badge fabi-nav5__badge" id="navCartCount" hidden>0</b></button>'
      : '<a class="fabi-fig-nav__item fabi-nav5__item" href="' + href.carrinho + '" data-fnav="carrinho" aria-label="Abrir carrinho na loja"><svg viewBox="0 0 24 24" aria-hidden="true">' + icons.carrinho + '</svg><span>Carrinho</span><b class="fabi-fig-nav__badge fabi-nav5__badge" id="navCartCount" hidden>0</b></a>');

  function desktopHTML() {
    return '<a href="' + href.loja + '" data-fnav="loja">Figurinhas</a>' +
      '<a href="' + href.modelos + '" data-fnav="modelos">Modelos prontos</a>' +
      '<button type="button" data-fnav="carteira" data-fabi-carteira-open aria-haspopup="dialog">Carteira</button>' +
      '<a class="fabi-fig-desktop__criar" href="' + href.criar + '" data-fnav="criar">＋ Criar</a>';
  }
  function syncActive() {
    document.querySelectorAll('[data-fnav]').forEach(el => {
      const on = el.dataset.fnav === active;
      /* Modelos saíram do menu inferior: lá quem acende é o Criar. */
      const bottomCreate = active === 'modelos' && el.dataset.fnav === 'criar' && el.classList.contains('fabi-fig-nav__item');
      el.classList.toggle('is-active', on || bottomCreate);
      if (on) el.setAttribute('aria-current', 'page'); else el.removeAttribute('aria-current');
    });
  }
  function cartCount() {
    try {
      const saved = JSON.parse(localStorage.getItem('fabi_sticker_cart_v1') || '[]');
      return Array.isArray(saved) ? saved.filter(v => typeof v === 'string' && /^(sticker|pack):[a-zA-Z0-9_-]{1,80}$/.test(v)).length : 0;
    } catch (_) { return 0; }
  }
  function syncCart() {
    const badge = document.getElementById('navCartCount');
    if (!badge) return;
    const count = cartCount();
    badge.textContent = String(count);
    badge.hidden = count === 0;
  }
  function syncVisibility() {
    const dialogOpen = Boolean(document.querySelector('dialog[open]'));
    const editing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement && document.activeElement.tagName || '');
    document.body.classList.toggle('fabi-fig-nav-oculta', dialogOpen || editing);
    document.body.classList.toggle('fabi-nav-oculta', dialogOpen || editing);
  }
  function openCreate() { location.href = href.criar; }
  let carteiraLoading = null;
  function loadCarteira() {
    if (window.FabiCarteira) return Promise.resolve(window.FabiCarteira);
    if (carteiraLoading) return carteiraLoading;
    carteiraLoading = new Promise((resolve, reject) => {
      const base = script && script.src ? script.src.replace(/fabi-figurinhas-nav\.js.*$/, '') : '/assets/';
      const el = document.createElement('script');
      el.src = base + 'fabi-carteira.js?v=20261228afiliados1';
      el.onload = () => window.FabiCarteira ? resolve(window.FabiCarteira) : reject(new Error('carteira indisponível'));
      el.onerror = () => { carteiraLoading = null; reject(new Error('carteira indisponível')); };
      document.head.appendChild(el);
    });
    return carteiraLoading;
  }
  function openCarteira() {
    loadCarteira()
      .then(carteira => carteira.open({ motivo: 'menu' }))
      .catch(() => { location.href = href.carteira; });
  }
  /* Captura ?ref= já na nav (defer, antes do analytics e de qualquer
     replaceState da loja/modelos): salva a atribuição de 30 dias, limpa a
     URL e deixa o clique pendente para a carteira.js registrar. O modal
     só monta ao abrir. */
  (function captureRefEarly() {
    try {
      const params = new URLSearchParams(location.search);
      if (!params.has('ref')) return;
      const code = String(params.get('ref') || '').trim();
      const url = new URL(location.href);
      url.searchParams.delete('ref');
      history.replaceState(history.state, '', url.pathname + (url.searchParams.toString() ? '?' + url.searchParams.toString() : '') + url.hash);
      if (!/^[A-Za-z0-9][A-Za-z0-9_-]{2,39}$/.test(code)) return;
      let own = null;
      try { own = (JSON.parse(localStorage.getItem('fabi_carteira') || 'null') || {}).refCode || null; } catch (_) {}
      if (own && code.toLowerCase() === String(own).toLowerCase()) return; /* nunca atribui a si */
      localStorage.setItem('fabi_ref', JSON.stringify({ code, ts: Date.now() }));
      const sticker = params.get('sticker');
      const cleanPath = path;
      let productId = 'geral', productName = '';
      const packMatch = cleanPath.match(/^\/figurinhas\/pack\/([a-zA-Z0-9_-]{1,80})$/);
      const detailMatch = cleanPath.match(/^\/figurinhas\/([a-zA-Z0-9_-]{1,80})$/);
      if (sticker && /^[a-zA-Z0-9_-]{1,80}$/.test(sticker)) productId = sticker;
      else if (packMatch) { productId = 'pack:' + packMatch[1]; productName = String(document.title || '').split('|')[0].split('—')[0].trim().slice(0, 120); }
      else if (cleanPath === '/figurinhas/criar-carta') {
        /* A página limpa ?modelo= no parse; o botão ativo diz qual é. */
        const jornalBtn = document.getElementById('modelJornal');
        const modelo = params.get('modelo') === 'jornal' || (jornalBtn && jornalBtn.getAttribute('aria-pressed') === 'true') ? 'jornal' : 'carta';
        productId = 'modelo:' + modelo;
        productName = modelo === 'jornal' ? 'Jornal da Fabi' : 'Carta de Invocação';
      } else if (detailMatch && !['oficial', 'criar-carta', 'criar'].includes(detailMatch[1])) {
        productId = detailMatch[1];
        productName = String(document.title || '').split('|')[0].split('—')[0].trim().slice(0, 120);
      }
      sessionStorage.setItem('fabi_ref_pendente', JSON.stringify({ ref: code, productId, productName }));
    } catch (_) { /* atribuição é best-effort; nunca quebra a navegação */ }
  })();
  loadCarteira().catch(() => {});
  function mount() {
    if (!document.body) return;
    document.body.classList.add('has-fabi-figurinhas-nav', 'has-fabi-bottom-nav');
    document.querySelectorAll('[data-fabi-desktop-nav]').forEach(el => {
      el.classList.add('fabi-fig-desktop');
      el.innerHTML = desktopHTML();
    });
    document.body.append(nav);
    document.querySelectorAll('[data-fabi-create-open]').forEach(el => el.addEventListener('click', openCreate));
    document.querySelectorAll('[data-fabi-carteira-open]').forEach(el => el.addEventListener('click', openCarteira));
    const navCart = document.getElementById('navCartButton');
    if (isStore && navCart) navCart.addEventListener('click', () => { const top = document.getElementById('cartButton'); if (top) top.click(); });
    document.addEventListener('focusin', syncVisibility);
    document.addEventListener('focusout', () => setTimeout(syncVisibility, 80));
    new MutationObserver(syncVisibility).observe(document.body, { attributes: true, subtree: true, attributeFilter: ['open', 'class'] });
    window.addEventListener('storage', syncCart);
    window.addEventListener('focus', syncCart);
    document.addEventListener('fabi-cart-changed', syncCart);
    if (isStore && 'IntersectionObserver' in window) {
      const sections = [['inicio', 'inicio'], ['criador', 'criar'], ['catalogo', 'loja']]
        .map(([id, key]) => [document.getElementById(id), key]).filter(([el]) => el);
      const observer = new IntersectionObserver(entries => {
        entries.forEach(entry => {
          if (entry.isIntersecting) { active = entry.target.dataset.fnavSection; syncActive(); }
        });
      }, { rootMargin: '-38% 0px -52% 0px', threshold: 0 });
      sections.forEach(([el, key]) => { el.dataset.fnavSection = key; observer.observe(el); });
    }
    syncActive();
    syncCart();
    syncVisibility();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true });
  else mount();
  window.FabiFigurinhasNav = { openCreate, openCarteira, syncCart, setActive(value) { active = value; syncActive(); } };
})();
