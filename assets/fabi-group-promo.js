/* Fabi Bot — divulgação discreta de comunidades impulsionadas. */
'use strict';
(() => {
  if (window.location.pathname.replace(/\/+$/, '').toLowerCase() === '/grupos') return;
  const API = '/api/fabi-grupos/public';
  const STORAGE = 'fabi-group-promo-v1';
  const COOLDOWN = 1000 * 60 * 60 * 18;
  const $ = (s, root = document) => root.querySelector(s);
  const safeUrl = (value) => {
    try { const u = new URL(String(value || '').trim(), location.origin); return u.protocol === 'https:' ? u.href : null; }
    catch (_) { return null; }
  };
  const text = (value, fallback = '') => String(value == null || value === '' ? fallback : value).trim();
  const isActive = (group) => {
    const until = Date.parse(group.boostUntil || group.impulsoAte || group.destaqueAte || 0);
    return Boolean(group.boosted || group.impulsionado || group.highlighted || until > Date.now());
  };
  const normalize = (payload) => {
    const rows = Array.isArray(payload) ? payload : (payload.groups || payload.grupos || payload.items || payload.data || []);
    return rows.filter(Boolean).map((g) => ({
      id: text(g.id || g.groupId || g.grupoId),
      name: text(g.name || g.nome, 'Comunidade Fabi'),
      category: text(g.category || g.categoria, 'Comunidade ativa'),
      description: text(g.description || g.descricao, 'Uma comunidade ativa esperando por você.'),
      photo: safeUrl(g.photo || g.imagem || g.image || g.avatar),
      link: safeUrl(g.link || g.invite || g.convite),
      boosted: isActive(g),
      members: Number(g.members || g.participantes || 0)
    })).filter((g) => g.id || g.link);
  };
  const directLink = (g) => g.link || (g.id ? `${location.origin}/api/fabi-grupos/r/${encodeURIComponent(g.id)}` : `${location.origin}/grupos`);
  const readState = () => { try { return JSON.parse(localStorage.getItem(STORAGE) || '{}'); } catch (_) { return {}; } };
  const writeState = (state) => { try { localStorage.setItem(STORAGE, JSON.stringify(state)); } catch (_) {} };
  const dismiss = (root) => { root.classList.remove('is-visible'); writeState({ closedAt: Date.now() }); };
  const render = (group) => {
    const root = document.createElement('aside');
    root.className = 'fabi-group-promo';
    if (document.querySelector('.fabi-bottom-nav, .bottom-nav')) root.classList.add('fabi-group-promo--with-bottom-nav');
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Grupo em destaque');
    const photo = group.photo ? `<img class="fabi-group-promo__image" src="${group.photo}" alt="" width="64" height="64" loading="lazy">` : '<span class="fabi-group-promo__image fabi-group-promo__image--fallback" aria-hidden="true">✦</span>';
    root.innerHTML = `<div class="fabi-group-promo__inner"><button class="fabi-group-promo__close" type="button" aria-label="Fechar anúncio">×</button><div class="fabi-group-promo__label"><span class="fabi-group-promo__tag">ANÚNCIO</span><span class="fabi-group-promo__boost">✦ Impulsionado</span></div><div class="fabi-group-promo__content">${photo}<div class="fabi-group-promo__info"><strong>${escapeHtml(group.name)}</strong><p>${escapeHtml(group.description).slice(0, 110)}</p><div class="fabi-group-promo__meta"><span>${group.members > 0 ? `👥 ${group.members.toLocaleString('pt-BR')}` : '👥 Comunidade'}</span><span>${escapeHtml(group.category)}</span><span>✦ Impulsionado</span></div></div></div><div class="fabi-group-promo__actions"><a class="fabi-group-promo__cta" href="${directLink(group)}" target="_blank" rel="noopener noreferrer">Entrar no grupo ↗</a><a class="fabi-group-promo__boost-link" href="/grupos#impulsionar">Impulsionar também</a></div><div class="fabi-group-promo__progress"><span></span></div></div>`;
    root.querySelector('.fabi-group-promo__close').addEventListener('click', () => dismiss(root));
    root.querySelector('img')?.addEventListener('error', (event) => { event.currentTarget.replaceWith(Object.assign(document.createElement('span'), { className: 'fabi-group-promo__image fabi-group-promo__image--fallback', textContent: '✦' })); });
    document.body.append(root);
    requestAnimationFrame(() => { root.classList.add('is-visible'); requestAnimationFrame(() => { const progress = root.querySelector('.fabi-group-promo__progress > span'); if (progress) progress.style.transform = 'scaleX(0)'; }); });
    window.setTimeout(() => dismiss(root), 14500);
  };
  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  async function start() {
    const state = readState();
    if (Date.now() - Number(state.closedAt || 0) < COOLDOWN) return;
    try {
      const response = await fetch(`${API}?limit=30`, { headers: { Accept: 'application/json' }, credentials: 'same-origin' });
      if (!response.ok) return;
      const groups = normalize(await response.json()).filter((group) => group.boosted);
      if (!groups.length || document.querySelector('.fabi-group-promo')) return;
      const group = groups[Math.floor(Date.now() / (1000 * 60 * 60 * 6)) % groups.length];
      window.setTimeout(() => render(group), 2200);
    } catch (_) { /* A divulgação nunca deve afetar o restante da página. */ }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true }); else start();
})();
