/* Fabi Bot — Google Analytics 4 (G-5NSRS29KL0)
   Carrega uma única vez por página, só após consentimento no aviso de cookies.
   Nenhum dado pessoal é enviado: sem telefone, e-mail, código de resgate,
   nome, foto ou identificador pessoal. Query strings sensíveis são removidas. */
(function () {
  'use strict';
  if (window.__fabiAnalytics) return;
  window.__fabiAnalytics = true;

  var GA_ID = 'G-5NSRS29KL0';
  var KEY = 'fabi-consentimento-analytics';
  var loaded = false;
  var queue = [];

  function cleanUrl() {
    try {
      var u = new URL(location.href);
      ['code', 'codigo', 'token', 'email', 'phone', 'telefone', 'text', 'orderId', 'pedido'].forEach(function (p) { u.searchParams.delete(p); });
      return u.origin + u.pathname + (u.searchParams.toString() ? '?' + u.searchParams.toString() : '');
    } catch (e) { return location.origin + location.pathname; }
  }

  function track(name, params) {
    var p = params || {};
    if (!loaded || typeof window.gtag !== 'function') { queue.push([name, p]); return; }
    window.gtag('event', name, p);
  }
  window.fabiTrack = track;

  function load() {
    if (loaded) return;
    loaded = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('consent', 'default', {
      ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',
      analytics_storage: 'granted'
    });
    window.gtag('js', new Date());
    window.gtag('config', GA_ID, {
      page_location: cleanUrl(),
      page_title: document.title,
      anonymize_ip: true
    });
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA_ID;
    document.head.appendChild(s);
    queue.splice(0).forEach(function (e) { window.gtag('event', e[0], e[1]); });
  }

  function choice() {
    try { return localStorage.getItem(KEY); } catch (e) { return null; }
  }
  function save(v) {
    try { localStorage.setItem(KEY, v); } catch (e) {}
  }

  function banner() {
    if (document.getElementById('fabi-cookie-aviso')) return;
    var box = document.createElement('div');
    box.id = 'fabi-cookie-aviso';
    box.setAttribute('role', 'region');
    box.setAttribute('aria-label', 'Aviso de cookies');
    box.style.cssText = 'position:fixed;left:12px;right:12px;bottom:84px;z-index:99990;max-width:520px;margin:0 auto;' +
      'background:#141414;color:#f5f5f5;border:1px solid rgba(255,255,255,.18);border-radius:14px;' +
      'padding:12px 14px;font:14px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;' +
      'box-shadow:0 10px 30px rgba(0,0,0,.35);display:flex;flex-wrap:wrap;gap:10px;align-items:center';
    box.innerHTML =
      '<span style="flex:1 1 220px">Usamos cookies de medição (Google Analytics) para entender o uso do site. ' +
      '<a href="/privacidade" style="color:#b6f09c;text-decoration:underline">Privacidade</a></span>' +
      '<button type="button" id="fabi-cookie-recusar" style="min-height:40px;padding:8px 14px;border-radius:999px;' +
      'border:1px solid rgba(255,255,255,.35);background:transparent;color:#f5f5f5;font:inherit;cursor:pointer">Recusar</button>' +
      '<button type="button" id="fabi-cookie-aceitar" style="min-height:40px;padding:8px 16px;border-radius:999px;' +
      'border:0;background:#b6f09c;color:#141414;font:inherit;font-weight:700;cursor:pointer">Aceitar</button>';
    document.body.appendChild(box);
    document.getElementById('fabi-cookie-aceitar').addEventListener('click', function () {
      save('aceito'); box.remove(); load();
    });
    document.getElementById('fabi-cookie-recusar').addEventListener('click', function () {
      save('recusado'); box.remove();
    });
  }

  function init() {
    var c = choice();
    if (c === 'aceito') load();
    else if (c !== 'recusado') banner();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  /* ---- Eventos de clique (delegados, sem dados pessoais) ---- */
  function money(el) {
    if (!el) return undefined;
    var m = String(el.textContent || '').replace(/\./g, '').replace(',', '.').match(/[\d.]+/);
    var v = m ? parseFloat(m[0]) : NaN;
    return isFinite(v) && v > 0 ? v : undefined;
  }

  document.addEventListener('click', function (ev) {
    var el = ev.target.closest ? ev.target.closest('a,button') : null;
    if (!el) return;
    var href = (el.getAttribute && el.getAttribute('href')) || '';
    var text = (el.textContent || '').trim().toLowerCase().slice(0, 80);
    var path = location.pathname;

    if (/chat\.whatsapp\.com/.test(href)) return track('entrar_grupo', { page_path: path });
    if (/criar-carta|modelo=carta|modelo=jornal/.test(href) || /usar foto|adicionar foto/.test(text) && /figurinhas/.test(path)) {
      return track('usar_modelo', { page_path: path });
    }
    if (/\/criar-figurinha/.test(href) || /criar do meu v[ií]deo|publicar.*80%/.test(text)) {
      return track('criar_figurinha', { page_path: path });
    }
    if (/divulg/.test(text) || /divulg/.test(href)) return track('divulgar_grupo', { page_path: path });
    if (/\/conectar/.test(href) || /^conectar|conectar (robô|bot|agora)/.test(text)) {
      return track('clique_conectar', { page_path: path });
    }
    if (el.id === 'checkoutButton' || /gerar pix|pagar com pix|receber no whatsapp/.test(text)) {
      var total = money(document.getElementById('cartTotal'));
      return track('begin_checkout', { currency: 'BRL', value: total, page_path: path });
    }
    if (/adicionar.*carrinho|adicionar pack|comprar figurinha/.test(text)) {
      return track('add_to_cart', { currency: 'BRL', page_path: path });
    }
  }, true);

  /* ---- Purchase: só quando a página confirma o pagamento na tela ---- */
  var purchaseSent = false;
  function checkPurchase() {
    if (purchaseSent) return;
    var box = document.getElementById('redeemCodeBox');
    var confirmed = box && !box.hidden;
    if (!confirmed) {
      var t = document.body ? document.body.innerText : '';
      confirmed = /pagamento confirmado/i.test(t) && /código|resgatar|receber/i.test(t) &&
        /figurinhas|criar-carta/.test(location.pathname);
    }
    if (!confirmed) return;
    var key = 'fabi-purchase-' + location.pathname;
    try {
      if (sessionStorage.getItem(key)) { purchaseSent = true; return; }
      sessionStorage.setItem(key, '1');
    } catch (e) {}
    purchaseSent = true;
    var value = money(document.getElementById('cartTotal'));
    if (!value && /criar-carta/.test(location.pathname)) value = 1.99;
    track('purchase', {
      currency: 'BRL',
      value: value,
      transaction_id: 'site-' + Date.now(),
      items: [{ item_id: /criar-carta/.test(location.pathname) ? 'modelo-personalizado' : 'figurinha', quantity: 1 }]
    });
  }
  if (window.MutationObserver) {
    new MutationObserver(checkPurchase).observe(document.documentElement, {
      subtree: true, attributes: true, attributeFilter: ['hidden'], childList: true
    });
  }
})();
