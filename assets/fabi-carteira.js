/* Fabi Carteira — afiliados (20% ao compartilhar) + saldo Creator vinculado.
   Carregado pela navegação compartilhada (fabi-figurinhas-nav.js) em toda a
   família de figurinhas. Captura ?ref=, guarda a atribuição por 30 dias,
   monta o modal só ao abrir e expõe window.FabiCarteira para a loja.
   Sem PII no analytics; token e refCode ficam só no localStorage. */
(function () {
  'use strict';
  if (window.__fabiCarteira) return;
  window.__fabiCarteira = true;

  var REF_KEY = 'fabi_ref';
  var WALLET_KEY = 'fabi_carteira';
  var CLICKS_KEY = 'fabi_ref_cliques';
  var REF_TTL_MS = 30 * 24 * 60 * 60 * 1000;
  var REF_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{2,39}$/;

  /* ---------- utilidades ---------- */
  function lsGet(key) { try { return localStorage.getItem(key); } catch (_) { return null; } }
  function lsSet(key, value) { try { localStorage.setItem(key, value); } catch (_) {} }
  function lsDel(key) { try { localStorage.removeItem(key); } catch (_) {} }
  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function money(cents) {
    var v = Number(cents) || 0;
    return (v / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }
  function track(name, params) {
    try {
      if (typeof window.fabiTrack === 'function') {
        var p = { page_path: location.pathname };
        if (params) for (var k in params) p[k] = params[k];
        window.fabiTrack(name, p);
      }
    } catch (_) {}
  }

  /* ---------- carteira local ---------- */
  function wallet() {
    try {
      var w = JSON.parse(lsGet(WALLET_KEY) || 'null');
      if (w && typeof w.walletToken === 'string' && w.walletToken && REF_RE.test(String(w.refCode || ''))) return w;
    } catch (_) {}
    return null;
  }
  function ownRef() { var w = wallet(); return w ? String(w.refCode) : null; }

  /* ---------- atribuição ?ref= ---------- */
  function attribution() {
    try {
      var saved = JSON.parse(lsGet(REF_KEY) || 'null');
      if (!saved || !REF_RE.test(String(saved.code || ''))) return null;
      if (!saved.ts || Date.now() - Number(saved.ts) > REF_TTL_MS) { lsDel(REF_KEY); return null; }
      var own = ownRef();
      if (own && String(saved.code).toLowerCase() === own.toLowerCase()) return null;
      return String(saved.code);
    } catch (_) { return null; }
  }
  function checkoutAttribution() {
    var out = {};
    var ref = attribution();
    var own = ownRef();
    if (ref) out.ref = ref;
    if (own) out.buyerRef = own;
    return out;
  }
  function productFromLocation() {
    var params = new URLSearchParams(location.search);
    var sticker = params.get('sticker');
    if (sticker && /^[a-zA-Z0-9_-]{1,80}$/.test(sticker)) return { productId: sticker, productName: '' };
    var path = location.pathname.replace(/\/+$/, '');
    var m = path.match(/^\/figurinhas\/pack\/([a-zA-Z0-9_-]{1,80})$/);
    if (m) return { productId: 'pack:' + m[1], productName: cleanTitle() };
    if (path === '/figurinhas/criar-carta') {
      var jornalBtn = document.getElementById('modelJornal');
      var modelo = params.get('modelo') === 'jornal' || (jornalBtn && jornalBtn.getAttribute('aria-pressed') === 'true') ? 'jornal' : 'carta';
      return { productId: 'modelo:' + modelo, productName: modelo === 'jornal' ? 'Jornal da Fabi' : 'Carta de Invocação' };
    }
    m = path.match(/^\/figurinhas\/([a-zA-Z0-9_-]{1,80})$/);
    if (m && ['oficial', 'criar-carta', 'criar'].indexOf(m[1]) === -1) return { productId: m[1], productName: cleanTitle() };
    return { productId: 'geral', productName: '' };
  }
  function cleanTitle() {
    return String(document.title || '').split('|')[0].split('—')[0].trim().slice(0, 120);
  }
  function captureRef() {
    var params;
    try { params = new URLSearchParams(location.search); } catch (_) { return; }
    if (!params.has('ref')) return;
    var code = String(params.get('ref') || '').trim();
    /* Canonical limpo: o ref sai da URL sempre, válido ou não. */
    try {
      var url = new URL(location.href);
      url.searchParams.delete('ref');
      history.replaceState(history.state, '', url.pathname + (url.searchParams.toString() ? '?' + url.searchParams.toString() : '') + url.hash);
    } catch (_) {}
    if (!REF_RE.test(code)) return;
    var own = ownRef();
    if (own && code.toLowerCase() === own.toLowerCase()) return; /* nunca atribui a si */
    var product = productFromLocation();
    lsSet(REF_KEY, JSON.stringify({ code: code, ts: Date.now() }));
    registerClick(code, product);
  }

  /* ---------- transporte ----------
     Produção: mesmo proxy público da loja (loja-config.js), porque as rotas
     /api/figurinhas/carteira* vivem no backend Bronxys. Localhost (dev/teste)
     chama a rota relativa. window.FABI_CARTEIRA_API_BASE força uma base. */
  function apiUrl(path) {
    if (typeof window.FABI_CARTEIRA_API_BASE === 'string') {
      return window.FABI_CARTEIRA_API_BASE.replace(/\/$/, '') + path;
    }
    if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return path;
    var cfg = window.FABI_FIGURINHAS_CONFIG || {};
    var backend = String(window.API_BACKEND || cfg.backend || 'http://br2.bronxyshost.com:4009').replace(/\/$/, '');
    var proxy = String(window.PROXY_HOST || cfg.proxy || 'https://orange-hill-2e61.gbscabral15.workers.dev').replace(/\/$/, '');
    var host = 'br2.bronxyshost.com:4009';
    try { host = new URL(backend).host; } catch (_) {}
    return proxy + '/' + host + '/proxy?url=' + encodeURIComponent(backend + path);
  }
  function api(path, body) {
    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, 15000) : null;
    return fetch(apiUrl(path), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {}),
      cache: 'no-store',
      credentials: 'omit',
      signal: controller ? controller.signal : undefined
    }).then(function (response) {
      return response.json().catch(function () { return null; }).then(function (data) {
        if (timer) clearTimeout(timer);
        if (!response.ok || !data || data.ok === false) {
          var err = new Error((data && (data.error || data.message)) || ('HTTP ' + response.status));
          err.status = response.status;
          err.payload = data;
          throw err;
        }
        return data;
      });
    }, function (err) {
      if (timer) clearTimeout(timer);
      throw err;
    });
  }
  function backendDown(err) {
    /* Antes do restart do backend a rota não existe: mensagem honesta. */
    return !err || !err.status || err.status === 404 || err.status >= 500;
  }

  /* ---------- links com comissão ---------- */
  function withRef(url) {
    var own = ownRef();
    if (!own) return url;
    try {
      var u = new URL(url, location.origin);
      u.searchParams.set('ref', own);
      return u.href;
    } catch (_) { return url; }
  }
  function generalLink() { return withRef(location.origin + '/figurinhas'); }
  function linkForProduct(productId) {
    var id = String(productId || '');
    if (id.indexOf('pack:') === 0) return withRef(location.origin + '/figurinhas/pack/' + encodeURIComponent(id.slice(5)));
    if (id.indexOf('modelo:') === 0) {
      var modelo = id.slice(7) === 'jornal' ? 'jornal' : 'carta';
      return withRef(location.origin + '/figurinhas/criar-carta?modelo=' + modelo);
    }
    if (id.indexOf('sticker:') === 0) id = id.slice(8);
    if (/^[a-zA-Z0-9_-]{1,80}$/.test(id) && id !== 'geral') {
      return withRef(location.origin + '/figurinhas?sticker=' + encodeURIComponent(id));
    }
    return generalLink();
  }

  /* ---------- toast leve (fora do modal) ---------- */
  var toastTimer = null;
  function toast(message) {
    ensureStyle();
    var el = document.getElementById('fabi-carteira-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'fabi-carteira-toast';
      el.className = 'fabi-carteira-toast';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    el.textContent = message;
    el.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-visible'); }, 3400);
  }
  function copyText(text, doneMessage) {
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (_) {}
      ta.remove();
      toast(ok ? doneMessage : 'Não foi possível copiar automaticamente. Copie o link manualmente.');
    }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () { toast(doneMessage); }, fallback);
    } else fallback();
  }

  /* ---------- compartilhar com comissão ----------
     opts: {url, text, title, via: native|whatsapp|facebook|x|copy, tipo}
     Sem carteira: abre a ativação primeiro e, ao ativar, mostra o link
     pronto para compartilhar (gesto novo, sem perder o compartilhamento). */
  var pendingShare = null;
  function share(opts) {
    opts = opts || {};
    var baseUrl = opts.url || (location.origin + '/figurinhas');
    var text = opts.text || 'Olha essas figurinhas da Fabi Bot';
    if (!wallet()) {
      pendingShare = { url: baseUrl, text: text, title: opts.title || text, via: opts.via || 'native', tipo: opts.tipo || 'figurinha' };
      open({ motivo: 'compartilhar' });
      return;
    }
    doShare({ url: withRef(baseUrl), text: text, title: opts.title || text, via: opts.via || 'native', tipo: opts.tipo || 'figurinha' });
  }
  function doShare(s) {
    track('compartilhar_figurinha', { tipo: s.tipo, canal: s.via });
    if (s.via === 'copy') return copyText(s.url, 'Link com sua comissão copiado. 💰');
    if (s.via === 'whatsapp') return openWindow('https://wa.me/?text=' + encodeURIComponent(s.text + ' ' + s.url), s);
    if (s.via === 'facebook') return openWindow('https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(s.url), s);
    if (s.via === 'x') return openWindow('https://twitter.com/intent/tweet?text=' + encodeURIComponent(s.text) + '&url=' + encodeURIComponent(s.url), s);
    nativeShare(s);
  }
  function openWindow(url, s) {
    var opened = null;
    try { opened = window.open(url, '_blank'); } catch (_) {}
    if (opened) { try { opened.opener = null; } catch (_) {} }
    else nativeShare(s);
  }
  function nativeShare(s) {
    if (!navigator.share) return copyText(s.url, 'Link com sua comissão copiado. 💰');
    try {
      var pending = navigator.share({ title: s.title, text: s.text, url: s.url });
      if (pending && typeof pending.catch === 'function') {
        pending.catch(function (err) {
          if (err && err.name !== 'AbortError') copyText(s.url, 'Link com sua comissão copiado. 💰');
        });
      }
    } catch (err) {
      if (!err || err.name !== 'AbortError') copyText(s.url, 'Link com sua comissão copiado. 💰');
    }
  }

  /* ---------- modal ---------- */
  var dialog = null;
  var lastOpener = null;
  var currentData = null;

  function ensureStyle() {
    if (document.getElementById('fabi-carteira-css')) return;
    var style = document.createElement('style');
    style.id = 'fabi-carteira-css';
    style.textContent = CSS;
    document.head.appendChild(style);
  }
  function ensureDialog() {
    ensureStyle();
    if (dialog) return dialog;
    dialog = document.createElement('dialog');
    dialog.className = 'fabi-carteira';
    dialog.id = 'fabiCarteiraDialog';
    dialog.setAttribute('aria-labelledby', 'fabiCarteiraTitle');
    dialog.innerHTML =
      '<div class="fc-shell">' +
        '<header class="fc-head">' +
          '<div><p class="fc-eyebrow">FABI CARTEIRA</p><h2 id="fabiCarteiraTitle">Compartilhe e ganhe 20%</h2></div>' +
          '<button class="fc-close" type="button" data-fc-close aria-label="Fechar carteira">×</button>' +
        '</header>' +
        '<div class="fc-body" id="fabiCarteiraBody"></div>' +
      '</div>';
    document.body.appendChild(dialog);
    dialog.addEventListener('click', function (event) {
      if (event.target.closest('[data-fc-close]')) { close(); return; }
      if (event.target === dialog) {
        var rect = dialog.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) close();
      }
    });
    dialog.addEventListener('close', function () {
      if (lastOpener && document.contains(lastOpener)) { try { lastOpener.focus(); } catch (_) {} }
      lastOpener = null;
    });
    return dialog;
  }
  function body() { return document.getElementById('fabiCarteiraBody'); }
  function setBody(html) { body().innerHTML = html; body().scrollTop = 0; }

  function open(opts) {
    opts = opts || {};
    ensureDialog();
    if (!dialog.open) {
      lastOpener = document.activeElement;
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    }
    track('abrir_carteira', { tem_carteira: wallet() ? 'sim' : 'nao', motivo: opts.motivo || 'menu' });
    if (wallet()) loadData();
    else renderActivation(opts.motivo === 'compartilhar');
    var first = dialog.querySelector('[data-fc-autofocus]') || dialog.querySelector('.fc-close');
    if (first) { try { first.focus(); } catch (_) {} }
  }
  function close() {
    if (dialog && dialog.open) dialog.close();
    else if (dialog) dialog.removeAttribute('open');
  }

  /* ----- sem carteira: ativação ----- */
  function renderActivation(fromShare, errorMessage) {
    setBody(
      (fromShare
        ? '<p class="fc-lead">Ative sua carteira grátis para compartilhar <strong>ganhando 20% de cada venda</strong> pelo seu link. Leva 5 segundos. 💰</p>'
        : '<p class="fc-lead">Compartilhe figurinhas, packs e modelos com seu link e ganhe <strong>20% de cada venda</strong> feita por ele. Sem custo, sem cadastro complicado.</p>') +
      '<ul class="fc-exemplos">' +
        '<li><span>Figurinha com áudio · R$ 0,25</span><b>você ganha R$ 0,05</b></li>' +
        '<li><span>Pack de figurinhas</span><b>você ganha ± R$ 0,64</b></li>' +
        '<li><span>Modelo com foto · R$ 1,99</span><b>você ganha R$ 0,40</b></li>' +
      '</ul>' +
      '<form id="fcActivateForm" novalidate>' +
        '<label class="fc-label" for="fcName">Seu nome <small>(opcional)</small></label>' +
        '<input class="fc-input" id="fcName" type="text" maxlength="60" autocomplete="name" placeholder="Como quer ser chamado(a)?">' +
        '<label class="fc-label" for="fcCreatorCode">Já sou Creator <small>(opcional — vincule seu código para juntar os saldos)</small></label>' +
        '<input class="fc-input" id="fcCreatorCode" type="text" maxlength="40" autocomplete="off" autocapitalize="characters" placeholder="FABI-...">' +
        (errorMessage ? '<p class="fc-error" role="alert">' + esc(errorMessage) + '</p>' : '') +
        '<button class="fc-primary" type="submit" data-fc-autofocus>Ativar minha carteira</button>' +
        '<p class="fc-note">Saque a partir de R$ 1,00 via Pix. Seu link fica salvo neste aparelho.</p>' +
      '</form>'
    );
    document.getElementById('fcActivateForm').addEventListener('submit', function (event) {
      event.preventDefault();
      activate(fromShare);
    });
  }
  function activate(fromShare) {
    var name = document.getElementById('fcName').value.trim().slice(0, 60);
    var creatorCode = document.getElementById('fcCreatorCode').value.trim().slice(0, 40);
    var button = dialog.querySelector('#fcActivateForm .fc-primary');
    if (creatorCode && !/^[A-Za-z0-9-]{4,40}$/.test(creatorCode)) {
      renderActivation(fromShare, 'Confira o código Creator: ele começa com FABI- e não tem espaços.');
      document.getElementById('fcName').value = name;
      document.getElementById('fcCreatorCode').value = creatorCode;
      return;
    }
    button.disabled = true;
    button.textContent = 'Ativando…';
    var payload = {};
    if (name) payload.name = name;
    if (creatorCode) payload.creatorCode = creatorCode;
    api('/api/figurinhas/carteira/ativar', payload).then(function (data) {
      if (!data.walletToken || !REF_RE.test(String(data.refCode || ''))) throw new Error('resposta-incompleta');
      lsSet(WALLET_KEY, JSON.stringify({
        walletToken: data.walletToken,
        refCode: data.refCode,
        name: name || '',
        creatorLinked: data.creatorLinked === true
      }));
      track('ativar_carteira', { vinculou_creator: creatorCode ? 'sim' : 'nao' });
      if (pendingShare) {
        var s = pendingShare;
        pendingShare = null;
        renderShareReady(s);
      } else {
        loadData();
      }
    }).catch(function (err) {
      var message = backendDown(err)
        ? 'A carteira está ativando por aqui — tente de novo em instantes. 🙏'
        : (err.message || 'Não foi possível ativar agora. Confira os dados e tente de novo.');
      renderActivation(fromShare, message);
      document.getElementById('fcName').value = name;
      document.getElementById('fcCreatorCode').value = creatorCode;
    });
  }
  function renderShareReady(s) {
    var url = withRef(s.url);
    var wa = 'https://wa.me/?text=' + encodeURIComponent(s.text + ' ' + url);
    setBody(
      '<div class="fc-success"><span aria-hidden="true">🎉</span><h3>Carteira ativada!</h3>' +
      '<p>Seu link já carrega sua comissão de 20%. É só compartilhar:</p></div>' +
      '<label class="fc-label" for="fcShareLink">Seu link com comissão</label>' +
      '<div class="fc-linkrow"><input class="fc-input" id="fcShareLink" type="text" readonly value="' + esc(url) + '">' +
      '<button class="fc-secondary" type="button" id="fcShareCopy">Copiar</button></div>' +
      '<div class="fc-actions">' +
        '<a class="fc-whats" href="' + esc(wa) + '" target="_blank" rel="noopener">Compartilhar no WhatsApp</a>' +
        '<button class="fc-secondary" type="button" id="fcShareNative" data-fc-autofocus>Mais opções…</button>' +
      '</div>' +
      '<button class="fc-ghost" type="button" id="fcShareWallet">Ver minha carteira</button>'
    );
    document.getElementById('fcShareCopy').addEventListener('click', function () {
      track('compartilhar_figurinha', { tipo: s.tipo, canal: 'copy' });
      copyText(url, 'Link com sua comissão copiado. 💰');
    });
    document.querySelector('.fc-whats').addEventListener('click', function () {
      track('compartilhar_figurinha', { tipo: s.tipo, canal: 'whatsapp' });
    });
    document.getElementById('fcShareNative').addEventListener('click', function () {
      doShare({ url: url, text: s.text, title: s.title, via: s.via === 'copy' ? 'copy' : 'native', tipo: s.tipo });
    });
    document.getElementById('fcShareWallet').addEventListener('click', loadData);
    var first = dialog.querySelector('[data-fc-autofocus]');
    if (first) { try { first.focus(); } catch (_) {} }
  }

  /* ----- com carteira: dados ----- */
  function loadData() {
    var w = wallet();
    if (!w) return renderActivation(false);
    setBody('<p class="fc-loading" role="status">Carregando sua carteira…</p>');
    api('/api/figurinhas/carteira', { walletToken: w.walletToken }).then(function (data) {
      currentData = data;
      if (data.refCode && REF_RE.test(String(data.refCode)) && data.refCode !== w.refCode) {
        w.refCode = data.refCode;
        lsSet(WALLET_KEY, JSON.stringify(w));
      }
      renderData(data);
    }).catch(function (err) {
      renderDataError(err);
    });
  }
  function renderDataError(err) {
    var message = backendDown(err)
      ? 'A carteira está ativando por aqui — tente de novo em instantes. Seu link continua valendo. 🙏'
      : 'Não foi possível carregar seu saldo agora. Tente de novo em instantes.';
    setBody(
      '<p class="fc-error" role="alert">' + esc(message) + '</p>' +
      linkBlockHTML() +
      '<button class="fc-primary" type="button" id="fcRetry" data-fc-autofocus>Tentar de novo</button>'
    );
    bindLinkBlock();
    document.getElementById('fcRetry').addEventListener('click', loadData);
  }
  function linkBlockHTML() {
    var url = generalLink();
    var wa = 'https://wa.me/?text=' + encodeURIComponent('Olha essas figurinhas da Fabi Bot 😍 ' + url);
    return '<section class="fc-section" aria-label="Meu link">' +
      '<h3>Meu link que rende 20%</h3>' +
      '<div class="fc-linkrow"><input class="fc-input" id="fcMyLink" type="text" readonly value="' + esc(url) + '" aria-label="Meu link de afiliado">' +
      '<button class="fc-secondary" type="button" id="fcCopyLink">Copiar</button></div>' +
      '<a class="fc-whats fc-whats--block" href="' + esc(wa) + '" target="_blank" rel="noopener" id="fcWhatsLink">Compartilhar no WhatsApp</a>' +
    '</section>';
  }
  function bindLinkBlock() {
    var copy = document.getElementById('fcCopyLink');
    if (copy) copy.addEventListener('click', function () {
      track('compartilhar_figurinha', { tipo: 'geral', canal: 'copy' });
      copyText(generalLink(), 'Seu link foi copiado. 💰');
    });
    var whats = document.getElementById('fcWhatsLink');
    if (whats) whats.addEventListener('click', function () {
      track('compartilhar_figurinha', { tipo: 'geral', canal: 'whatsapp' });
    });
  }

  function renderData(data) {
    var available = Number(data.availableCents) || 0;
    var affiliate = Number(data.affiliateAvailableCents) || 0;
    var creator = Number(data.creatorAvailableCents) || 0;
    var pending = Number(data.pendingCents) || 0;
    var paid = Number(data.paidCents) || 0;
    var total = Number(data.totalEarnedCents) || 0;
    var sales = Number(data.salesCount) || 0;
    var clicks = Number(data.clicksCount) || 0;
    var conversion = Number(data.conversionRate);
    if (!isFinite(conversion)) conversion = clicks > 0 ? (sales / clicks) * 100 : 0;
    if (conversion > 0 && conversion <= 1) conversion = conversion * 100;
    var minWithdraw = Number(data.minWithdrawCents) > 0 ? Number(data.minWithdrawCents) : 100;
    var canWithdraw = available >= minWithdraw;
    var progress = Math.max(0, Math.min(100, Math.round((available / minWithdraw) * 100)));
    var name = String(data.name || (wallet() && wallet().name) || '').trim();

    var html = '';
    html += '<section class="fc-balance" aria-label="Saldo">' +
      (name ? '<p class="fc-hello">Olá, ' + esc(name) + ' 👋</p>' : '') +
      '<p class="fc-balance__label">Saldo disponível para saque</p>' +
      '<p class="fc-balance__value">' + esc(money(available)) + '</p>' +
      (creator > 0 || affiliate > 0
        ? '<p class="fc-balance__split">Indicações ' + esc(money(affiliate)) + (creator > 0 ? ' · Creator ' + esc(money(creator)) : '') + '</p>'
        : '') +
      '<div class="fc-progress" role="progressbar" aria-valuemin="0" aria-valuemax="' + minWithdraw + '" aria-valuenow="' + Math.min(available, minWithdraw) + '" aria-label="Progresso até o saque mínimo de ' + esc(money(minWithdraw)) + '">' +
        '<span style="width:' + progress + '%"></span></div>' +
      '<p class="fc-progress__text">' + (canWithdraw
        ? '🎉 Saque liberado! Você já pode retirar via Pix.'
        : 'Faltam <strong>' + esc(money(minWithdraw - available)) + '</strong> para liberar o saque de ' + esc(money(minWithdraw)) + '.') + '</p>' +
      '<button class="fc-primary" type="button" id="fcWithdrawOpen"' + (canWithdraw ? '' : ' disabled aria-disabled="true"') + '>Sacar via Pix</button>' +
      '<div id="fcWithdrawBox" hidden></div>' +
    '</section>';

    html += '<section class="fc-stats" aria-label="Resumo">' +
      statHTML('Pendente', money(pending)) +
      statHTML('Total ganho', money(total)) +
      statHTML('Já recebido', money(paid)) +
      statHTML('Vendas', String(sales)) +
      statHTML('Cliques no link', String(clicks)) +
      statHTML('Conversão', conversion.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%') +
    '</section>';

    if (sales === 0 && clicks === 0) {
      html += '<section class="fc-empty"><span aria-hidden="true">🚀</span>' +
        '<h3>Sua primeira venda está a um compartilhamento de distância</h3>' +
        '<p>Mande seu link no grupo da família, nos stories ou para aquele amigo que vive pedindo figurinha. Cada venda pelo link rende 20% para você.</p></section>';
    }

    html += linkBlockHTML();

    html += '<section class="fc-section" aria-label="Como ganhar"><h3>Como ganhar</h3>' +
      '<ol class="fc-how">' +
        '<li><b>Compartilhe oficiais e packs</b><span>Botão Compartilhar na loja: 20% de cada venda pelo seu link.</span></li>' +
        '<li><b>Compartilhe os modelos com foto</b><span>Carta e Jornal por R$ 1,99 rendem R$ 0,40 por venda.</span></li>' +
        '<li><b>Crie a sua e ganhe 80%</b><span>Publique no Fabi Creator e some os dois saldos. <a href="/criar-figurinha">Criar agora →</a></span></li>' +
      '</ol></section>';

    var links = Array.isArray(data.links) ? data.links.slice() : [];
    links.sort(function (a, b) {
      return ((Number(b.sales) || 0) - (Number(a.sales) || 0)) || ((Number(b.clicks) || 0) - (Number(a.clicks) || 0));
    });
    if (links.length) {
      html += '<section class="fc-section" aria-label="Meus links"><h3>Meus links que mais rendem</h3><ul class="fc-links">' +
        links.slice(0, 5).map(function (link, index) {
          return '<li><div class="fc-links__info"><b>' + esc(link.productName || 'Figurinhas Fabi Bot') + '</b>' +
            '<small>' + (Number(link.clicks) || 0) + ' cliques · ' + (Number(link.sales) || 0) + ' vendas · ' + esc(money(link.earnedCents)) + '</small></div>' +
            '<button class="fc-chip" type="button" data-fc-link-copy="' + index + '">Copiar</button>' +
            '<button class="fc-chip" type="button" data-fc-link-share="' + index + '">Compartilhar</button></li>';
        }).join('') + '</ul></section>';
    }

    var history = Array.isArray(data.history) ? data.history.slice(0, 8) : [];
    if (history.length) {
      html += '<section class="fc-section" aria-label="Histórico recente"><h3>Histórico recente</h3><ul class="fc-history">' +
        history.map(function (item) {
          return '<li><div><b>' + esc(item.productName || 'Venda pelo seu link') + '</b>' +
            '<small>' + esc(kindLabel(item.kind)) + ' · ' + esc(stateLabel(item.state)) + (item.createdAt ? ' · ' + esc(dateLabel(item.createdAt)) : '') + '</small></div>' +
            '<strong>+' + esc(money(item.commissionCents)) + '</strong></li>';
        }).join('') + '</ul></section>';
    }

    var payouts = Array.isArray(data.payouts) ? data.payouts.slice(0, 5) : [];
    if (payouts.length) {
      html += '<section class="fc-section" aria-label="Saques"><h3>Saques</h3><ul class="fc-history">' +
        payouts.map(function (payout) {
          return '<li><div><b>Saque via Pix</b><small>' + esc(stateLabel(payout.state)) + (payout.createdAt ? ' · ' + esc(dateLabel(payout.createdAt)) : '') + '</small></div>' +
            '<strong>' + esc(money(payout.amountCents)) + '</strong></li>';
        }).join('') + '</ul></section>';
    }

    setBody(html);
    bindLinkBlock();
    var withdrawOpen = document.getElementById('fcWithdrawOpen');
    if (withdrawOpen && canWithdraw) withdrawOpen.addEventListener('click', function () { renderWithdrawForm(available); });
    dialog.querySelectorAll('[data-fc-link-copy]').forEach(function (button) {
      button.addEventListener('click', function () {
        var link = links[Number(button.dataset.fcLinkCopy)];
        track('compartilhar_figurinha', { tipo: 'link', canal: 'copy' });
        copyText(linkForProduct(link && link.productId), 'Link copiado. 💰');
      });
    });
    dialog.querySelectorAll('[data-fc-link-share]').forEach(function (button) {
      button.addEventListener('click', function () {
        var link = links[Number(button.dataset.fcLinkShare)];
        var nome = (link && link.productName) || 'essas figurinhas';
        doShare({
          url: linkForProduct(link && link.productId),
          text: 'Olha essa figurinha da Fabi Bot: ' + nome,
          title: nome + ' | Fabi Bot',
          via: 'native',
          tipo: 'link'
        });
      });
    });
  }
  function statHTML(label, value) {
    return '<div class="fc-stat"><span>' + esc(label) + '</span><strong>' + esc(value) + '</strong></div>';
  }
  function kindLabel(kind) {
    var map = {
      afiliado: 'Comissão de indicação', affiliate: 'Comissão de indicação', indicacao: 'Comissão de indicação',
      creator: 'Venda Creator', criador: 'Venda Creator',
      pack: 'Pack compartilhado', modelo: 'Modelo compartilhado', carta: 'Modelo compartilhado',
      oficial: 'Figurinha oficial', figurinha: 'Figurinha compartilhada'
    };
    return map[String(kind || '').toLowerCase()] || 'Comissão';
  }
  function stateLabel(state) {
    var map = {
      pending: 'pendente', pendente: 'pendente', available: 'disponível', disponivel: 'disponível',
      paid: 'pago', pago: 'pago', requested: 'solicitado', solicitado: 'solicitado',
      processing: 'em processamento', approved: 'aprovado', rejected: 'recusado'
    };
    return map[String(state || '').toLowerCase()] || String(state || '');
  }
  function dateLabel(value) {
    var date = new Date(value);
    if (isNaN(date.getTime())) return '';
    return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  /* ----- saque ----- */
  function renderWithdrawForm(available, errorMessage) {
    var box = document.getElementById('fcWithdrawBox');
    if (!box) return;
    box.hidden = false;
    box.innerHTML =
      '<form id="fcWithdrawForm" novalidate>' +
        '<p class="fc-note">Você vai sacar <strong>' + esc(money(available)) + '</strong>. O pagamento é conferido e feito manualmente via Pix.</p>' +
        '<label class="fc-label" for="fcPixType">Tipo da chave Pix</label>' +
        '<select class="fc-input" id="fcPixType">' +
          '<option value="cpf">CPF</option><option value="cnpj">CNPJ</option>' +
          '<option value="email">E-mail</option><option value="phone">Celular</option>' +
          '<option value="random">Chave aleatória</option>' +
        '</select>' +
        '<label class="fc-label" for="fcPixKey">Chave Pix</label>' +
        '<input class="fc-input" id="fcPixKey" type="text" maxlength="120" autocomplete="off" placeholder="Digite sua chave Pix">' +
        (errorMessage ? '<p class="fc-error" role="alert">' + esc(errorMessage) + '</p>' : '') +
        '<button class="fc-primary" type="submit">Confirmar saque de ' + esc(money(available)) + '</button>' +
      '</form>';
    var keyInput = document.getElementById('fcPixKey');
    try { keyInput.focus(); } catch (_) {}
    document.getElementById('fcWithdrawForm').addEventListener('submit', function (event) {
      event.preventDefault();
      submitWithdraw(available);
    });
  }
  function submitWithdraw(available) {
    var w = wallet();
    if (!w) return;
    var pixType = document.getElementById('fcPixType').value;
    var pixKey = document.getElementById('fcPixKey').value.trim();
    if (pixKey.length < 3) {
      renderWithdrawForm(available, 'Digite sua chave Pix para continuar.');
      document.getElementById('fcPixType').value = pixType;
      return;
    }
    var button = dialog.querySelector('#fcWithdrawForm .fc-primary');
    button.disabled = true;
    button.textContent = 'Solicitando…';
    api('/api/figurinhas/carteira/sacar', { walletToken: w.walletToken, pixType: pixType, pixKey: pixKey })
      .then(function (data) {
        track('solicitar_saque', {});
        var amount = data.payout && Number(data.payout.amountCents) > 0 ? data.payout.amountCents : available;
        setBody(
          '<div class="fc-success"><span aria-hidden="true">✅</span><h3>Saque solicitado!</h3>' +
          '<p><strong>' + esc(money(amount)) + '</strong> a caminho da sua chave Pix. A conferência é manual, então pode levar um tempinho — você acompanha o estado aqui na carteira.</p></div>' +
          '<button class="fc-primary" type="button" id="fcWithdrawDone" data-fc-autofocus>Ver minha carteira</button>'
        );
        document.getElementById('fcWithdrawDone').addEventListener('click', loadData);
        var first = dialog.querySelector('[data-fc-autofocus]');
        if (first) { try { first.focus(); } catch (_) {} }
      })
      .catch(function (err) {
        var message = backendDown(err)
          ? 'A carteira está ativando por aqui — tente de novo em instantes. Seu saldo continua guardado. 🙏'
          : (err.message || 'Não foi possível solicitar o saque agora.');
        renderWithdrawForm(available, message);
        document.getElementById('fcPixType').value = pixType;
        document.getElementById('fcPixKey').value = pixKey;
      });
  }

  /* ---------- delegações de página ----------
     [data-fabi-carteira] abre o modal; [data-fabi-share-modelo] compartilha
     o modelo (carta|jornal|atual na página criar-carta). */
  document.addEventListener('click', function (event) {
    var opener = event.target.closest ? event.target.closest('[data-fabi-carteira]') : null;
    if (opener) { event.preventDefault(); open({ motivo: 'link' }); return; }
    var shareBtn = event.target.closest ? event.target.closest('[data-fabi-share-modelo]') : null;
    if (shareBtn) {
      event.preventDefault();
      var modelo = shareBtn.getAttribute('data-fabi-share-modelo');
      if (modelo !== 'carta' && modelo !== 'jornal') {
        var jornal = document.getElementById('modelJornal');
        modelo = jornal && jornal.getAttribute('aria-pressed') === 'true' ? 'jornal' : 'carta';
      }
      var nome = modelo === 'jornal' ? 'Jornal da Fabi' : 'Carta de Invocação';
      share({
        url: location.origin + '/figurinhas/criar-carta?modelo=' + modelo,
        text: 'Olha esse modelo da Fabi Bot: ' + nome + ' com a sua foto 📸',
        title: nome + ' | Fabi Bot',
        via: 'native',
        tipo: 'modelo'
      });
    }
  });

  var CSS = [
    '.fabi-carteira{--fc-bg:#fff;--fc-surface:#f4f6ef;--fc-ink:#152018;--fc-muted:#5d6f61;--fc-line:#dce6d9;--fc-green:#3f8f1f;--fc-green-ink:#fff;--fc-accent:#b6ff5b;--fc-danger:#b3261e;--fc-danger-bg:#fdecea;',
    'width:min(520px,calc(100vw - 20px));max-height:min(92dvh,820px);margin:auto;padding:0;border:1px solid var(--fc-line);border-radius:26px;background:var(--fc-bg);color:var(--fc-ink);box-shadow:0 30px 90px rgba(0,0,0,.45);font-family:"DM Sans",Inter,ui-sans-serif,system-ui,sans-serif}',
    ':root[data-theme="dark"] .fabi-carteira{--fc-bg:#141e17;--fc-surface:#1b2a20;--fc-ink:#edf4e9;--fc-muted:#a4b1a5;--fc-line:#2b3b2f;--fc-green:#b6ff5b;--fc-green-ink:#101b0f;--fc-danger:#ff9db8;--fc-danger-bg:rgba(255,93,143,.12)}',
    '@media(prefers-color-scheme:dark){:root:not([data-theme]) .fabi-carteira{--fc-bg:#141e17;--fc-surface:#1b2a20;--fc-ink:#edf4e9;--fc-muted:#a4b1a5;--fc-line:#2b3b2f;--fc-green:#b6ff5b;--fc-green-ink:#101b0f;--fc-danger:#ff9db8;--fc-danger-bg:rgba(255,93,143,.12)}}',
    '.fabi-carteira::backdrop{background:rgba(3,8,5,.62);backdrop-filter:blur(5px)}',
    '.fc-shell{display:flex;flex-direction:column;max-height:min(92dvh,820px)}',
    '.fc-head{display:flex;align-items:flex-start;justify-content:space-between;gap:14px;padding:20px 20px 6px}',
    '.fc-eyebrow{margin:0 0 4px;color:var(--fc-green);font-size:10px;font-weight:950;letter-spacing:.16em}',
    '.fc-head h2{margin:0;font-size:27px;line-height:1.05;letter-spacing:-.03em}',
    '.fc-close{display:grid;place-items:center;flex:0 0 auto;width:42px;height:42px;border:1px solid var(--fc-line);border-radius:50%;background:transparent;color:var(--fc-ink);font-size:22px;cursor:pointer}',
    '.fc-body{overflow-y:auto;padding:10px 20px 22px;-webkit-overflow-scrolling:touch}',
    '.fc-lead{margin:6px 0 14px;color:var(--fc-muted);font-size:15px;line-height:1.55}',
    '.fc-lead strong{color:var(--fc-ink)}',
    '.fc-exemplos{list-style:none;margin:0 0 16px;padding:0;display:grid;gap:8px}',
    '.fc-exemplos li{display:flex;justify-content:space-between;gap:12px;padding:12px 14px;border:1px solid var(--fc-line);border-radius:14px;background:var(--fc-surface);font-size:13.5px}',
    '.fc-exemplos b{color:var(--fc-green);white-space:nowrap}',
    '.fc-label{display:block;margin:14px 0 6px;font-size:13px;font-weight:800}',
    '.fc-label small{color:var(--fc-muted);font-weight:600}',
    '.fc-input{width:100%;box-sizing:border-box;padding:12px 14px;border:1px solid var(--fc-line);border-radius:12px;background:var(--fc-surface);color:var(--fc-ink);font:inherit;font-size:15px}',
    '.fc-input:focus{outline:3px solid color-mix(in srgb,var(--fc-green) 45%,transparent);outline-offset:1px;border-color:var(--fc-green)}',
    '.fc-primary{display:block;width:100%;margin-top:18px;padding:15px 18px;border:0;border-radius:999px;background:var(--fc-green);color:var(--fc-green-ink);font:inherit;font-size:16px;font-weight:950;cursor:pointer;min-height:54px}',
    '.fc-primary:disabled{opacity:.45;cursor:not-allowed}',
    '.fc-secondary{padding:12px 16px;border:1px solid var(--fc-line);border-radius:999px;background:var(--fc-surface);color:var(--fc-ink);font:inherit;font-weight:850;cursor:pointer;white-space:nowrap;min-height:48px}',
    '.fc-ghost{display:block;width:100%;margin-top:12px;padding:10px;border:0;background:transparent;color:var(--fc-green);font:inherit;font-weight:850;cursor:pointer}',
    '.fc-note{margin:12px 0 0;color:var(--fc-muted);font-size:12.5px;line-height:1.5;text-align:center}',
    '.fc-error{margin:14px 0 0;padding:12px 14px;border-radius:12px;background:var(--fc-danger-bg);color:var(--fc-danger);font-size:14px;font-weight:700;line-height:1.5}',
    '.fc-loading{padding:34px 0;text-align:center;color:var(--fc-muted);font-weight:700}',
    '.fc-balance{padding:18px;border:1px solid var(--fc-line);border-radius:20px;background:linear-gradient(135deg,color-mix(in srgb,var(--fc-green) 16%,var(--fc-surface)),var(--fc-surface))}',
    '.fc-hello{margin:0 0 8px;font-weight:850}',
    '.fc-balance__label{margin:0;color:var(--fc-muted);font-size:12px;font-weight:850;letter-spacing:.08em;text-transform:uppercase}',
    '.fc-balance__value{margin:4px 0 2px;font-size:44px;font-weight:950;letter-spacing:-.04em;line-height:1}',
    '.fc-balance__split{margin:4px 0 0;color:var(--fc-muted);font-size:13px;font-weight:700}',
    '.fc-progress{height:12px;margin-top:16px;border-radius:999px;background:color-mix(in srgb,var(--fc-ink) 12%,transparent);overflow:hidden}',
    '.fc-progress span{display:block;height:100%;border-radius:999px;background:linear-gradient(90deg,var(--fc-green),var(--fc-accent));transition:width .4s ease}',
    '.fc-progress__text{margin:10px 0 0;font-size:13.5px;color:var(--fc-muted);line-height:1.5}',
    '.fc-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:14px}',
    '.fc-stat{padding:12px;border:1px solid var(--fc-line);border-radius:14px;background:var(--fc-surface)}',
    '.fc-stat span{display:block;color:var(--fc-muted);font-size:11px;font-weight:800}',
    '.fc-stat strong{display:block;margin-top:3px;font-size:16px}',
    '.fc-empty{margin-top:16px;padding:18px;border:1px dashed var(--fc-line);border-radius:18px;text-align:center}',
    '.fc-empty span{font-size:30px}',
    '.fc-empty h3{margin:8px 0 6px;font-size:17px}',
    '.fc-empty p{margin:0;color:var(--fc-muted);font-size:13.5px;line-height:1.55}',
    '.fc-section{margin-top:20px}',
    '.fc-section h3{margin:0 0 10px;font-size:16px}',
    '.fc-linkrow{display:flex;gap:8px}',
    '.fc-linkrow .fc-input{flex:1;min-width:0;font-size:13px}',
    '.fc-whats{display:inline-flex;align-items:center;justify-content:center;padding:13px 18px;border-radius:999px;background:#25d366;color:#062b16;font-weight:950;text-decoration:none;min-height:50px;box-sizing:border-box}',
    '.fc-whats--block{display:flex;width:100%;margin-top:10px}',
    '.fc-actions{display:flex;gap:8px;margin-top:14px;flex-wrap:wrap}',
    '.fc-actions .fc-whats{flex:1}',
    '.fc-how{list-style:none;counter-reset:fc-how;margin:0;padding:0;display:grid;gap:8px}',
    '.fc-how li{counter-increment:fc-how;display:grid;gap:2px;padding:12px 14px 12px 52px;position:relative;border:1px solid var(--fc-line);border-radius:14px;background:var(--fc-surface)}',
    '.fc-how li::before{content:counter(fc-how);position:absolute;left:14px;top:12px;width:26px;height:26px;display:grid;place-items:center;border-radius:50%;background:var(--fc-green);color:var(--fc-green-ink);font-weight:950;font-size:13px}',
    '.fc-how b{font-size:14px}',
    '.fc-how span{color:var(--fc-muted);font-size:13px;line-height:1.45}',
    '.fc-how a{color:var(--fc-green);font-weight:850}',
    '.fc-links,.fc-history{list-style:none;margin:0;padding:0;display:grid;gap:8px}',
    '.fc-links li,.fc-history li{display:flex;align-items:center;gap:8px;padding:12px 14px;border:1px solid var(--fc-line);border-radius:14px;background:var(--fc-surface)}',
    '.fc-links__info,.fc-history li>div{flex:1;min-width:0}',
    '.fc-links b,.fc-history b{display:block;font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.fc-links small,.fc-history small{color:var(--fc-muted);font-size:12px}',
    '.fc-history strong{color:var(--fc-green);white-space:nowrap}',
    '.fc-chip{padding:9px 12px;border:1px solid var(--fc-line);border-radius:999px;background:var(--fc-bg);color:var(--fc-ink);font:inherit;font-size:12.5px;font-weight:850;cursor:pointer;white-space:nowrap;min-height:40px}',
    '.fc-success{text-align:center;padding:14px 4px 6px}',
    '.fc-success span{font-size:42px}',
    '.fc-success h3{margin:8px 0 6px;font-size:22px}',
    '.fc-success p{margin:0;color:var(--fc-muted);line-height:1.55;font-size:14.5px}',
    '.fabi-carteira-toast{position:fixed;left:50%;bottom:calc(96px + env(safe-area-inset-bottom,0px));transform:translate(-50%,16px);z-index:10160;max-width:calc(100vw - 32px);padding:12px 18px;border-radius:999px;background:#141e17;color:#edf4e9;border:1px solid #2b3b2f;box-shadow:0 16px 40px rgba(0,0,0,.4);font-family:"DM Sans",Inter,ui-sans-serif,system-ui,sans-serif;font-size:14px;font-weight:800;opacity:0;pointer-events:none;transition:opacity .25s ease,transform .25s ease;text-align:center}',
    '.fabi-carteira-toast.is-visible{opacity:1;transform:translate(-50%,0)}',
    '@media(max-width:420px){.fc-stats{grid-template-columns:repeat(2,1fr)}.fc-balance__value{font-size:38px}.fc-head h2{font-size:24px}}',
    '@media(prefers-reduced-motion:reduce){.fc-progress span,.fabi-carteira-toast{transition:none}}'
  ].join('');

  window.FabiCarteira = {
    open: open,
    close: close,
    share: share,
    withRef: withRef,
    getRefCode: ownRef,
    getAttribution: attribution,
    checkoutAttribution: checkoutAttribution,
    hasWallet: function () { return Boolean(wallet()); }
  };

  function registerClick(ref, product) {
    var seen = [];
    try { seen = JSON.parse(sessionStorage.getItem(CLICKS_KEY) || '[]'); } catch (_) {}
    var key = String(ref).toLowerCase() + '|' + product.productId;
    if (seen.indexOf(key) !== -1) return;
    seen.push(key);
    try { sessionStorage.setItem(CLICKS_KEY, JSON.stringify(seen.slice(-40))); } catch (_) {}
    api('/api/figurinhas/ref/clique', { ref: ref, productId: product.productId, productName: product.productName || '' })
      .catch(function () { /* clique é best-effort; a atribuição já ficou salva */ });
  }
  /* A nav captura o ?ref= cedo e deixa o clique pendente; aqui ele é
     registrado uma vez por sessão/produto. captureRef cobre páginas com
     nav antiga em cache. */
  (function flushPendingClick() {
    try {
      var pending = JSON.parse(sessionStorage.getItem('fabi_ref_pendente') || 'null');
      sessionStorage.removeItem('fabi_ref_pendente');
      if (pending && REF_RE.test(String(pending.ref || ''))) {
        var own = ownRef();
        if (!own || String(pending.ref).toLowerCase() !== own.toLowerCase()) {
          registerClick(pending.ref, { productId: String(pending.productId || 'geral'), productName: pending.productName || '' });
        }
      }
    } catch (_) {}
  })();
  captureRef();
})();
