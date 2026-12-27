/* Navegação compartilhada: loja, modelos, Creator e páginas públicas. */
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
    carrinho: '<path d="M3 4h2l2.2 11.1a2 2 0 0 0 2 1.6h8.3a2 2 0 0 0 1.9-1.4L21 9H6"/><circle cx="10" cy="20" r="1"/><circle cx="18" cy="20" r="1"/>'
  };
  const href = {
    inicio: isStore ? '#inicio' : '/figurinhas',
    modelos: '/figurinhas/criar-carta',
    loja: isStore ? '#catalogo' : '/figurinhas#catalogo',
    carrinho: '/figurinhas?carrinho=1#catalogo'
  };
  function inferredActive() {
    if (configuredActive) return configuredActive;
    if (path === '/figurinhas/criar-carta') return 'modelos';
    if (path === '/criar-figurinha') return 'criar';
    if (/^\/figurinhas\/(oficial|categoria\/|pack\/)/.test(path) || /^\/figurinhas\/[a-zA-Z0-9_-]+$/.test(path)) return 'loja';
    if (isStore && location.hash === '#modelos') return 'modelos';
    if (isStore && location.hash === '#catalogo') return 'loja';
    if (isStore && location.hash === '#criador') return 'criar';
    return isStore ? 'inicio' : 'loja';
  }
  let active = inferredActive();
  const nav = document.createElement('nav');
  nav.className = 'fabi-fig-nav fabi-nav5';
  nav.setAttribute('aria-label', 'Navegação de figurinhas');
  nav.innerHTML =
    '<a class="fabi-fig-nav__item fabi-nav5__item" href="' + href.inicio + '" data-fnav="inicio"><svg viewBox="0 0 24 24" aria-hidden="true">' + icons.inicio + '</svg><span>Início</span></a>' +
    '<a class="fabi-fig-nav__item fabi-nav5__item" href="' + href.modelos + '" data-fnav="modelos"><svg viewBox="0 0 24 24" aria-hidden="true">' + icons.modelos + '</svg><span>Modelos</span></a>' +
    '<button class="fabi-fig-nav__item fabi-fig-nav__criar fabi-nav5__item fabi-nav5__criar" type="button" data-fnav="criar" data-fabi-create-open aria-haspopup="dialog" aria-label="Criar figurinha: escolher modelo com foto ou publicar e ganhar 80%"><svg viewBox="0 0 24 24" aria-hidden="true">' + icons.criar + '</svg><span>Criar</span></button>' +
    '<a class="fabi-fig-nav__item fabi-nav5__item" href="' + href.loja + '" data-fnav="loja"><svg viewBox="0 0 24 24" aria-hidden="true">' + icons.loja + '</svg><span>Figurinhas</span></a>' +
    (isStore
      ? '<button class="fabi-fig-nav__item fabi-nav5__item" id="navCartButton" type="button" data-fnav="carrinho" aria-haspopup="dialog" aria-controls="cartDialog" aria-label="Abrir carrinho"><svg viewBox="0 0 24 24" aria-hidden="true">' + icons.carrinho + '</svg><span>Carrinho</span><b class="fabi-fig-nav__badge fabi-nav5__badge" id="navCartCount" hidden>0</b></button>'
      : '<a class="fabi-fig-nav__item fabi-nav5__item" href="' + href.carrinho + '" data-fnav="carrinho" aria-label="Abrir carrinho na loja"><svg viewBox="0 0 24 24" aria-hidden="true">' + icons.carrinho + '</svg><span>Carrinho</span><b class="fabi-fig-nav__badge fabi-nav5__badge" id="navCartCount" hidden>0</b></a>');

  const sheet = document.createElement('dialog');
  sheet.className = 'fabi-fig-sheet';
  sheet.id = 'fabiCreateSheet';
  sheet.setAttribute('aria-labelledby', 'fabiCreateSheetTitle');
  sheet.innerHTML =
    '<div class="fabi-fig-sheet__inner"><div class="fabi-fig-sheet__grab" aria-hidden="true"></div>' +
    '<div class="fabi-fig-sheet__top"><div><p class="fabi-fig-sheet__eyebrow">CRIAR NA FABI BOT</p><h2 id="fabiCreateSheetTitle">Qual é a sua ideia?</h2></div>' +
    '<button class="fabi-fig-sheet__close" type="button" data-fabi-create-close aria-label="Fechar">×</button></div>' +
    '<p class="fabi-fig-sheet__sub">Dois jeitos de criar: usar um modelo pronto com a sua foto, ou criar do seu próprio vídeo e ganhar vendendo.</p>' +
    '<a class="fabi-fig-choice fabi-fig-choice--modelo" href="/figurinhas/criar-carta"><span class="fabi-fig-choice__icon" aria-hidden="true">🎭</span><span><strong>Usar modelo pronto com minha foto</strong><small>Carta de Invocação ou Jornal da Fabi já prontos: é só colocar a foto. Prévia grátis, entrega no WhatsApp.</small></span><span class="fabi-fig-choice__price">R$ 1,99</span></a>' +
    '<div class="fabi-fig-choice__models"><a href="/figurinhas/criar-carta?modelo=carta">🃏 Carta de Invocação</a><a href="/figurinhas/criar-carta?modelo=jornal">📺 Jornal da Fabi</a></div>' +
    '<a class="fabi-fig-choice" href="/criar-figurinha"><span class="fabi-fig-choice__icon" aria-hidden="true">🎬</span><span><strong>Criar do meu vídeo e ganhar 80%</strong><small>Envie seu vídeo, crie sua figurinha, publique e ganhe 80% por venda (R$ 0,25 → R$ 0,20; saque de R$ 1,00).</small></span><span class="fabi-fig-choice__price">80%</span></a>' +
    '<a class="fabi-fig-choice" href="' + href.loja + '"><span class="fabi-fig-choice__icon" aria-hidden="true">🛍️</span><span><strong>Comprar figurinhas prontas</strong><small>Oficiais, comunidade e packs para receber no WhatsApp.</small></span><span class="fabi-fig-choice__price">desde R$ 0,15</span></a>' +
    '</div>';

  function desktopHTML() {
    return '<a href="' + href.modelos + '" data-fnav="modelos">Modelos prontos</a>' +
      '<a href="' + href.loja + '" data-fnav="loja">Figurinhas</a>' +
      '<a href="/criar-figurinha" data-fnav="criar">Creator · ganhe 80%</a>' +
      '<button class="fabi-fig-desktop__criar" type="button" data-fabi-create-open aria-haspopup="dialog">＋ Criar</button>';
  }
  function syncActive() {
    document.querySelectorAll('[data-fnav]').forEach(el => {
      const on = el.dataset.fnav === active;
      el.classList.toggle('is-active', on);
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
  function openSheet() {
    if (!sheet.open) sheet.showModal();
    syncVisibility();
    const first = sheet.querySelector('.fabi-fig-choice');
    if (first) first.focus();
  }
  function mount() {
    if (!document.body) return;
    document.body.classList.add('has-fabi-figurinhas-nav', 'has-fabi-bottom-nav');
    document.querySelectorAll('[data-fabi-desktop-nav]').forEach(el => {
      el.classList.add('fabi-fig-desktop');
      el.innerHTML = desktopHTML();
    });
    document.body.append(nav, sheet);
    document.querySelectorAll('[data-fabi-create-open]').forEach(el => el.addEventListener('click', openSheet));
    const navCart = document.getElementById('navCartButton');
    if (isStore && navCart) navCart.addEventListener('click', () => { const top = document.getElementById('cartButton'); if (top) top.click(); });
    sheet.querySelector('[data-fabi-create-close]').addEventListener('click', () => sheet.close());
    sheet.addEventListener('click', event => { if (event.target === sheet) sheet.close(); });
    sheet.addEventListener('close', syncVisibility);
    document.addEventListener('focusin', syncVisibility);
    document.addEventListener('focusout', () => setTimeout(syncVisibility, 80));
    new MutationObserver(syncVisibility).observe(document.body, { attributes: true, subtree: true, attributeFilter: ['open', 'class'] });
    window.addEventListener('storage', syncCart);
    window.addEventListener('focus', syncCart);
    document.addEventListener('fabi-cart-changed', syncCart);
    if (isStore && 'IntersectionObserver' in window) {
      const sections = [['inicio', 'inicio'], ['modelos', 'modelos'], ['criador', 'criar'], ['catalogo', 'loja']]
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
  window.FabiFigurinhasNav = { openCreate: openSheet, syncCart, setActive(value) { active = value; syncActive(); } };
})();
