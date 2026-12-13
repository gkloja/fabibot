/* Fabi Grupos V53 — diretório + prévia automática da Fabi. */
'use strict';
(() => {
  const API = '/api/fabi-grupos';
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const node = document.createElement(tag); if (cls) node.className = cls; if (text !== undefined) node.textContent = String(text); return node; };
  const safeUrl = (url) => { try { const u = new URL(String(url || '').trim()); return u.protocol === 'https:' ? u.href : null; } catch { return null; } };
  const niceInt = (n) => Number(n || 0).toLocaleString('pt-BR');
  // Lote /grupos notificações: ícone de visualizações próprio (SVG inline,
  // sem emoji) — cópia do helper do v51.js (mesmo caminho do olho; os dois
  // arquivos mantêm helpers próprios, como já fazem com el/niceInt).
  // Usado nos 3 pontos do v53 que exibiam o olho: herói, destaque e recentes.
  const EYE_SVG_PATH = 'M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12Z';
  const eyeSvgMarkup = () => '<svg class="fg53-eye-icon" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + EYE_SVG_PATH + '"/><circle cx="12" cy="12" r="2.8"/></svg>';
  // Lote views (2026-12-12): mesma contagem compacta do v51.js (cópia do
  // helper, como já acontece com el/niceInt/olho): <1.000 inteiro; mil/mi/bi
  // truncando, 1 casa decimal abaixo de 10 na unidade, inteiro de 10 em diante.
  const fgViewsCompacto = (n) => {
    const v = Math.floor(Number(n) || 0);
    if (!(v > 0)) return '0';
    if (v < 1000) return String(v);
    for (const [div, sufixo] of [[1e9, 'bi'], [1e6, 'mi'], [1e3, 'mil']]) {
      if (v >= div) {
        const q = v / div;
        if (q < 10) { const t = Math.floor(q * 10) / 10; return (Number.isInteger(t) ? String(t) : t.toFixed(1).replace('.', ',')) + ' ' + sufixo; }
        return Math.floor(q) + ' ' + sufixo;
      }
    }
    return String(v);
  };
  const eyeViewsSpan = (views) => { const s = el('span', 'fg53-views'); s.title = niceInt(views) + ' visualizações'; s.innerHTML = eyeSvgMarkup(); s.append(document.createTextNode(' ' + fgViewsCompacto(views))); return s; };
  // Lote fotos/links (cópia do helper do v51.js): onerror antes do src,
  // alt vazio, fallback degradê+inicial atrás/no lugar, sem foto quebrada.
  const fgAplicarFallbackFoto = (img, fallback) => { if (!img || (img.dataset && img.dataset.fgFotoErro)) return false; if (img.dataset) img.dataset.fgFotoErro = '1'; if (fallback && img.parentNode && img.replaceWith) img.replaceWith(fallback); else if (img.remove) img.remove(); return true; };
  const fgPrepararImgFoto = (img, url, fallback) => { img.alt = ''; img.loading = 'lazy'; img.decoding = 'async'; img.referrerPolicy = 'no-referrer'; img.onerror = () => fgAplicarFallbackFoto(img, fallback); img.src = url; return img; };
  const fgIniciais = (nome) => { const letras = String(nome || '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => { for (const ch of w) { if (/\p{L}/u.test(ch)) return ch.toUpperCase(); } return ''; }).filter(Boolean); return letras.join('') || '✳'; };
  const fgFallbackFoto = (nome) => el('div', 'fg-foto-fallback', fgIniciais(nome));
  const CAT_ICONS = [
    [/figurinha|sticker/i, '✨'], [/jogo|game|gamer|pok[eé]mon/i, '🎮'], [/estud|escola|curso|concurso/i, '📚'],
    [/amiz|social|comunidade/i, '💬'], [/futebol|esporte/i, '⚽'], [/m[uú]sica|playlist|funk|rap/i, '🎵'],
    [/tecnolog|programa|dev|ia\b/i, '💻'], [/not[ií]cia|news/i, '📰'], [/neg[oó]cio|empreend|marketing/i, '💼'],
    [/compra|venda|oferta|promo/i, '🛍️'], [/religi|gospel|f[eé]\b/i, '🙏'], [/filme|s[eé]rie|anime/i, '🎬'],
    [/viagem|turismo/i, '✈️'], [/receita|cozinha|comida/i, '🍳'], [/relacion|namoro/i, '💘']
  ];
  const catIcon = (cat) => { for (const [re, icon] of CAT_ICONS) if (re.test(String(cat || ''))) return icon; return '✳'; };
  const themeIcon = (cat) => { const n = String(cat || '').toLowerCase(); if (/jog|game|pok/.test(n)) return '🎮'; if (/estud|escola|curso/.test(n)) return '📚'; if (/fut|esport/.test(n)) return '⚽'; if (/mús|art|filme|série/.test(n)) return '🎵'; if (/amiz|namoro|social|comunid/.test(n)) return '💬'; if (/figurinha|sticker/.test(n)) return '✨'; if (/compra|venda|oferta/.test(n)) return '🛍️'; if (/tecnolog|programa|dev/.test(n)) return '💻'; return '✳'; };
  const debounce = (fn, wait) => { let timer; return (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), wait); }; };
  const toast = (message, error = false, target = 'fg53InlineToast') => { const node = $(target); if (!node) return; node.textContent = message; node.className = (target === 'modalToast' ? 'toast ' : 'fg53-inline-toast ') + 'show' + (error ? (target === 'modalToast' ? ' error' : ' is-error') : ''); };

  let publicGroups = [];
  let liveFeatured = null;
  let liveFeaturedLoading = false;
  let lastAnalyzedInvite = '';
  let analyzing = false;
  let preview = null;

  function normalizeInvite(value) {
    try {
      const u = new URL(String(value || '').trim());
      if (u.protocol !== 'https:') return null;
      if (u.hostname === 'chat.whatsapp.com' && /^\/[A-Za-z0-9]{12,64}\/?$/.test(u.pathname)) return { type: 'group', url: u.href };
      if (['whatsapp.com', 'www.whatsapp.com'].includes(u.hostname) && /^\/channel\/[A-Za-z0-9]{12,80}\/?$/.test(u.pathname)) return { type: 'channel', url: u.href };
    } catch {}
    return null;
  }

  function updateHero(groups) {
    publicGroups = groups || [];
    const count = $('fg53HeroGroups');
    if (count) count.textContent = niceInt(publicGroups.length);
    const catCount = $('fg53CatCount');
    if (catCount) catCount.textContent = new Set(publicGroups.map(g => g.category || 'Outros')).size + ' categorias';
    renderFeaturedTop();
    renderRecentTop();
    renderTrending();
    renderCategories();
    loadLiveFeatured();
  }

  function featuredPair() {
    // Os selos gratuitos representam o ranking do dia. Enquanto a fonte
    // oficial não responder, não exibir grupos escolhidos por dados antigos.
    return Array.isArray(liveFeatured) ? liveFeatured : [];
  }
  // Liga uma linha do ranking ao vivo ao grupo do catálogo. O ranking traz
  // grupoId = JID do WhatsApp (120363...@g.us) e o catálogo usa id de 24 hex:
  // o /r/ do backend só resolve o id do catálogo, por isso o botão "Entrar"
  // NUNCA pode usar o JID direto (dava "Rota desconhecida" no proxy).
  // Resolve por id, por link e por nome; sem catálogo, devolve _rankOnly.
  function adaptarLinhaRanking(row, label) {
    if (!row) return null;
    const byId = new Map(publicGroups.map(g => [String(g.id || g.groupId || '').trim(), g]).filter(([key]) => key));
    const byLink = new Map(publicGroups.map(g => [String(g.link || '').trim(), g]).filter(([key]) => key));
    const byName = new Map(publicGroups.map(g => [String(g.name || g.nome || '').trim(), g]).filter(([key]) => key));
    const catalog = byId.get(String(row.grupoId || row.id || '').trim()) || byLink.get(String(row.link || '').trim()) || byName.get(String(row.nome || '').trim());
    return catalog ? { ...catalog, freeHighlight: label } : {
      id: row.grupoId || row.link || row.nome,
      name: row.nome || 'Comunidade', photo: row.imagem || null, link: row.link || null,
      category: row.categoria || 'Comunidade', type: 'group', description: 'Destaque oficial do ranking da Fabi.',
      members: Number(row.participantes || 0), views: 0, clicks: 0, _rankOnly: true, freeHighlight: label
    };
  }
  async function loadLiveFeatured() {
    if (liveFeaturedLoading || Array.isArray(liveFeatured)) return;
    liveFeaturedLoading = true;
    try {
      const response = await fetch('/api/fabi-grupos/live-ranking', { headers: { Accept: 'application/json' } });
      const data = await response.json();
      // Lote /grupos: expõe o ranking completo para o catálogo (selos nos cards, ordenação).
      window.__fabiLiveRanking = {
        ativos: Array.isArray(data.ativos) ? data.ativos : [],
        golds: Array.isArray(data.golds) ? data.golds : [],
        atualizadoEm: data.atualizadoEm || null
      };
      window.dispatchEvent(new CustomEvent('fabi-live-ranking', { detail: window.__fabiLiveRanking }));
      const rich = Array.isArray(data.golds) ? data.golds[0] : null;
      // O mesmo grupo pode liderar as duas categorias. Não descarte o #1
      // ativo só porque ele também é o #1 em Golds.
      const active = Array.isArray(data.ativos) ? data.ativos[0] : null;
      const adapt = (row, label) => adaptarLinhaRanking(row, label);
      const pair = [adapt(rich, 'Mais rico'), adapt(active, 'Mais ativo hoje')].filter(Boolean);
      // Preserve as duas posições mesmo quando pertencem ao mesmo grupo:
      // cada cartão exibe o selo e a categoria corretos.
      liveFeatured = pair;
      renderFeaturedTop(); renderRecentTop(); renderTrending();
    } catch (_) {
      liveFeatured = [];
      window.__fabiLiveRanking = { ativos: [], golds: [], atualizadoEm: null };
      window.dispatchEvent(new CustomEvent('fabi-live-ranking', { detail: window.__fabiLiveRanking }));
    } finally { liveFeaturedLoading = false; }
  }
  // origem: de onde veio o clique (UTM interno do joinUrl no detalhe).
  const openFeatured = (g, origem = 'detalhe') => {
    if (g?._rankOnly && g.link) window.open(g.link, '_blank', 'noopener,noreferrer');
    else window.FabiGruposPublic?.openDetails?.(g?.id, false, origem);
  };
  function renderHeroFeatured(pair) {
    const root=$('fg53HeroFeatured'); if(!root)return; root.replaceChildren();
    if(!pair.length){root.append(el('div','fg53-hero-featured-empty','Os destaques de hoje estão sendo preparados.'));return;}
    pair.forEach((g,index)=>{
      const card=el('article','fg53-hero-featured-card');
      const media=el('div','fg53-hero-featured-media');const url=safeUrl(g.photo);media.append(fgFallbackFoto(g.name));
      if(url){const img=document.createElement('img');media.append(fgPrepararImgFoto(img,url,null))}
      const isRich = g.freeHighlight === 'Mais rico';
      media.append(el('span','fg53-hero-featured-symbol',isRich?'★':'⚡'));
      const copy=el('div','fg53-hero-featured-copy');copy.append(el('span','fg53-hero-featured-kind',isRich?'MAIS RICO':'MAIS ATIVO HOJE'),el('strong','',g.name||'Comunidade'));
      const line=el('div','fg53-hero-featured-line');line.append(el('span','',g.members>0?'👥 '+niceInt(g.members):'👥 Comunidade'),eyeViewsSpan(g.views||g.clicks||0));copy.append(line);
      card.append(media,copy);card.addEventListener('click',()=>openFeatured(g,'ranking'));root.append(card);
    });
  }
  function renderFeaturedTop() {
    const root=$('fg53FeaturedTop'); if(!root)return;
    const pair=featuredPair(); root.replaceChildren();
    renderHeroFeatured(pair);
    if(!pair.length){root.append(el('div','fg53-featured-empty','Os destaques gratuitos aparecem assim que houver grupos publicados.'));return;}
    pair.forEach((g,index)=>{
      const card=el('article','fg53-featured-card');
      const photo=el('div','fg53-featured-photo');const url=safeUrl(g.photo);photo.append(fgFallbackFoto(g.name));
      if(url){const img=document.createElement('img');photo.append(fgPrepararImgFoto(img,url,null))}
      const isRich = g.freeHighlight === 'Mais rico';
      photo.append(el('span','fg53-featured-star',isRich?'★':'⚡'));
      const copy=el('div','fg53-featured-copy');copy.append(el('span','fg53-featured-label',isRich?'★ MAIS RICO':'⚡ MAIS ATIVO HOJE'),el('h3','',g.name||'Comunidade'));
      const meta=el('div','fg53-featured-meta');meta.append(el('span','',g.members>0?'👥 '+niceInt(g.members)+' membros':'👥 Comunidade ativa'),eyeViewsSpan(g.views||g.clicks||0));
      copy.append(meta,el('p','',String(g.description||'Conheça esta comunidade.').slice(0,120)));
      const link=el('button','fg53-featured-link','Conhecer grupo ↗');link.type='button';link.onclick=()=>openFeatured(g,'ranking');copy.append(link);card.append(photo,copy);root.append(card);
    });
  }
  function renderRecentTop() {
    const root=$('fg53RecentTop'); if(!root)return; const pair=featuredPair();
    const recent=[...publicGroups].filter(g=>!pair.some(x=>String(x.id)===String(g.id))).sort((a,b)=>Date.parse(b.freeBumpAt||b.updatedAt||0)-Date.parse(a.freeBumpAt||a.updatedAt||0)).slice(0,6);
    root.replaceChildren();
    if(!recent.length){root.append(el('div','fg53-recent-empty','Novos grupos publicados aparecerão aqui.'));return;}
    recent.forEach(g=>{
      const card=el('article','fg53-recent-card');const media=el('div','fg53-recent-photo');const url=safeUrl(g.photo);media.append(fgFallbackFoto(g.name));
      if(url){const img=document.createElement('img');media.append(fgPrepararImgFoto(img,url,null))}
      const copy=el('div','fg53-recent-copy');copy.append(el('span','fg53-recent-tag','NOVO NO CATÁLOGO'),el('h3','',g.name||'Comunidade'));
      const meta=el('div','fg53-recent-meta');meta.append(el('span','',g.members>0?'👥 '+niceInt(g.members):'👥 Comunidade'),eyeViewsSpan(g.views||g.clicks||0));copy.append(meta);
      card.append(media,copy);card.addEventListener('click',()=>openFeatured(g));root.append(card);
    });
  }
  function renderTrending() {
    const root = $('fg53Trending'); if (!root) return;
    const pair=featuredPair();
    const freeBump=g=>Date.parse(g.freeBumpUntil||0)>Date.now()?Date.parse(g.freeBumpAt||0):0;
    // Lote /grupos notificações: turbinado aqui é só o boost ATIVO (antes,
    // Number(Boolean(boostUntil)) contava até boost vencido como turbinado).
    const boostAtivo=g=>Date.parse(g.boostUntil||0)>Date.now()?1:0;
    const sorted = [...publicGroups].filter(g=>!pair.some(x=>String(x.id)===String(g.id))).sort((a,b) => boostAtivo(b)-boostAtivo(a) || Number(freeBump(b)>0)-Number(freeBump(a)>0) || freeBump(b)-freeBump(a) || Number(b.members||0)-Number(a.members||0) || Date.parse(b.updatedAt||0)-Date.parse(a.updatedAt||0)).slice(0, 8);
    root.replaceChildren();
    if (!sorted.length) { root.append(el('div','fg53-trend-card','Mais comunidades chegando em breve.')); return; }
    sorted.forEach((g,index) => {
      const card = el('article', 'fg53-trend-card'); const cover = el('div', 'fg53-trend-cover'); const photo = safeUrl(g.photo); cover.append(fgFallbackFoto(g.name));
      if (photo) { const img = document.createElement('img'); cover.append(fgPrepararImgFoto(img, photo, null)); }
      cover.append(el('span','fg53-trend-badge',themeIcon(g.category)+' '+(g.category||'Comunidade').toUpperCase()),el('span','fg53-trend-rank','#'+String(index+1).padStart(2,'0')));
      const info=el('div','fg53-trend-info');info.append(el('strong','',g.name||'Comunidade'));const line=el('span','');line.append(el('span','',g.members>0?'👥 '+niceInt(g.members)+' membros':'👥 Comunidade ativa'),el('b','','Ver grupo ↗'));info.append(line);card.append(cover,info);card.addEventListener('click',()=>openFeatured(g,'em-alta'));root.append(card);
    });
  }

  function renderCategories() {
    const root = $('fg53CategoryGrid'); if (!root) return;
    const counts = new Map();
    for (const g of publicGroups) { const cat = g.category || 'Outros'; counts.set(cat, (counts.get(cat) || 0) + 1); }
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR')).slice(0, 8);
    root.replaceChildren();
    for (const [cat, count] of top) {
      const card = el('button', 'fg53-cat-card'); card.type = 'button';
      card.append(el('span', 'fg53-cat-icon', catIcon(cat)));
      const copy = el('span', 'fg53-cat-copy'); copy.append(el('strong', '', cat), el('span', '', count + (count === 1 ? ' comunidade' : ' comunidades')));
      card.append(copy, el('span', 'fg53-cat-arrow', '→'));
      card.addEventListener('click', () => filterCategory(cat));
      root.append(card);
    }
    if (!top.length) {
      const card = el('div', 'fg53-cat-card'); card.append(el('span', 'fg53-cat-icon', '✨'));
      const copy = el('span', 'fg53-cat-copy'); copy.append(el('strong', '', 'Seja o primeiro'), el('span', '', 'Divulgue sua comunidade gratuitamente'));
      card.append(copy); root.append(card);
    }
  }

  function filterCategory(cat) {
    const select = $('category'); if (!select) return;
    if (![...select.options].some(o => o.value === cat)) select.add(new Option(cat, cat));
    select.value = cat;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    $('explorar')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function searchDirectory(query) {
    const input = $('search'); if (!input) return;
    input.value = String(query || '').trim();
    input.dispatchEvent(new Event('input', { bubbles: true }));
    $('explorar')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function bindDirectory() {
    $('heroSearchForm')?.addEventListener('submit', (e) => { e.preventDefault(); searchDirectory($('heroSearch')?.value || ''); });
    document.querySelectorAll('[data-fg53-cat]').forEach(btn => btn.addEventListener('click', () => filterCategory(btn.dataset.fg53Cat)));
  }

  function resetPreview(clearFields = false) {
    preview = null; lastAnalyzedInvite = '';
    $('fg53Preview')?.classList.add('hidden');
    if ($('fg53PreviewToken')) $('fg53PreviewToken').value = '';
    if ($('fg53PublishNow')) $('fg53PublishNow').value = 'false';
    if (clearFields) { if ($('fg53Rules')) $('fg53Rules').value = ''; }
    setPublishState(false);
    setStep(1);
  }

  function setStep(step) {
    document.querySelectorAll('.fg53-steps span[data-step]').forEach(node => node.classList.toggle('is-active', Number(node.dataset.step) <= step));
  }

  function setPublishState(auto) {
    const btn = $('submitBtn'), box = $('fg53PublishBox'), hidden = $('fg53PublishNow');
    if (hidden) hidden.value = auto ? 'true' : 'false';
    if (btn) { const label = btn.querySelector('span:first-child'); if (label) label.textContent = auto ? 'Publicar grupo agora' : 'Enviar para revisão'; }
    if (box) {
      box.classList.toggle('is-review', !auto);
      const title = box.querySelector('strong'), note = box.querySelector('small');
      if (title) title.textContent = auto ? 'Publicação automática disponível' : 'Revisão humana necessária';
      if (note) note.textContent = auto ? 'A Fabi confirmou a foto e os dados. Seu grupo entra no catálogo assim que você publicar.' : 'Não foi possível confirmar a foto automaticamente. A equipe vai revisar antes de publicar.';
    }
  }

  function renderPreview(data) {
    preview = data;
    const box = $('fg53Preview'); if (!box) return;
    box.classList.remove('hidden');
    const cover = $('fg53PreviewCover');
    if (cover) {
      cover.replaceChildren();
      const photo = String(data.photoData || '');
      if (/^data:image\//i.test(photo)) { const img = document.createElement('img'); img.alt = ''; img.onerror = () => { img.remove(); cover.prepend(el('div', 'fg53-preview-placeholder', data.type === 'channel' ? '📢' : '🖼️')); }; img.src = photo; cover.append(img); }
      else { const ph = el('div', 'fg53-preview-placeholder', data.type === 'channel' ? '📢' : '🖼️'); cover.append(ph); }
      const status = el('span', 'fg53-preview-status' + (data.canAutoPublish ? ' is-auto' : ''), data.canAutoPublish ? '✓ Foto detectada' : 'Sem foto confirmada');
      cover.append(status);
    }
    if ($('fg53PreviewKind')) $('fg53PreviewKind').textContent = data.type === 'channel' ? 'CANAL DO WHATSAPP' : 'GRUPO DO WHATSAPP';
    if ($('fg53PreviewName')) $('fg53PreviewName').textContent = data.name || 'Nome ainda não detectado';
    if ($('fg53PreviewMembers')) $('fg53PreviewMembers').textContent = Number(data.members) > 0 ? '👥 ' + niceInt(data.members) + ' membros' : '👥 Membros não informados';
    if ($('fg53PreviewDesc')) $('fg53PreviewDesc').textContent = data.description || 'A Fabi vai sugerir uma descrição a partir do grupo.';
    if ($('fg53PreviewRules')) $('fg53PreviewRules').textContent = data.rules || 'As regras sugeridas aparecerão aqui.';
    if ($('fg53PreviewNote')) $('fg53PreviewNote').textContent = data.message || 'Revise os dados abaixo antes de publicar.';
    if ($('fg53Name') && data.name) $('fg53Name').value = data.name;
    if ($('fg53Description') && data.description) $('fg53Description').value = data.description;
    if ($('fg53Rules') && data.rules) $('fg53Rules').value = data.rules;
    if (data.category && $('submitCategory')) {
      const select = $('submitCategory');
      if (![...select.options].some(o => o.value === data.category)) select.add(new Option(data.category, data.category));
      select.value = data.category;
    }
    if ($('fg53PreviewToken')) $('fg53PreviewToken').value = data.previewToken || '';
    updateDescriptionCount();
    setPublishState(Boolean(data.canAutoPublish));
    setStep(2);
  }

  async function analyzeInvite(force = false) {
    const input = $('inviteWhatsApp'); if (!input) return;
    const value = input.value.trim();
    const invite = normalizeInvite(value);
    if (!invite) { if (force) toast('Cole um link oficial de grupo ou canal do WhatsApp.', true); return; }
    if (analyzing || (!force && value === lastAnalyzedInvite)) return;
    if ($('submitBtn')?.disabled && !force) return; // duplicado já identificado pelo V51
    analyzing = true; lastAnalyzedInvite = value;
    const btn = $('fg53Analyze');
    if (btn) { btn.classList.add('is-loading'); btn.innerHTML = '<span class="fg53-analyze-icon" aria-hidden="true">◌</span><span>Lendo o grupo…</span>'; }
    toast('A Fabi está lendo a foto e os dados públicos do grupo. Isso pode levar alguns segundos…');
    try {
      const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), 28000);
      let response;
      try {
        response = await fetch(API + '/preview', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' }, body: JSON.stringify({ invite: value }), signal: controller.signal });
      } finally { clearTimeout(timer); }
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.ok === false) throw new Error(data.error || 'Não foi possível analisar o grupo agora.');
      renderPreview(data);
      if (data.canAutoPublish) toast('✓ Foto e dados detectados! Revise a prévia e publique seu grupo.');
      else toast('Dados detectados. Como a foto não foi confirmada, seu grupo será enviado para revisão.');
    } catch (error) {
      resetPreview(false);
      toast(error.name === 'AbortError' ? 'A leitura demorou mais que o esperado. Tente novamente ou envie para revisão.' : error.message, true);
    } finally {
      analyzing = false;
      if (btn) { btn.classList.remove('is-loading'); btn.innerHTML = '<span class="fg53-analyze-icon" aria-hidden="true">✦</span><span>Analisar com a Fabi</span>'; }
    }
  }

  function updateDescriptionCount() {
    const value = String($('fg53Description')?.value || '');
    if ($('fg53DescCount')) $('fg53DescCount').textContent = String(value.length);
    if ($('fg53PreviewName') && $('fg53Name')?.value.trim()) $('fg53PreviewName').textContent = $('fg53Name').value.trim();
    if ($('fg53PreviewDesc') && $('fg53Description')?.value.trim()) $('fg53PreviewDesc').textContent = $('fg53Description').value.trim();
  }

  function setBusy(busy, message) {
    const btn = $('submitBtn'); if (!btn) return;
    btn.disabled = busy;
    const label = btn.querySelector('span:first-child');
    if (label) label.textContent = message || (busy ? 'Publicando…' : (preview?.canAutoPublish ? 'Publicar grupo agora' : 'Enviar para revisão'));
  }

  async function submitGroup(event) {
    event.preventDefault();
    event.stopImmediatePropagation();
    const form = event.currentTarget;
    const btn = $('submitBtn');
    if (btn?.disabled) return;
    const invite = normalizeInvite($('inviteWhatsApp')?.value || '');
    if (!invite) { toast('Cole um convite válido de grupo ou canal do WhatsApp.', true); return; }
    if (!form.reportValidity()) return;
    const body = Object.fromEntries(new FormData(form));
    delete body.photoManual;
    const photoFile = $('fg53ManualPhoto')?.files?.[0];
    if (invite.type === 'group' && !preview?.canAutoPublish && !photoFile) {
      throw new Error('A foto do grupo é obrigatória. Envie uma imagem para publicar.');
    }
    if (photoFile) {
      if (photoFile.size > 4 * 1024 * 1024) throw new Error('A foto deve ter no máximo 4 MB.');
      body.photoData = await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result || '')); reader.onerror = () => reject(new Error('Não foi possível ler a foto enviada.')); reader.readAsDataURL(photoFile); });
    }
    body.requestFree = invite.type === 'group' && Boolean(form.querySelector('[name=requestFree]')?.checked);
    body.publishNow = invite.type === 'group' && (Boolean(preview?.canAutoPublish) || Boolean(body.photoData));
    const digits = String(body.contact || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
    if (!/^[1-9][1-9](?:9\d{8}|[2-9]\d{7})$/.test(digits)) { toast('Digite um WhatsApp válido com DDD, por exemplo (92) 99999-9999.', true); return; }
    body.contact = '+55' + digits;
    setBusy(true, body.publishNow ? 'Publicando…' : 'Enviando…');
    try {
      const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), 25000);
      let response;
      try {
        response = await fetch(API + '/submit', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' }, body: JSON.stringify(body), signal: controller.signal });
      } finally { clearTimeout(timer); }
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.ok === false) throw new Error(data.error || 'Não foi possível publicar o grupo agora.');
      const name = String($('fg53Name')?.value || body.name || '').trim();
      window.fabiLastSubmission = { kind: invite.type, name, free: body.requestFree, autoPublished: Boolean(data.autoPublished), status: data.status || '', existing: Boolean(data.existing),
        // Integração vaga Fabi Free: o id do grupo publicado vai no
        // solicitar-vaga da confirmação (é essa chamada, logada, que
        // reserva a vaga ou entra na fila — o submit sozinho não reserva).
        grupoId: String(data.grupoId || data.groupId || data.id || (data.grupo && data.grupo.id) || (data.group && data.group.id) || '').slice(0, 80) };
      if (data.existing) { toast(data.message || 'Esta comunidade já está cadastrada.', false, 'modalToast'); setBusy(false); return; }
      toast(data.message || (data.autoPublished ? 'Grupo publicado automaticamente!' : 'Cadastro enviado para análise.'), false, 'modalToast');
      form.reset();
      if ($('fg53ManualPhoto')) $('fg53ManualPhoto').value = '';
      resetPreview(true);
      updateDescriptionCount();
      if (window.FabiGruposPublic?.reload) setTimeout(() => window.FabiGruposPublic.reload().catch(() => {}), 900);
      if (window.FabiGruposPublic?.showToast) window.FabiGruposPublic.showToast(data.autoPublished ? 'Seu grupo já está no catálogo. Que comece a chegar gente!' : 'Recebemos seu grupo. A equipe Fabi vai revisar em breve.');
    } catch (error) {
      toast(error.name === 'AbortError' ? 'O envio demorou mais que o esperado. Tente novamente.' : error.message, true, 'modalToast');
    } finally {
      if (!window.fabiLastSubmission?.autoPublished) setBusy(false);
      else setBusy(false, 'Publicar grupo agora');
    }
  }

  function bindPreview() {
    const input = $('inviteWhatsApp'); if (!input) return;
    const form = $('submitForm');
    form?.addEventListener('submit', submitGroup, true);
    $('fg53Analyze')?.addEventListener('click', () => analyzeInvite(true));
    input.addEventListener('paste', () => setTimeout(() => analyzeInvite(false), 500));
    input.addEventListener('blur', () => { if (normalizeInvite(input.value) && input.value.trim() !== lastAnalyzedInvite) analyzeInvite(false); });
    input.addEventListener('input', () => {
      if (preview && input.value.trim() !== lastAnalyzedInvite) resetPreview(false);
      if (!input.value.trim()) resetPreview(true);
    });
    $('fg53Name')?.addEventListener('input', updateDescriptionCount);
    $('fg53Description')?.addEventListener('input', updateDescriptionCount);
    $('closeModal')?.addEventListener('click', () => setTimeout(() => { if (!$('modal')?.classList.contains('show')) { resetPreview(true); updateDescriptionCount(); } }, 80));
    document.querySelectorAll('[data-modal="submit"]').forEach(btn => btn.addEventListener('click', () => setStep(1)));
    updateDescriptionCount();
  }

  /* ---------- Campeão do Dia (ao vivo) ---------- */
  // Iniciais do grupo para o avatar quando não há foto (mesma regra do v51).
  function iniciaisCampeao(nome) {
    const letras = String(nome || '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => {
      for (const ch of w) { if (/\p{L}/u.test(ch)) return ch.toUpperCase(); }
      return '';
    }).filter(Boolean);
    return letras.join('') || '✳';
  }
  function textoTendencia(row) {
    if (!row) return '';
    const delta = Number(row.delta || 0);
    if (row.posicaoAnterior == null) return '★ estreou no Top 10';
    if (row.tendencia === 'subiu' && delta > 0) return '▲ subiu ' + delta + (delta === 1 ? ' posição' : ' posições');
    if (row.tendencia === 'caiu' && delta > 0) return '▼ caiu ' + delta + (delta === 1 ? ' posição' : ' posições');
    if (row.posicao === 1) return '● manteve a liderança';
    return '● estável no Top 10';
  }
  // Segundos até o fechamento do dia (22h, horário de Brasília), sem conta de fuso.
  function segundosAteFechamento(agora) {
    const partes = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: 'numeric', minute: 'numeric', second: 'numeric', hour12: false }).formatToParts(agora || new Date());
    const pega = t => Number(partes.find(p => p.type === t)?.value || 0);
    const agoraSeg = pega('hour') * 3600 + pega('minute') * 60 + pega('second');
    let diff = 22 * 3600 - agoraSeg;
    if (diff <= 0) diff += 24 * 3600;
    return diff;
  }
  function textoContagem(agora) {
    const s = segundosAteFechamento(agora);
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
    if (h > 0) return '⏳ o dia vira em ' + h + 'h ' + String(m).padStart(2, '0') + 'min';
    if (m > 0) return '⏳ o dia vira em ' + m + 'min';
    return '⏳ o dia vira em ' + s + 's';
  }
  // O redirecionamento /r/ passa pelo proxy e pelo backend: mostra "Abrindo…"
  // no clique para a pessoa não clicar duas vezes achando que não funcionou.
  function armarBotaoEntrar(link) {
    link.addEventListener('click', () => {
      if (link.dataset.abrindo) return;
      link.dataset.abrindo = '1';
      const original = link.innerHTML;
      link.innerHTML = 'Abrindo… <span aria-hidden="true">↗</span>';
      link.classList.add('is-loading');
      setTimeout(() => { delete link.dataset.abrindo; link.innerHTML = original; link.classList.remove('is-loading'); }, 4000);
    });
  }
  /* ---------- Modal Top 10 do dia ---------- */
  let abaTop10Atual = 'ativos';
  function linhaTop10(row) {
    const g = adaptarLinhaRanking(row, abaTop10Atual === 'ativos' ? 'Mais ativo hoje' : 'Mais rico');
    const li = el('li', 'fg53-top10-linha' + (row.posicao === 1 ? ' is-ouro' : row.posicao === 2 ? ' is-prata' : row.posicao === 3 ? ' is-bronze' : ''));
    li.append(el('span', 'fg53-top10-pos', '#' + row.posicao));
    const foto = el('div', 'fg53-top10-foto');
    const url = safeUrl(g.photo);
    if (url) {
      const img = document.createElement('img');
      img.alt = ''; img.loading = 'lazy'; img.referrerPolicy = 'no-referrer'; img.onerror = () => { img.remove(); foto.textContent = iniciaisCampeao(g.name); }; img.src = url;
      foto.append(img);
    } else foto.textContent = iniciaisCampeao(g.name);
    foto.addEventListener('click', () => abrirTop10Grupo(row));
    li.append(foto);
    const info = el('div', 'fg53-top10-info');
    const nome = document.createElement('a');
    nome.href = '#'; nome.textContent = g.name || 'Comunidade';
    nome.addEventListener('click', ev => { ev.preventDefault(); abrirTop10Grupo(row); });
    info.append(nome);
    const membros = Number(g.members || 0) > 0 ? '👥 ' + niceInt(g.members) + ' membros · ' : '';
    info.append(el('span', '', membros + (g.category || 'Comunidade') + ' · ' + textoTendencia(row)));
    li.append(info);
    const entrar = document.createElement('a');
    if (g._rankOnly && g.link) entrar.href = g.link;
    else entrar.href = window.FabiGruposPublic?.joinUrl ? window.FabiGruposPublic.joinUrl({ id: g.id }, 'top10') : API + '/r/' + encodeURIComponent(g.id) + '?src=top10';
    entrar.target = '_blank'; entrar.rel = 'noopener noreferrer'; entrar.className = 'fg53-top10-entrar'; entrar.innerHTML = 'Entrar <span aria-hidden="true">↗</span>';
    armarBotaoEntrar(entrar);
    li.append(entrar);
    return li;
  }
  function abrirTop10Grupo(row) {
    const g = adaptarLinhaRanking(row, 'detalhe');
    if (!g) return;
    fecharModalTop10();
    if (g._rankOnly && g.link) window.open(g.link, '_blank', 'noopener,noreferrer');
    else if (window.FabiGruposPublic?.openDetails) window.FabiGruposPublic.openDetails(g.id, false, 'top10');
    else if (g.link) window.open(g.link, '_blank', 'noopener,noreferrer');
  }
  function linhaTop10Pessoa(p, i) {
    const li = el('li', 'fg53-top10-linha is-pessoa' + (p.posicao === 1 ? ' is-ouro' : p.posicao === 2 ? ' is-prata' : p.posicao === 3 ? ' is-bronze' : ''));
    li.dataset.pessoaIdx = String(i);
    li.append(el('span', 'fg53-top10-pos', '#' + p.posicao));
    const foto = el('div', 'fg53-top10-foto');
    const url = safeUrl(p.foto);
    if (url) {
      const img = document.createElement('img');
      img.alt = ''; img.loading = 'lazy'; img.referrerPolicy = 'no-referrer'; img.onerror = () => { img.remove(); foto.textContent = (p.inicial || iniciaisCampeao(p.nome)); }; img.src = url;
      foto.append(img);
    } else foto.textContent = (p.inicial || iniciaisCampeao(p.nome));
    li.append(foto);
    const info = el('div', 'fg53-top10-info');
    info.append(el('span', 'fg53-top10-nome', (p.nome || 'Pessoa')));
    info.append(el('span', '', 'do grupo ' + (p.grupoNome || 'Grupo WhatsApp')));
    li.append(info);
    li.append(el('span', 'fg53-top10-golds', '💎 ' + niceInt(p.golds)));
    return li;
  }
  // Carrossel "Pessoas mais ricas do dia": 10 cards em ordem, arrastar pro lado.
  function cartaoPessoa(p, i) {
    const card = el('article', 'fg53-pessoa-card' + (p.posicao === 1 ? ' is-ouro' : p.posicao === 2 ? ' is-prata' : p.posicao === 3 ? ' is-bronze' : ''));
    card.dataset.pessoaIdx = String(i);
    card.append(el('span', 'fg53-pessoa-selo', (p.posicao === 1 ? '👑 ' : '') + '#' + p.posicao));
    const foto = el('div', 'fg53-pessoa-foto');
    const url = safeUrl(p.foto);
    if (url) {
      const img = document.createElement('img');
      img.alt = ''; img.loading = 'lazy'; img.referrerPolicy = 'no-referrer'; img.onerror = () => { img.remove(); foto.textContent = (p.inicial || iniciaisCampeao(p.nome)); }; img.src = url;
      foto.append(img);
    } else foto.textContent = (p.inicial || iniciaisCampeao(p.nome));
    card.append(foto);
    card.append(el('h3', 'fg53-pessoa-nome', (p.nome || 'Pessoa')));
    card.append(el('span', 'fg53-pessoa-golds', '💎 ' + niceInt(p.golds)));
    card.append(el('span', 'fg53-pessoa-grupo', 'do grupo ' + (p.grupoNome || 'Grupo WhatsApp')));
    return card;
  }
  function atualizarCarrosselProgresso() {
    const trilho = $('carrosselPessoas'), barra = $('carrosselPessoasProgresso');
    if (!trilho || !barra) return;
    const max = (trilho.scrollWidth || 0) - (trilho.clientWidth || 0);
    const pct = max > 0 ? Math.min(100, Math.max(0, ((trilho.scrollLeft || 0) / max) * 100)) : 100;
    barra.style.width = pct + '%';
    const ant = $('carrosselPessoasAnt'), prox = $('carrosselPessoasProx');
    if (ant) ant.disabled = (trilho.scrollLeft || 0) <= 0;
    if (prox) prox.disabled = (trilho.scrollLeft || 0) >= max;
  }
  function rolarCarrossel(dir) {
    const trilho = $('carrosselPessoas');
    if (!trilho) return;
    const card = trilho.children && trilho.children[0];
    const passo = (card && card.offsetWidth ? card.offsetWidth : 208) + 14;
    const alvo = (trilho.scrollLeft || 0) + dir * passo;
    if (typeof trilho.scrollTo === 'function') trilho.scrollTo({ left: alvo, behavior: 'smooth' });
    else trilho.scrollLeft = alvo;
    setTimeout(atualizarCarrosselProgresso, 350);
  }
  function renderCarrosselPessoas() {
    const trilho = $('carrosselPessoas');
    if (!trilho) return;
    const dados = window.__fabiTopPessoas || null;
    const atualizar = $('topPessoasAtualizado');
    if (!dados) {
      trilho.replaceChildren();
      for (let i = 0; i < 3; i++) trilho.append(el('article', 'fg53-pessoa-card fg53-pessoa-carregando', 'Carregando…'));
      if (atualizar) atualizar.textContent = 'Atualizando…';
      carregarTopPessoas();
      return;
    }
    if (dados.erro) {
      trilho.replaceChildren(el('article', 'fg53-pessoa-card fg53-pessoa-vazio', 'Não foi possível carregar o Top 10 de pessoas agora. Verifique a conexão e tente de novo.'));
      return;
    }
    if (!dados.pessoas.length) {
      trilho.replaceChildren(el('article', 'fg53-pessoa-card fg53-pessoa-vazio', 'Ainda não há Golds suficientes para montar o Top 10 de pessoas.'));
      return;
    }
    trilho.replaceChildren();
    for (let i = 0; i < Math.min(10, dados.pessoas.length); i++) trilho.append(cartaoPessoa(dados.pessoas[i], i));
    if (atualizar) {
      const d = dados.atualizadoEm ? new Date(dados.atualizadoEm) : new Date();
      const hhmm = isNaN(d) ? null : d.toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });
      atualizar.textContent = hhmm ? 'Atualizado às ' + hhmm : 'Atualizado agora';
    }
    atualizarCarrosselProgresso();
  }
  async function carregarTopPessoas() {
    try {
      const response = await fetch(API + '/top-pessoas', { headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const data = await response.json();
      window.__fabiTopPessoas = { pessoas: Array.isArray(data.pessoas) ? data.pessoas : [], atualizadoEm: data.atualizadoEm || null, erro: false };
    } catch (_) {
      window.__fabiTopPessoas = { pessoas: [], atualizadoEm: null, erro: true };
    }
    if (abaTop10Atual === 'pessoas') renderTop10();
    renderCarrosselPessoas();
  }
  function renderTop10() {
    const lista = $('listaTop10');
    if (!lista) return;
    if (abaTop10Atual === 'pessoas') {
      const dados = window.__fabiTopPessoas || null;
      lista.replaceChildren();
      if (!dados) {
        lista.append(el('li', 'fg53-top10-vazio', 'Carregando o Top 10 de pessoas…'));
        carregarTopPessoas();
        return;
      }
      if (dados.erro) {
        // Lote topo-perfil: o backend já está no ar — a frase antiga
        // (que dizia que o Top 10 entraria no ar depois de um restart)
        // mentia e fazia qualquer falha transitória de rede parecer
        // recurso fora do ar.
        const li = el('li', 'fg53-top10-vazio', 'Não foi possível carregar o Top 10 de pessoas agora. Verifique a conexão e toque em Tentar de novo.');
        const btn = el('button', 'fg53-top10-tentar', 'Tentar de novo');
        btn.type = 'button';
        btn.addEventListener('click', () => { li.textContent = 'Carregando o Top 10 de pessoas…'; carregarTopPessoas(); });
        li.append(document.createElement('br'), btn);
        lista.append(li);
        return;
      }
      if (!dados.pessoas.length) { lista.append(el('li', 'fg53-top10-vazio', 'Ainda não há Golds suficientes para montar o Top 10 de pessoas.')); return; }
      for (let i = 0; i < Math.min(10, dados.pessoas.length); i++) lista.append(linhaTop10Pessoa(dados.pessoas[i], i));
      const rodape = $('modalTop10Rodape');
      if (rodape) {
        const d = dados.atualizadoEm ? new Date(dados.atualizadoEm) : new Date();
        const hhmm = isNaN(d) ? null : d.toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });
        rodape.textContent = (hhmm ? 'Atualizado às ' + hhmm : 'Atualizado agora') + ' · ' + textoContagem();
      }
      return;
    }
    const dados = window.__fabiLiveRanking || {};
    const linhas = Array.isArray(dados[abaTop10Atual]) ? dados[abaTop10Atual] : [];
    lista.replaceChildren();
    if (!linhas.length) { lista.append(el('li', 'fg53-top10-vazio', 'O ranking do dia aparece aqui assim que a Fabi atualizar.')); return; }
    for (const row of linhas.slice(0, 10)) lista.append(linhaTop10(row));
    const rodape = $('modalTop10Rodape');
    if (rodape) {
      const d = dados.atualizadoEm ? new Date(dados.atualizadoEm) : new Date();
      const hhmm = isNaN(d) ? null : d.toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });
      rodape.textContent = (hhmm ? 'Atualizado às ' + hhmm : 'Atualizado agora') + ' · ' + textoContagem();
    }
  }
  function trocarAbaTop10(aba) {
    abaTop10Atual = aba === 'golds' ? 'golds' : aba === 'pessoas' ? 'pessoas' : 'ativos';
    const periodo = $('modalTop10Periodo');
    if (periodo) periodo.textContent = abaTop10Atual === 'pessoas' ? 'As 10 pessoas com mais Golds hoje.' : 'Os 10 grupos mais fortes de hoje.';
    const abas = [['abaTop10Ativos', 'ativos'], ['abaTop10Golds', 'golds'], ['abaTop10Pessoas', 'pessoas']];
    for (const [id, nome] of abas) {
      const botao = $(id);
      if (!botao) continue;
      botao.classList.toggle('is-ativa', abaTop10Atual === nome);
      botao.setAttribute('aria-selected', String(abaTop10Atual === nome));
    }
    renderTop10();
  }
  async function atualizarRankingTop10() {
    try {
      const response = await fetch(API + '/live-ranking', { headers: { Accept: 'application/json' } });
      if (!response.ok) return;
      const data = await response.json();
      window.__fabiLiveRanking = { ativos: Array.isArray(data.ativos) ? data.ativos : [], golds: Array.isArray(data.golds) ? data.golds : [], atualizadoEm: data.atualizadoEm || null };
      renderTop10();
    } catch (_) { /* mantém o que já estava na tela */ }
  }
  function abrirModalTop10() {
    const modal = $('modalTop10');
    if (!modal) return;
    // O modal vai para o fim do <body>: fora de qualquer ancestral com
    // transform/filter, que quebraria o position:fixed e o empilhamento.
    if (modal.parentNode !== document.body && document.body.appendChild) document.body.appendChild(modal);
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
    renderTop10();
    atualizarRankingTop10(); // busca fresca ao abrir
  }
  function fecharModalTop10() {
    const modal = $('modalTop10');
    if (!modal) return;
    modal.hidden = true;
    // Só devolve o scroll se nenhum outro modal estiver aberto.
    const outroAberto = ['modalPessoa', 'modalPerfil', 'modalComprar', 'modalTransferir', 'modalTigrinho']
      .some((mid) => $(mid) && !$(mid).hidden);
    if (!outroAberto) document.body.style.overflow = '';
  }
  // Detalhe da pessoa: foto, nome, posição, Golds e o grupo (com Entrar e
  // Detalhes quando o grupo está no catálogo). Abre por cima do carrossel e
  // do modal Top 10 — por isso o z-index próprio (10000) no CSS.
  function abrirModalPessoa(p) {
    const modal = $('modalPessoa');
    if (!modal || !p) return;
    if (modal.parentNode !== document.body && document.body.appendChild) document.body.appendChild(modal);
    const foto = $('modalPessoaFoto');
    if (foto) {
      foto.textContent = '';
      const url = safeUrl(p.foto);
      if (url) {
        const img = document.createElement('img');
        img.alt = ''; img.referrerPolicy = 'no-referrer'; img.onerror = () => { img.remove(); foto.textContent = (p.inicial || iniciaisCampeao(p.nome)); }; img.src = url;
        foto.append(img);
      } else foto.textContent = (p.inicial || iniciaisCampeao(p.nome));
    }
    const selo = $('modalPessoaSelo');
    if (selo) selo.textContent = (p.posicao === 1 ? '👑 ' : '') + '#' + p.posicao;
    const nome = $('modalPessoaNome');
    if (nome) nome.textContent = (p.nome || 'Pessoa');
    const grupo = $('modalPessoaGrupo');
    if (grupo) grupo.textContent = 'do grupo ' + (p.grupoNome || 'Grupo WhatsApp');
    const golds = $('modalPessoaGolds');
    if (golds) golds.textContent = '💎 ' + niceInt(p.golds);
    // Grupo: resolve para o catálogo (id/link) para Entrar e Detalhes.
    const g = adaptarLinhaRanking({ grupoId: p.grupoID, nome: p.grupoNome });
    const meta = $('modalPessoaMeta');
    if (meta) {
      const partes = [];
      if (g && g.category) partes.push(g.category);
      if (g && Number(g.members || 0) > 0) partes.push(niceInt(g.members) + ' membros');
      meta.textContent = partes.join(' · ');
    }
    const entrar = $('modalPessoaEntrar');
    if (entrar) {
      entrar.style.display = '';
      if (g && g._rankOnly && g.link) entrar.href = g.link;
      else if (g && g.id) entrar.href = window.FabiGruposPublic?.joinUrl ? window.FabiGruposPublic.joinUrl({ id: g.id }, 'pessoa') : API + '/r/' + encodeURIComponent(g.id) + '?src=pessoa';
      else entrar.style.display = 'none';
      if (entrar.style.display !== 'none' && !entrar.dataset.armado) { entrar.dataset.armado = '1'; armarBotaoEntrar(entrar); }
    }
    const detalhes = $('modalPessoaDetalhes');
    if (detalhes) {
      if (g && !g._rankOnly && g.id && window.FabiGruposPublic?.openDetails) {
        detalhes.style.display = '';
        detalhes.onclick = () => { fecharModalPessoa(); window.FabiGruposPublic.openDetails(g.id, false, 'pessoa'); };
      } else detalhes.style.display = 'none';
    }
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
  }
  function fecharModalPessoa() {
    const modal = $('modalPessoa');
    if (!modal) return;
    modal.hidden = true;
    // Só devolve o scroll se nenhum outro modal estiver aberto.
    const outroAberto = ['modalTop10', 'modalPerfil', 'modalComprar', 'modalTransferir', 'modalTigrinho']
      .some((mid) => $(mid) && !$(mid).hidden);
    if (!outroAberto) document.body.style.overflow = '';
  }

  /* ---------- Meu Perfil + Golds (lote v20, modal v21) ---------- */
  // Contrato com a frente BOT:
  //   GET /api/grupos/meu-perfil (via proxy /api/fabi-grupos/meu-perfil),
  //   header x-fabi-grupo-token, resposta {ok, nome, numero, avatar,
  //   goldsTotal, grupos:[{grupoId, nome, golds}], posicaoDia, posicaoGeral}.
  // Enquanto o bot não tiver o endpoint, degrada para os endpoints
  // públicos existentes (wallet + check-user-golds + Top 10 por nome) e
  // NUNCA mostra posição inventada.
  // Identidade: Conta Fabi (v51Session/v51ContaNumero, já existentes no
  // v51). fabi_session.golds é snapshot do login — nunca é usado como saldo.
  const PERFIL = window.FabiPerfilPuro || null;
  // Lote topo-perfil: o v51.js é uma IIFE e só exporta window.FabiGruposPublic
  // — v51Proxy/v51Session/etc. NÃO existem como globais (typeof v51Proxy era
  // 'undefined' no v53). O v51 v89 exporta window.FabiGruposV51; tudo aqui
  // resolve as funções por ele. v51Fn devolve null quando o v51 ainda não
  // carregou, e cada uso mantém o fallback local que já tinha.
  function v51Api() { try { return (typeof window !== 'undefined' && window.FabiGruposV51) || null; } catch (_) { return null; } }
  function v51Fn(nome) { const api = v51Api(); const f = api && api[nome]; return typeof f === 'function' ? f : null; }
  let perfilDados = null;
  let perfilFonte = null; // 'meu-perfil' | 'fallback'
  // Lote perfil-golds: true quando o modal está no estado honesto de
  // "saldo não confirmado" (fallback 0 + carteira vazia para logado).
  // Nesse estado perfilDados fica null (nunca afirmar um 0 falso) e o
  // chip do cabeçalho esconde os Golds em vez de mostrar "💎 0".
  let perfilNaoConfirmado = false;
  let perfilCarregando = false;
  let perfilGruposExpandido = false; // carteira: 5 primeiros + "Ver mais"
  let destinosCompraCache = null;
  let credsJogo = null; // {username, password} — SÓ em memória, nunca salvo.
  let compraPollTimer = null;
  let compraTxId = null;

  // Resolve valor de foto (relativo '/uploads/...' ou http do bot) para
  // URL https pelo proxy do bot (o mesmo que o index.html usa em API_URL).
  // Sem o proxy, só URL https absoluta passa — igual ao safeUrl.
  function resolverFotoRelativa(valor) {
    const u = String(valor || '').trim();
    if (!u) return null;
    try {
      const proxy = v51Fn('v51Proxy');
      if (proxy) {
        if (u.charAt(0) === '/') return proxy(u);
        const m = u.match(/^https?:\/\/[^/]+(\/.*)$/);
        if (m) return proxy(m[1]);
      }
    } catch (_) {}
    return null;
  }
  // Foto atual do perfil (absoluta https ou null): perfil carregado
  // primeiro, sessão da Conta Fabi depois.
  function avatarPerfilAtual() {
    if (perfilDados && perfilDados.avatar) { const u = safeUrl(perfilDados.avatar); if (u) return u; }
    const s = perfilSessao();
    if (s && PERFIL) return PERFIL.resolverAvatar(s, {}, resolverFotoRelativa);
    return null;
  }
  // v3 — grava o avatar nas DUAS chaves da sessão (fabi_session é a
  // fonte, neconecta_user_session o espelho); usa o v51 quando disponível.
  function gravarAvatarSessao(url) {
    if (!url) return;
    const salvar = v51Fn('v51SalvarAvatar');
    try { if (salvar && salvar(url)) return; } catch (_) {}
    for (const chave of ['fabi_session', 'neconecta_user_session']) {
      try {
        const raw = localStorage.getItem(chave);
        if (!raw) continue;
        const fs = JSON.parse(raw);
        fs.avatar = url;
        localStorage.setItem(chave, JSON.stringify(fs));
      } catch (_) {}
    }
  }

  function perfilSessao() {
    const ler = v51Fn('v51Session');
    try { if (ler) { const s = ler(); if (s) return s; } } catch (_) {}
    try {
      const raw = localStorage.getItem('fabi_session') || localStorage.getItem('neconecta_user_session');
      const s = raw ? JSON.parse(raw) : null;
      if (s && s.logado !== false && (s.nome || s.id || s.numero)) return s;
    } catch (_) {}
    return null;
  }
  function perfilNumero() {
    const contar = v51Fn('v51ContaNumero');
    try { if (contar) { const n = contar(); if (n) return n; } } catch (_) {}
    const s = perfilSessao();
    return s ? String(s.numero || '').replace(/\D/g, '') : '';
  }
  async function perfilToken() {
    const assegurar = v51Fn('v51AssegurarToken');
    try { if (assegurar) await assegurar(); } catch (_) {}
    try { return sessionStorage.getItem('fabi_group_token') || ''; } catch (_) { return ''; }
  }
  async function perfilFetch(path, opts) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25000);
    try {
      const r = await fetch(API + path, { ...opts, signal: controller.signal });
      const data = await r.json().catch(() => ({}));
      return { ok: r.ok, status: r.status, data };
    } finally { clearTimeout(timer); }
  }
  function abrirGoldsModal(id) {
    const modal = $(id);
    if (!modal) return;
    if (modal.parentNode !== document.body && document.body.appendChild) document.body.appendChild(modal);
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
  }
  function fecharGoldsModal(id) {
    const modal = $(id);
    if (!modal) return;
    modal.hidden = true;
    const outroAberto = ['modalTop10', 'modalPessoa', 'modalPerfil', 'modalComprar', 'modalTransferir', 'modalTigrinho']
      .some((mid) => mid !== id && $(mid) && !$(mid).hidden);
    if (!outroAberto) document.body.style.overflow = '';
    if (id === 'modalComprar') pararPollCompra();
  }
  // Lote topo-perfil: quando perfilDados ainda é null, o modal abria com o
  // HTML inicial cru ("💎", "—", stats ocultos) e nada dizia que estava
  // carregando. Este estado honesto é substituído pelo renderPerfil() quando
  // o fetch em andamento terminar.
  function renderPerfilCarregando() {
    const s = perfilSessao();
    const avatar = $('perfilAvatar');
    if (avatar) avatar.textContent = String((s && (s.nome || s.id)) || 'V')[0].toUpperCase();
    const selo = $('perfilSeloPosicao');
    if (selo) selo.hidden = true;
    const titulo = $('meuPerfilTitulo');
    if (titulo) titulo.textContent = 'Olá, ' + ((s && (s.nome || s.id)) || 'você');
    const sub = $('perfilSub');
    if (sub) sub.textContent = 'Carregando seu saldo ao vivo…';
    const stats = $('perfilStats');
    if (stats) stats.hidden = true;
    const carteira = $('perfilCarteira');
    if (carteira) carteira.hidden = true;
    const cta = $('perfilCta');
    if (cta) cta.hidden = true;
    ['btnAbrirComprar', 'btnAbrirTransferir', 'btnAbrirTigrinho', 'btnAtualizarPerfil'].forEach((id) => { const b = $(id); if (b) b.hidden = true; });
  }
  function abrirModalPerfil() {
    const modal = $('modalPerfil');
    if (!modal) return;
    if (modal.parentNode !== document.body && document.body.appendChild) document.body.appendChild(modal);
    if (!perfilDados) {
      if (perfilSessao()) { renderPerfilCarregando(); carregarMeuPerfil(); }
      else renderPerfilConvite();
    }
    // v4: o modal re-deriva o avatar da sessão a cada abertura (renderPerfil
    // usa avatarPerfilAtual) — não fica refém do snapshot de perfilDados
    // construído na carga da página.
    else renderPerfil();
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
  }
  function fecharModalPerfil() {
    const modal = $('modalPerfil');
    if (!modal) return;
    modal.hidden = true;
    const outroAberto = ['modalTop10', 'modalPessoa', 'modalComprar', 'modalTransferir', 'modalTigrinho']
      .some((mid) => $(mid) && !$(mid).hidden);
    if (!outroAberto) document.body.style.overflow = '';
  }
  // Chip do cabeçalho: foto + Golds totais + colocação (só para logados;
  // anônimos não veem o chip — o v51 o mantém hidden). O avatar do chip
  // também é atualizado aqui, porque o v51RenderAuth só conhece a foto
  // da sessão e pode voltar a mostrar a inicial.
  // v3: o avatar da sessão é renderizado mesmo sem perfil carregado
  // (antes, sem perfilDados a função retornava cedo e o chip ficava com
  // a inicial do v51); só Golds/posição dependem de perfilDados.
  function atualizarChipPerfil() {
    const golds = $('userChipGolds');
    if (!golds) return;
    if (!perfilSessao()) { golds.hidden = true; return; }
    if (!perfilDados) {
      golds.hidden = true;
    } else {
      golds.hidden = false;
      const total = $('userChipGoldsTotal');
      if (total) total.textContent = '💎 ' + niceInt(perfilDados.goldsTotal);
      const pos = $('userChipGoldsPos');
      const p = perfilDados.posicaoDia || perfilDados.posicaoGeral;
      if (pos) { pos.textContent = p ? ' · #' + p : ''; pos.hidden = !p; }
    }
    const av = $('userChipAvatar');
    if (av) {
      const url = avatarPerfilAtual();
      if (url) {
        av.textContent = '';
        const img = document.createElement('img');
        img.alt = ''; img.referrerPolicy = 'no-referrer'; img.onerror = () => { img.remove(); const nomeFn = v51Fn('v51Nome'); av.textContent = ((perfilDados && perfilDados.nome) || (nomeFn ? nomeFn() : '') || 'V')[0].toUpperCase(); }; img.src = url;
        av.append(img);
      }
    }
  }
  function renderPerfilConvite() {
    const stats = $('perfilStats');
    if (stats) stats.hidden = true;
    const carteira = $('perfilCarteira');
    if (carteira) carteira.hidden = true;
    const sub = $('perfilSub');
    if (sub) sub.textContent = 'Entre com sua conta Fabi para ver seu saldo vivo, sua colocação no ranking e jogar o Tigrinho.';
    const cta = $('perfilCta');
    if (cta) { cta.textContent = 'Ver meu perfil'; cta.href = '/login?redirect=/grupos'; cta.hidden = false; }
    ['btnAbrirComprar', 'btnAbrirTransferir', 'btnAbrirTigrinho', 'btnAtualizarPerfil'].forEach((id) => { const b = $(id); if (b) b.hidden = true; });
    atualizarChipPerfil();
  }
  function renderPerfil() {
    const p = perfilDados;
    if (!p) { renderPerfilConvite(); return; }
    const avatar = $('perfilAvatar');
    if (avatar) {
      avatar.textContent = '';
      // v4: a MESMA cadeia do chip (avatarPerfilAtual: perfilDados.avatar
      // → sessão via resolverAvatar, que inclui fotoPerfil). Antes, só
      // safeUrl(p.avatar) — foto só sob fotoPerfil virava a inicial "C".
      const url = avatarPerfilAtual();
      if (url) {
        const img = document.createElement('img');
        img.alt = ''; img.referrerPolicy = 'no-referrer'; img.onerror = () => { img.remove(); avatar.textContent = (p.nome || 'V')[0].toUpperCase(); }; img.src = url;
        avatar.append(img);
      } else avatar.textContent = (p.nome || 'V')[0].toUpperCase();
    }
    const selo = $('perfilSeloPosicao');
    if (selo) {
      const pos = p.posicaoGeral || p.posicaoDia;
      selo.hidden = !pos;
      if (pos) selo.textContent = '#' + pos;
    }
    const titulo = $('meuPerfilTitulo');
    if (titulo) titulo.textContent = 'Olá, ' + (p.nome || 'você');
    const sub = $('perfilSub');
    if (sub) sub.textContent = 'Seus Golds ao vivo · ' + (perfilFonte === 'meu-perfil' ? 'perfil oficial da Fabi' : 'saldo consultado nos endpoints públicos');
    const stats = $('perfilStats');
    if (stats) stats.hidden = false;
    const total = $('perfilGoldsTotal');
    if (total) total.textContent = '💎 ' + niceInt(p.goldsTotal);
    const fonte = $('perfilGoldsFonte');
    if (fonte) fonte.textContent = perfilFonte === 'meu-perfil' ? 'saldo ao vivo' : 'saldo ao vivo (fallback)';
    const dia = $('perfilPosDia');
    if (dia) dia.textContent = p.posicaoDia ? '#' + p.posicaoDia : '—';
    const geral = $('perfilPosGeral');
    if (geral) geral.textContent = p.posicaoGeral ? '#' + p.posicaoGeral : '—';
    // v4: rodapé #perfilNota removido — repetia literalmente os cartões
    // HOJE/GERAL acima ("Top 10 do dia · #31 · #31 no geral").
    const lista = $('perfilGrupos');
    const carteira = $('perfilCarteira');
    if (carteira) carteira.hidden = false;
    if (lista) {
      lista.replaceChildren();
      // v4: carteira como LISTA de linhas (nome com ellipsis + 💎 valor
      // alinhado à direita), não mais chips apertados numa linha de stats.
      if (!p.grupos.length) lista.append(el('div', 'fg53-perfil-linha-vazia', 'Você ainda não tem Golds em nenhum grupo'));
      const divisao = PERFIL
        ? PERFIL.dividirCarteira(p.grupos, PERFIL.GRUPOS_CARTEIRA_VISIVEIS, perfilGruposExpandido)
        : { visiveis: p.grupos, restantes: 0, mostrarVerMais: false };
      for (const g of divisao.visiveis) {
        const nome = g.nome || ('Grupo ' + String(g.grupoId).split('@')[0]);
        const catalogo = PERFIL ? PERFIL.resolverLinkCatalogo(g.grupoId, publicGroups) : null;
        const linha = (catalogo && window.FabiGruposPublic?.detailUrl)
          ? document.createElement('a') : document.createElement('div');
        linha.className = 'fg53-perfil-linha';
        if (linha.tagName === 'A') linha.href = window.FabiGruposPublic.detailUrl(catalogo.id);
        const nomeEl = document.createElement('span');
        nomeEl.className = 'fg53-perfil-linha-nome';
        nomeEl.textContent = nome;
        const valor = document.createElement('b');
        valor.textContent = '💎 ' + niceInt(g.golds);
        linha.append(nomeEl, valor);
        lista.append(linha);
      }
      if (divisao.mostrarVerMais) {
        const mais = el('button', 'fg53-perfil-ver-mais', 'Ver mais (' + divisao.restantes + ')');
        mais.type = 'button';
        mais.addEventListener('click', () => { perfilGruposExpandido = true; renderPerfil(); });
        lista.append(mais);
      }
    }
    const cta = $('perfilCta');
    if (cta) cta.hidden = true;
    ['btnAbrirComprar', 'btnAbrirTransferir', 'btnAbrirTigrinho', 'btnAtualizarPerfil'].forEach((id) => { const b = $(id); if (b) b.hidden = false; });
    atualizarChipPerfil();
  }
  // Lote perfil-golds: estado honesto de "saldo não confirmado". Usado
  // quando o fallback volta 0 + carteira vazia para um usuário logado
  // (caminho 1 nulo ou zerado sem fallback positivo). NUNCA afirma um
  // saldo: o total mostra "💎 —" (não "💎 0"), a carteira não diz que o
  // usuário "não tem Golds", e o botão "Tentar de novo" refaz a consulta
  // (caminho 1 + fallback). A foto continua vindo da MESMA cadeia da v4
  // (avatarPerfilAtual — sessão via resolverAvatar, inclui fotoPerfil);
  // nada aqui toca no resolverAvatar. Comprar/Transferir/Tigrinho ficam
  // visíveis como no render normal (os fluxos não dependem do saldo
  // exibido); o "↻ Atualizar dados" também continua como segundo retry.
  function renderPerfilNaoConfirmado() {
    const s = perfilSessao();
    const avatar = $('perfilAvatar');
    if (avatar) {
      avatar.textContent = '';
      const url = avatarPerfilAtual();
      if (url) {
        const img = document.createElement('img');
        img.alt = ''; img.referrerPolicy = 'no-referrer'; img.onerror = () => { img.remove(); avatar.textContent = ((s && (s.nome || s.id)) || 'V')[0].toUpperCase(); }; img.src = url;
        avatar.append(img);
      } else avatar.textContent = ((s && (s.nome || s.id)) || 'V')[0].toUpperCase();
    }
    const selo = $('perfilSeloPosicao');
    if (selo) selo.hidden = true;
    const titulo = $('meuPerfilTitulo');
    if (titulo) titulo.textContent = 'Olá, ' + ((s && (s.nome || s.id)) || 'você');
    const sub = $('perfilSub');
    if (sub) sub.textContent = 'Não foi possível confirmar seus Golds agora';
    const stats = $('perfilStats');
    if (stats) stats.hidden = false;
    const total = $('perfilGoldsTotal');
    if (total) total.textContent = '💎 —';
    const fonte = $('perfilGoldsFonte');
    if (fonte) fonte.textContent = 'saldo não confirmado';
    const dia = $('perfilPosDia');
    if (dia) dia.textContent = '—';
    const geral = $('perfilPosGeral');
    if (geral) geral.textContent = '—';
    const lista = $('perfilGrupos');
    const carteira = $('perfilCarteira');
    if (carteira) carteira.hidden = false;
    if (lista) {
      lista.replaceChildren();
      lista.append(el('div', 'fg53-perfil-linha-vazia', 'Seus Golds podem estar intactos — a consulta não conseguiu confirmar o saldo. Toque em Tentar de novo.'));
      const tentar = el('button', 'fg53-top10-tentar', 'Tentar de novo');
      tentar.type = 'button';
      tentar.addEventListener('click', () => { renderPerfilCarregando(); carregarMeuPerfil(); });
      lista.append(tentar);
    }
    const cta = $('perfilCta');
    if (cta) cta.hidden = true;
    ['btnAbrirComprar', 'btnAbrirTransferir', 'btnAbrirTigrinho', 'btnAtualizarPerfil'].forEach((id) => { const b = $(id); if (b) b.hidden = false; });
    atualizarChipPerfil();
  }
  async function carregarSaldosPorGrupo(numero) {
    // Lista de grupos com saldo vivo por grupo. Fonte: /grupos-usuario-
    // comprar (grupoId do ledger) + /check-user-golds por grupo.
    let base = [];
    try {
      const r = await perfilFetch('/grupos-usuario-comprar/' + encodeURIComponent(numero), { headers: { Accept: 'application/json' }, cache: 'no-store' });
      if (r.ok && Array.isArray(r.data.grupos)) base = r.data.grupos;
    } catch (_) {}
    if (!base.length && Array.isArray(perfilDados?.grupos)) base = perfilDados.grupos;
    const out = [];
    for (const g of base.slice(0, 20)) {
      const grupoId = String(g.grupoId || g.grupo || g.id || '');
      if (!grupoId) continue;
      let golds = null;
      try {
        const r = await perfilFetch('/check-user-golds', {
          method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, cache: 'no-store',
          body: JSON.stringify({ userId: numero, userGroup: grupoId })
        });
        if (r.ok && r.data && r.data.success !== false && typeof r.data.golds === 'number') golds = r.data.golds;
      } catch (_) {}
      if (golds === null) golds = Number(g.goldsAtuais ?? g.golds ?? 0) || 0;
      out.push({ grupoId, nome: String(g.nome || g.name || '').trim() || null, golds });
    }
    return out;
  }
  // Foto da conta (best-effort): se a sessão não trouxe avatar (login
  // antigo ou /flogo.jpg), tenta o GET /api/me do bot com o token de
  // grupo (header x-fabi-grupo-token) e grava o resultado nas duas
  // chaves da sessão. O /api/me antigo exigia cookie de sessão do bot e
  // sempre respondia 401 pelo proxy — por isso o reparo era morto; a
  // versão com token depende do bot pós-restart (v3) e, sem ele, falha
  // silenciosamente como antes (401/404 → nada muda).
  async function atualizarFotoDaConta() {
    try {
      const s = perfilSessao();
      if (!s || !PERFIL) return;
      if (s.avatar && s.avatar !== '/flogo.jpg' && s.avatar !== 'flogo.jpg') return;
      const proxy = v51Fn('v51Proxy');
      if (!proxy) return;
      const token = await perfilToken();
      if (!token) return;
      const r = await fetch(proxy('/api/me'), { headers: { Accept: 'application/json', 'x-fabi-grupo-token': token }, cache: 'no-store' });
      if (!r.ok) return;
      const data = await r.json().catch(() => ({}));
      const u = data && data.success && data.user;
      if (!u) return;
      // v4: passa o objeto inteiro — resolverAvatar tenta avatar, foto e
      // fotoPerfil em ordem. Antes, o primeiro truthy de
      // u.avatar||u.foto||u.fotoPerfil podia ser um '/flogo.jpg' e bloquear
      // o fotoPerfil válido (mesmo detalhe do v51AvatarHTML).
      const url = PERFIL.resolverAvatar(u, {}, resolverFotoRelativa);
      if (!url) return;
      gravarAvatarSessao(url);
      if (perfilDados) { perfilDados.avatar = url; renderPerfil(); }
      const renderAuth = v51Fn('v51RenderAuth');
      try { if (renderAuth) renderAuth(); } catch (_) {}
      atualizarChipPerfil();
    } catch (_) { /* foto da conta é opcional */ }
  }

  // Troca de foto (POST /alterar-foto, direto no bot via proxy — o proxy
  // Vercel não tem essa rota e limita o corpo a 120 KB). Reduz a imagem
  // para no máximo 512 px antes de enviar, como foto de perfil não
  // precisa do tamanho original. Em sucesso, atualiza chip + modal +
  // menu sem recarregar; em erro, mostra o motivo e mantém a foto antiga.
  let fotoEnviando = false;
  // v3: HEIC/HEIF (foto de câmera de alguns Samsung) não é decodificado
  // pelo Chrome e o bot o salvaria como .heic — rejeita antes de enviar.
  // Se o navegador não decodificar a imagem, rejeita em vez de enviar o
  // original sem redimensionar (antes, img.onerror resolvia o original).
  function fotoParaBase64(arquivo) {
    return new Promise((resolve, reject) => {
      const tipo = String(arquivo.type || '').toLowerCase();
      const nomeArq = String(arquivo.name || '').toLowerCase();
      if (tipo === 'image/heic' || tipo === 'image/heif' || nomeArq.endsWith('.heic') || nomeArq.endsWith('.heif')) {
        reject(new Error('essa foto está em HEIC — escolha ou converta para JPEG ou PNG'));
        return;
      }
      const leitor = new FileReader();
      leitor.onerror = () => reject(new Error('não consegui ler o arquivo'));
      leitor.onload = () => {
        const original = String(leitor.result || '');
        const img = new Image();
        img.onerror = () => reject(new Error('não consegui ler essa imagem — tente JPEG ou PNG'));
        img.onload = () => {
          try {
            const MAX = 512;
            const escala = Math.min(1, MAX / Math.max(img.width, img.height));
            if (escala >= 1) { resolve(original); return; }
            const canvas = document.createElement('canvas');
            canvas.width = Math.round(img.width * escala);
            canvas.height = Math.round(img.height * escala);
            canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL('image/jpeg', 0.85));
          } catch (_) { reject(new Error('não consegui processar essa imagem — tente JPEG ou PNG')); }
        };
        img.src = original;
      };
      leitor.readAsDataURL(arquivo);
    });
  }
  async function trocarFotoPerfil(arquivo) {
    const status = $('fotoStatus');
    const btn = $('btnTrocarFoto');
    if (!arquivo || fotoEnviando) return;
    if (!arquivo.type || String(arquivo.type).indexOf('image/') !== 0) {
      if (status) status.textContent = 'Escolha um arquivo de imagem.';
      return;
    }
    if (arquivo.size > 10 * 1024 * 1024) {
      if (status) status.textContent = 'A foto precisa ter menos de 10 MB.';
      return;
    }
    const sessao = perfilSessao();
    if (!sessao) { if (status) status.textContent = 'Entre com sua conta Fabi para trocar a foto.'; return; }
    const proxy = v51Fn('v51Proxy');
    if (!proxy) { if (status) status.textContent = 'Não foi possível trocar a foto agora.'; return; }
    fotoEnviando = true;
    if (btn) btn.disabled = true;
    if (status) status.textContent = 'Enviando sua foto…';
    // v3: timeout de 60 s (antes, sem AbortController, a rede móvel podia
    // deixar "Enviando sua foto…" + botão desabilitado para sempre).
    const controller = new AbortController();
    const timerFoto = setTimeout(() => controller.abort(), 60000);
    try {
      const base64 = await fotoParaBase64(arquivo);
      const r = await fetch(proxy('/alterar-foto'), {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal,
        body: JSON.stringify({
          fotoUrl: base64, filename: arquivo.name || 'foto.jpg', timestamp: Date.now(),
          nome: sessao.nome || sessao.id || '', nomeConta: sessao.nome || sessao.id || '',
          contaNumero: perfilNumero()
        })
      });
      const data = await r.json().catch(() => ({}));
      // v3: distingue os erros — 500 do bot (antes do fix v3 o bot salvava
      // a foto e crashava depois, respondendo {success:false, erro}) não é
      // "falha de rede", e sessão expirada pede novo login em vez de texto
      // genérico.
      if (data && data.mensagem === 'Faça login primeiro!') throw new Error('LOGIN_EXPIRADO');
      if (r.status >= 500 || (data && data.success === false && data.erro)) {
        throw new Error('o servidor falhou ao confirmar a troca (erro ' + r.status + ') — se a foto foi salva, ela aparece no próximo login');
      }
      if (!data || !data.sucesso || !data.novaFoto) throw new Error((data && data.mensagem) || 'o servidor não confirmou a troca');
      const nova = resolverFotoRelativa(data.novaFoto) || (String(data.novaFoto).indexOf('https://') === 0 ? String(data.novaFoto) : null);
      if (!nova) throw new Error('o servidor devolveu uma foto inválida');
      gravarAvatarSessao(nova);
      if (perfilDados) perfilDados.avatar = nova;
      // Lote perfil-golds: com perfilDados null (saldo não confirmado),
      // renderPerfil() cairia no convite de login — re-renderiza o
      // estado honesto em vez disso.
      if (perfilDados) renderPerfil();
      else if (perfilNaoConfirmado) renderPerfilNaoConfirmado();
      const renderAuth = v51Fn('v51RenderAuth');
      try { if (renderAuth) renderAuth(); } catch (_) {}
      atualizarChipPerfil();
      if (status) status.textContent = 'Foto atualizada! ✅';
    } catch (e) {
      if (e && e.name === 'AbortError') {
        if (status) status.textContent = 'O envio demorou demais (rede lenta?). Tente de novo — sua foto antiga continua valendo.';
      } else if (e && e.message === 'LOGIN_EXPIRADO') {
        if (status) status.textContent = 'Sua sessão expirou — entre de novo em /login?redirect=/grupos para trocar a foto.';
      } else if (status) status.textContent = 'Não foi possível trocar a foto: ' + (e.message || 'tente novamente.') + ' Sua foto antiga continua valendo.';
    } finally {
      clearTimeout(timerFoto);
      fotoEnviando = false;
      if (btn) btn.disabled = false;
    }
  }
  // Lote topo-perfil: o caminho 1 (/meu-perfil) pode devolver goldsTotal 0
  // + grupos [] quando o @lid não resolve no bot (a falha é cacheada 24 h
  // no servidor) — mas um usuário logado com Golds nunca tem total zero E
  // carteira vazia ao mesmo tempo. Resultado assim é implausível: não dar
  // return nele, e sim cair no fallback (que lê o ledger público). Um total
  // > 0, ou qualquer grupo na carteira, é plausível e aceita o caminho 1.
  // Um usuário novo de verdade (0 Golds, sem grupos) também cai no fallback
  // — que devolve 0 do mesmo jeito, e o caminho 1 é usado então (§ abaixo).
  function caminho1Plausivel(d) {
    if (!d || typeof d !== 'object') return false;
    const total = Number(d.goldsTotal);
    if (Number.isFinite(total) && total > 0) return true;
    if (Array.isArray(d.grupos) && d.grupos.length) return true;
    return false;
  }
  // Lote perfil-golds: decide o que o modal mostra depois da consulta.
  // Função pura (testável sem DOM/rede). O fallback consulta tudo pelo
  // telefone da sessão, mas o ledger é quase todo @lid — o telefone puro
  // devolve 0 mesmo para quem tem Golds. Um fallback 0 + carteira vazia
  // para um usuário logado é, portanto, "saldo não confirmado", não
  // "usuário sem Golds". Não há como distinguir no front um usuário novo
  // de verdade de uma falha de resolução do @lid — por isso o estado
  // honesto vale para TODO logado em fallback zerado (decisão
  // documentada): um usuário novo vê "não confirmado" com retry em vez
  // de "você ainda não tem Golds", e o caminho 1, quando traz saldo
  // plausível, continua mostrando o saldo real.
  // Retorna 'convite' | 'saldo' | 'nao-confirmado'.
  function decidirEstadoPerfil(estado) {
    const e = estado || {};
    if (!e.logado) return 'convite';
    if (e.caminho1Plausivel) return 'saldo';
    if (e.fonte !== 'fallback') return 'saldo';
    const total = Number(e.goldsTotal);
    if (Number.isFinite(total) && total > 0) return 'saldo';
    if (Array.isArray(e.grupos) && e.grupos.length) return 'saldo';
    return 'nao-confirmado';
  }
  async function carregarMeuPerfil() {
    if (!PERFIL) {
      // v4: #perfilNota foi removido (repetia os cartões); o erro vai para
      // o subtítulo do modal, que é visível.
      const sub = $('perfilSub');
      if (sub) sub.textContent = 'O Meu Perfil não carregou (arquivo de apoio indisponível). Recarregue a página.';
      return;
    }
    if (perfilCarregando) return;
    const sessao = perfilSessao();
    if (!sessao) { perfilDados = null; renderPerfilConvite(); return; }
    perfilCarregando = true;
    perfilNaoConfirmado = false;
    const sub = $('perfilSub');
    if (sub) sub.textContent = 'Carregando seu saldo ao vivo…';
    try {
      // 1) Endpoint novo (frente BOT). 404/erro = bot ainda sem o endpoint.
      // Só aceita o caminho 1 se for plausível — ver caminho1Plausivel.
      const token = await perfilToken();
      let caminho1 = null;
      if (token) {
        try {
          const r = await perfilFetch('/meu-perfil', { headers: { Accept: 'application/json', 'x-fabi-grupo-token': token }, cache: 'no-store' });
          if (r.ok && r.data && (r.data.goldsTotal !== undefined || Array.isArray(r.data.grupos))) caminho1 = r.data;
        } catch (_) { /* cai para o fallback */ }
      }
      if (caminho1 && caminho1Plausivel(caminho1)) {
        perfilDados = PERFIL.normalizarPerfil(caminho1, sessao, resolverFotoRelativa);
        perfilFonte = 'meu-perfil';
        perfilNaoConfirmado = false;
        perfilGruposExpandido = false;
        renderPerfil();
        atualizarFotoDaConta();
        return;
      }
      // 2) Fallback com endpoints públicos existentes.
      const numero = perfilNumero();
      let total = null;
      try {
        const r = await perfilFetch('/golds/wallet/' + encodeURIComponent(numero), { headers: { Accept: 'application/json' }, cache: 'no-store' });
        if (r.ok) total = PERFIL.extrairTotalWallet(r.data);
      } catch (_) {}
      const grupos = await carregarSaldosPorGrupo(numero);
      if (total === null) total = grupos.reduce((a, g) => a + (Number(g.golds) || 0), 0);
      let posDia = PERFIL.posicaoTop10PorNome(sessao.nome || sessao.id || '', (window.__fabiTopPessoas && window.__fabiTopPessoas.pessoas) || null);
      if (posDia === null && !(window.__fabiTopPessoas && window.__fabiTopPessoas.pessoas)) {
        await carregarTopPessoas();
        posDia = PERFIL.posicaoTop10PorNome(sessao.nome || sessao.id || '', (window.__fabiTopPessoas && window.__fabiTopPessoas.pessoas) || null);
      }
      // Lote perfil-golds: fallback 0 + carteira vazia para logado NÃO é
      // "sem Golds" — é saldo não confirmado (o fallback por telefone não
      // enxerga o ledger @lid). Isso vale também quando o caminho 1 veio
      // zerado: um 0 do caminho 1 é indistinguível de falha de resolução
      // do @lid no bot, então a antiga regra do zero (renderizar o
      // caminho 1 zerado como "usuário novo de verdade") foi removida —
      // o estado honesto com retry a substitui. Custo documentado: um
      // usuário novo de verdade também vê "não confirmado" em vez de
      // "você ainda não tem Golds", porque o front não distingue os dois
      // casos — e o caminho 1 com 0+[] continua implausível para o
      // caminho1Plausivel, então o retry não muda isso sozinho. O saldo
      // real (inclusive o 0 de usuário novo) só volta a aparecer quando
      // o bot resolver o @lid e o caminho 1 passar a responder valores
      // confiáveis; até lá, não afirmar um 0 falso é o comportamento
      // correto.
      if (decidirEstadoPerfil({ logado: true, caminho1Plausivel: false, fonte: 'fallback', goldsTotal: total, grupos }) === 'nao-confirmado') {
        perfilDados = null;
        perfilFonte = 'fallback';
        perfilNaoConfirmado = true;
        perfilGruposExpandido = false;
        renderPerfilNaoConfirmado();
        atualizarFotoDaConta();
        return;
      }
      perfilDados = PERFIL.normalizarPerfil({
        nome: sessao.nome || sessao.id, numero, avatar: sessao.avatar || sessao.foto || sessao.fotoPerfil,
        goldsTotal: total, grupos, posicaoDia: posDia, posicaoGeral: null
      }, sessao, resolverFotoRelativa);
      perfilFonte = 'fallback';
      perfilNaoConfirmado = false;
      perfilGruposExpandido = false;
      renderPerfil();
      atualizarFotoDaConta();
    } catch (_) {
      const sub = $('perfilSub');
      if (sub) sub.textContent = 'Não foi possível carregar seu perfil agora. Toque em Atualizar para tentar de novo.';
    } finally { perfilCarregando = false; }
  }

  /* ----- Comprar Golds (PIX, R$ 1 = 1.000.000 Golds) ----- */
  async function carregarDestinosCompra(numero) {
    if (destinosCompraCache) return destinosCompraCache;
    let lista = [];
    try {
      const r = await perfilFetch('/grupos-usuario-comprar/' + encodeURIComponent(numero), { headers: { Accept: 'application/json' }, cache: 'no-store' });
      if (r.ok && Array.isArray(r.data.grupos)) lista = r.data.grupos.map((g) => ({ grupoId: String(g.grupoId || g.grupo || ''), nome: String(g.nome || '').trim() || null }));
    } catch (_) {}
    if (!lista.length && Array.isArray(perfilDados?.grupos)) lista = perfilDados.grupos.map((g) => ({ grupoId: g.grupoId, nome: g.nome }));
    destinosCompraCache = lista.filter((g) => g.grupoId);
    return destinosCompraCache;
  }
  function renderPacotes() {
    const box = $('comprarPacotes');
    if (!box || !PERFIL) return;
    box.replaceChildren();
    for (const p of PERFIL.pacotes()) {
      const b = el('button', 'fg53-pacote');
      b.type = 'button';
      b.dataset.milhoes = String(p.milhoes);
      b.append(el('strong', '', niceInt(p.golds) + ' Golds'), el('span', '', 'R$ ' + p.precoReais.toFixed(2).replace('.', ',')));
      b.addEventListener('click', () => comprarPacote(p.milhoes, b));
      box.append(b);
    }
  }
  async function abrirComprar() {
    if (!perfilSessao()) { location.href = '/login?redirect=/grupos'; return; }
    fecharModalPerfil();
    const numero = perfilNumero();
    const sel = $('comprarGrupo');
    if (sel) {
      sel.replaceChildren(el('option', '', 'Carregando seus grupos…'));
      const destinos = await carregarDestinosCompra(numero);
      sel.replaceChildren();
      if (!destinos.length) sel.append(el('option', '', 'Não foi possível listar seus grupos'));
      for (const d of destinos) {
        const o = document.createElement('option');
        o.value = d.grupoId;
        o.textContent = (d.nome || ('Grupo ' + d.grupoId.split('@')[0]));
        sel.append(o);
      }
      sel.disabled = !destinos.length;
    }
    const pix = $('comprarPix');
    if (pix) pix.hidden = true;
    renderPacotes();
    abrirGoldsModal('modalComprar');
  }
  async function comprarPacote(milhoes, botao) {
    const numero = perfilNumero();
    const grupoId = $('comprarGrupo')?.value || '';
    if (!grupoId) { const n = $('comprarNota'); if (n) n.textContent = 'Escolha o grupo que vai receber os Golds antes de comprar.'; return; }
    document.querySelectorAll('#comprarPacotes .fg53-pacote').forEach((b) => b.classList.remove('is-selecionado'));
    botao?.classList.add('is-selecionado');
    const nota = $('comprarNota');
    if (nota) nota.textContent = 'Gerando o PIX…';
    try {
      const r = await perfilFetch('/comprar-golds-site', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, cache: 'no-store',
        body: JSON.stringify({ amount: milhoes * 1000000, userId: numero, grupoId, phoneNumber: numero })
      });
      if (!r.ok || !r.data || r.data.success === false) throw new Error((r.data && (r.data.error || r.data.message)) || ('HTTP ' + r.status));
      compraTxId = String(r.data.transactionId || '');
      const pix = $('comprarPix');
      if (pix) pix.hidden = false;
      const info = $('comprarPixInfo');
      if (info) info.textContent = 'Pacote ' + niceInt(r.data.amount || milhoes * 1000000) + ' Golds · R$ ' + Number(r.data.price || milhoes).toFixed(2).replace('.', ',');
      const qr = $('comprarQr');
      const qrCode = String(r.data.qrCode || '');
      if (qr) {
        if (/^data:image\//i.test(qrCode) || /^https?:\/\//i.test(qrCode)) { qr.src = qrCode; qr.hidden = false; }
        else qr.hidden = true;
      }
      const copia = $('comprarCopiaCola');
      if (copia) copia.value = String(r.data.copyPaste || '');
      const st = $('comprarStatus');
      if (st) st.textContent = 'Aguardando pagamento… (o PIX expira em 10 minutos)';
      if (nota) nota.textContent = 'Pague o PIX acima. Assim que o pagamento for aprovado, os Golds caem no grupo escolhido.';
      pararPollCompra();
      compraPollTimer = setInterval(verificarCompra, 8000);
      setTimeout(verificarCompra, 2000);
    } catch (e) {
      if (nota) nota.textContent = 'Não foi possível gerar o PIX: ' + (e.message || 'tente novamente.');
    }
  }
  function pararPollCompra() {
    if (compraPollTimer) { clearInterval(compraPollTimer); compraPollTimer = null; }
  }
  async function verificarCompra(manual) {
    if (!compraTxId) return;
    const st = $('comprarStatus');
    try {
      const r = await perfilFetch('/verificar-pagamento/' + encodeURIComponent(compraTxId), { headers: { Accept: 'application/json' }, cache: 'no-store' });
      const status = String((r.data && (r.data.status || r.data.state)) || '').toLowerCase();
      if (r.ok && (status === 'approved' || status === 'aprovado' || status === 'paid' || r.data?.approved === true)) {
        pararPollCompra();
        if (st) st.textContent = '✅ Pagamento aprovado! Golds creditados no grupo.';
        destinosCompraCache = null;
        await carregarMeuPerfil();
      } else if (status === 'expired' || status === 'cancelled' || status === 'rejected' || status === 'expirado' || status === 'cancelado') {
        pararPollCompra();
        if (st) st.textContent = 'Este PIX expirou ou foi cancelado. Gere um novo pacote.';
      } else if (manual && st) {
        st.textContent = 'Ainda aguardando pagamento… tente de novo em alguns segundos.';
      }
    } catch (_) {
      if (manual && st) st.textContent = 'Não foi possível verificar agora. Tente de novo.';
    }
  }

  /* ----- Login do jogo (/rg) — só dentro dos modais, só em memória ----- */
  // O golds.html antigo guardava usuário+senha em localStorage (fabi_ge_v6)
  // e tentava SSO com campos de fabi_session — que não tem senha. Aqui o
  // login do jogo é pedido só dentro do modal do Tigrinho/Transferir e a
  // senha vive apenas na variável credsJogo desta página (some ao recarregar).
  function renderLoginJogo(slotId, aoEntrar) {
    const slot = $(slotId);
    if (!slot) return;
    slot.replaceChildren();
    const form = el('div', 'fg53-golds-login');
    form.append(el('p', 'fg53-golds-lead', 'Entre com a conta do jogo (/rg do WhatsApp) para usar Golds. É a mesma conta que você usa no grupo da Fabi.'));
    const u = document.createElement('input');
    u.className = 'fg53-golds-input'; u.placeholder = 'Usuário (nome ou número do /rg)'; u.autocomplete = 'username';
    u.id = slotId + '-usuario';
    const p = document.createElement('input');
    p.className = 'fg53-golds-input'; p.type = 'password'; p.placeholder = 'Senha do /rg'; p.autocomplete = 'current-password';
    p.id = slotId + '-senha'; p.style.marginTop = '8px';
    const btn = el('button', 'fg53-golds-btn', 'Entrar no jogo');
    btn.type = 'button'; btn.style.marginTop = '10px';
    const msg = el('p', 'fg53-golds-nota', 'Primeira vez? No grupo da Fabi, use /rg para criar a conta.');
    msg.id = slotId + '-msg';
    btn.addEventListener('click', async () => {
      const username = u.value.trim();
      const password = p.value;
      if (!username || !password) { msg.textContent = 'Informe usuário e senha do /rg.'; return; }
      btn.disabled = true;
      msg.textContent = 'Verificando…';
      try {
        const grupo = (perfilDados?.grupos?.[0]?.grupoId) || '';
        const r = await perfilFetch('/game/me', {
          method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, cache: 'no-store',
          body: JSON.stringify({ username, password, grupo })
        });
        if (!r.ok || !r.data || r.data.success === false) throw new Error((r.data && (r.data.message || r.data.error)) || ('HTTP ' + r.status));
        credsJogo = { username, password };
        slot.replaceChildren();
        if (typeof aoEntrar === 'function') await aoEntrar();
      } catch (e) {
        msg.textContent = 'Não foi possível entrar: ' + (e.message || 'conta não encontrada. Use /rg no grupo da Fabi.');
      } finally { btn.disabled = false; }
    });
    form.append(u, p, btn, msg);
    slot.append(form);
  }
  async function chamarJogo(path, body) {
    if (!credsJogo) return null;
    const r = await perfilFetch(path, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, cache: 'no-store',
      body: JSON.stringify({ username: credsJogo.username, password: credsJogo.password, ...(body || {}) })
    });
    if (!r.ok || !r.data || r.data.success === false) {
      throw new Error((r.data && (r.data.message || r.data.error)) || ('HTTP ' + r.status));
    }
    return r.data;
  }

  /* ----- Transferir Golds ----- */
  function preencherSelectsTransferencia() {
    const grupos = perfilDados?.grupos || [];
    for (const id of ['trFrom', 'trTo']) {
      const sel = $(id);
      if (!sel) continue;
      sel.replaceChildren();
      for (const g of grupos) {
        const o = document.createElement('option');
        o.value = g.grupoId;
        o.textContent = (g.nome || ('Grupo ' + String(g.grupoId).split('@')[0])) + ' · 💎 ' + niceInt(g.golds);
        sel.append(o);
      }
    }
    const from = $('trFrom'), to = $('trTo');
    if (from && to && grupos.length > 1) to.value = grupos[1].grupoId;
  }
  async function abrirTransferir() {
    if (!perfilSessao()) { location.href = '/login?redirect=/grupos'; return; }
    fecharModalPerfil();
    if (!perfilDados) await carregarMeuPerfil();
    const form = $('transferirForm');
    if (credsJogo) {
      $('transferirLoginSlot')?.replaceChildren();
      if (form) form.hidden = false;
      preencherSelectsTransferencia();
      atualizarPreviewTransferencia();
    } else {
      if (form) form.hidden = true;
      renderLoginJogo('transferirLoginSlot', () => {
        if (form) form.hidden = false;
        preencherSelectsTransferencia();
        atualizarPreviewTransferencia();
      });
    }
    abrirGoldsModal('modalTransferir');
  }
  async function atualizarPreviewTransferencia() {
    const elPrev = $('trPreview');
    if (!elPrev || !PERFIL) return;
    const from = $('trFrom')?.value || '';
    const to = $('trTo')?.value || '';
    const amount = Math.floor(Number($('trAmount')?.value) || 0);
    const erro = PERFIL.validarTransferencia({ from, to, amount, saldoOrigem: (perfilDados?.grupos || []).find((g) => g.grupoId === from)?.golds });
    if (erro) { elPrev.innerHTML = ''; elPrev.textContent = erro + ' Taxa 8% sai do valor · mín. 200 Golds.'; return; }
    try {
      const d = await chamarJogo('/game/transfer/preview', { from, to, amount });
      if (!d) return;
      elPrev.innerHTML = '';
      elPrev.append(
        document.createTextNode('Saldo origem: '),
        el('b', '', niceInt(d.saldoOrigem)), document.createTextNode(' · Envia '),
        el('b', '', niceInt(d.bruto)), document.createTextNode(' · Taxa '),
        el('b', '', niceInt(d.taxa) + ' (' + (d.feePct ?? 8) + '%)'), document.createTextNode(' · Destino recebe '),
        el('b', '', niceInt(d.liquido)),
        document.createTextNode(d.cooldownSec ? ' · aguarde ' + d.cooldownSec + 's' : ' · sem limite diário informado')
      );
    } catch (_) {
      const prev = PERFIL.previaTransferencia(amount);
      elPrev.innerHTML = '';
      elPrev.append(
        document.createTextNode('Prévia estimada (servidor indisponível): Envia '),
        el('b', '', niceInt(prev.bruto)), document.createTextNode(' · Taxa '),
        el('b', '', niceInt(prev.taxa) + ' (8%)'), document.createTextNode(' · Destino recebe '),
        el('b', '', niceInt(prev.liquido)), document.createTextNode('. O valor final é confirmado pelo servidor.')
      );
    }
  }
  async function executarTransferencia() {
    const btn = $('btnTransfer');
    if (!btn || !PERFIL) return;
    const from = $('trFrom')?.value || '';
    const to = $('trTo')?.value || '';
    const amount = Math.floor(Number($('trAmount')?.value) || 0);
    const erro = PERFIL.validarTransferencia({ from, to, amount, saldoOrigem: (perfilDados?.grupos || []).find((g) => g.grupoId === from)?.golds });
    if (erro) { const elPrev = $('trPreview'); if (elPrev) elPrev.textContent = erro; return; }
    if (btn.dataset.confirmar !== '1') {
      btn.dataset.confirmar = '1';
      btn.textContent = 'Confirmar envio de ' + niceInt(amount) + ' Golds?';
      btn.classList.add('perigo');
      setTimeout(() => { delete btn.dataset.confirmar; btn.textContent = 'Transferir'; btn.classList.remove('perigo'); }, 8000);
      return;
    }
    delete btn.dataset.confirmar;
    btn.textContent = 'Transferir';
    btn.classList.remove('perigo');
    btn.disabled = true;
    try {
      const d = await chamarJogo('/game/transfer', { from, to, amount });
      const elPrev = $('trPreview');
      if (elPrev) elPrev.textContent = '✨ +' + niceInt(d.liquido) + ' no destino (taxa ' + niceInt(d.taxa) + ').';
      const input = $('trAmount');
      if (input) input.value = '';
      await carregarMeuPerfil();
      preencherSelectsTransferencia();
    } catch (e) {
      const elPrev = $('trPreview');
      if (elPrev) elPrev.textContent = 'Remessa recusada: ' + (e.message || 'tente novamente.');
    } finally { btn.disabled = false; }
  }

  /* ----- Tigrinho ----- */
  function saldoGrupoJogo(grupoId) {
    const g = (perfilDados?.grupos || []).find((x) => x.grupoId === grupoId);
    return g ? Number(g.golds) || 0 : 0;
  }
  async function abrirTigrinho() {
    if (!perfilSessao()) { location.href = '/login?redirect=/grupos'; return; }
    fecharModalPerfil();
    if (!perfilDados) await carregarMeuPerfil();
    const jogo = $('tigrinhoJogo');
    if (credsJogo) {
      $('tigrinhoLoginSlot')?.replaceChildren();
      if (jogo) jogo.hidden = false;
      preencherGrupoTigrinho();
    } else {
      if (jogo) jogo.hidden = true;
      renderLoginJogo('tigrinhoLoginSlot', () => {
        if (jogo) jogo.hidden = false;
        preencherGrupoTigrinho();
      });
    }
    abrirGoldsModal('modalTigrinho');
  }
  function preencherGrupoTigrinho() {
    const sel = $('tigrinhoGrupo');
    if (!sel) return;
    sel.replaceChildren();
    for (const g of perfilDados?.grupos || []) {
      const o = document.createElement('option');
      o.value = g.grupoId;
      o.textContent = (g.nome || ('Grupo ' + String(g.grupoId).split('@')[0])) + ' · 💎 ' + niceInt(g.golds);
      sel.append(o);
    }
    atualizarSaldoTigrinho();
  }
  function atualizarSaldoTigrinho() {
    const saldo = $('tigrinhoSaldo');
    if (saldo) saldo.textContent = '💎 ' + niceInt(saldoGrupoJogo($('tigrinhoGrupo')?.value || ''));
  }
  async function girarTigrinho() {
    const btn = $('btnGirar');
    if (!btn || !PERFIL) return;
    const grupo = $('tigrinhoGrupo')?.value || '';
    if (!grupo) return;
    const saldo = saldoGrupoJogo(grupo);
    const bet = PERFIL.clampBet($('tigrinhoBet')?.value, saldo);
    const input = $('tigrinhoBet');
    if (input) input.value = String(bet);
    if (saldo < bet) { const log = $('tigrinhoLog'); if (log) log.textContent = 'Saldo insuficiente neste grupo.'; return; }
    btn.disabled = true;
    const celulas = Array.from(document.querySelectorAll('#tigerGrid .fg53-tiger-celula'));
    const simbolos = PERFIL.TIGRINHO_SIMBOLOS;
    const anim = setInterval(() => { for (const c of celulas) c.textContent = simbolos[Math.floor(Math.random() * simbolos.length)]; }, 80);
    try {
      const d = await chamarJogo('/game/tigrinho', { grupo, bet });
      clearInterval(anim);
      if (!d) return;
      if (Array.isArray(d.reels) && d.reels.length === 3) {
        let i = 0;
        for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) if (celulas[i]) celulas[i++].textContent = d.reels[r][c];
      }
      const log = $('tigrinhoLog');
      const net = Number(d.delta || 0);
      if (log) {
        if (d.jackpot && net > 0) log.textContent = '🎉 JACKPOT · prêmio ' + niceInt(d.ganho) + ' · lucro +' + niceInt(net);
        else if (net > 0) log.textContent = 'Prêmio ' + niceInt(d.ganho) + ' · lucro líquido +' + niceInt(net);
        else if (net === 0) log.textContent = 'Empate · saldo não mudou';
        else log.textContent = 'Prejuízo -' + niceInt(Math.abs(net));
      }
      if (typeof d.golds === 'number') {
        const g = (perfilDados?.grupos || []).find((x) => x.grupoId === grupo);
        if (g) {
          perfilDados.goldsTotal = perfilDados.goldsTotal - Number(g.golds) + d.golds;
          g.golds = d.golds;
          renderPerfil();
          preencherGrupoTigrinho();
        } else await carregarMeuPerfil();
      }
    } catch (e) {
      clearInterval(anim);
      const log = $('tigrinhoLog');
      if (log) log.textContent = 'Não foi possível girar: ' + (e.message || 'tente novamente.');
    } finally { btn.disabled = false; }
  }
  function initMeuPerfil() {
    if (!$('perfilCard') || !PERFIL) { renderPerfilConvite(); return; }
    // Chip do cabeçalho abre o modal do perfil. O v51 já liga o clique
    // do chip ao menu da conta; por isso o desvio é feito em captura no
    // documento, antes do listener do v51: clique no avatar/nome/Golds
    // abre o modal; só o caret (▼) continua abrindo o menu. Teclado
    // (Enter/Espaço com o chip focado) segue a mesma regra.
    const chipEhAlvo = (ev) => {
      const chip = $('userChip');
      if (!chip || chip.hidden) return null;
      const t = ev.target;
      return t && typeof t.closest === 'function' ? t.closest('#userChip') : null;
    };
    document.addEventListener('click', (ev) => {
      if (!chipEhAlvo(ev)) return;
      const t = ev.target;
      if (t && typeof t.closest === 'function' && t.closest('.user-chip-caret')) return;
      ev.stopPropagation();
      ev.preventDefault();
      const fecharMenu = v51Fn('v51CloseUserMenu');
      try { if (fecharMenu) fecharMenu(); } catch (_) {}
      abrirModalPerfil();
    }, true);
    document.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Enter' && ev.key !== ' ') return;
      if (!chipEhAlvo(ev)) return;
      ev.stopPropagation();
      ev.preventDefault();
      abrirModalPerfil();
    }, true);
    document.querySelectorAll('[data-fechar-perfil]').forEach((n) => n.addEventListener('click', fecharModalPerfil));
    $('umPerfil')?.addEventListener('click', () => {
      const fecharMenu = v51Fn('v51CloseUserMenu');
      try { if (fecharMenu) fecharMenu(); } catch (_) {}
      abrirModalPerfil();
    });
    $('btnTrocarFoto')?.addEventListener('click', () => $('fotoPerfilInput')?.click());
    $('fotoPerfilInput')?.addEventListener('change', (ev) => {
      const input = ev.target;
      const arquivo = input && input.files ? input.files[0] : null;
      if (arquivo) trocarFotoPerfil(arquivo);
      if (input) input.value = '';
    });
    $('btnAbrirComprar')?.addEventListener('click', abrirComprar);
    $('btnAbrirTransferir')?.addEventListener('click', abrirTransferir);
    $('btnAbrirTigrinho')?.addEventListener('click', abrirTigrinho);
    $('btnAtualizarPerfil')?.addEventListener('click', () => { destinosCompraCache = null; carregarMeuPerfil(); });
    document.querySelectorAll('[data-fechar-comprar]').forEach((n) => n.addEventListener('click', () => fecharGoldsModal('modalComprar')));
    document.querySelectorAll('[data-fechar-transferir]').forEach((n) => n.addEventListener('click', () => fecharGoldsModal('modalTransferir')));
    document.querySelectorAll('[data-fechar-tigrinho]').forEach((n) => n.addEventListener('click', () => fecharGoldsModal('modalTigrinho')));
    $('comprarCopiar')?.addEventListener('click', async () => {
      const v = $('comprarCopiaCola')?.value || '';
      try { await navigator.clipboard.writeText(v); const s = $('comprarStatus'); if (s) s.textContent = 'Código PIX copiado.'; }
      catch (_) { $('comprarCopiaCola')?.select(); }
    });
    $('comprarVerificar')?.addEventListener('click', () => verificarCompra(true));
    $('comprarGrupo')?.addEventListener('change', () => { const p = $('comprarPix'); if (p) p.hidden = true; });
    const debouncedPreview = debounce(() => atualizarPreviewTransferencia(), 400);
    ['trFrom', 'trTo'].forEach((id) => $(id)?.addEventListener('change', () => atualizarPreviewTransferencia()));
    $('trAmount')?.addEventListener('input', debouncedPreview);
    $('btnTrMax')?.addEventListener('click', async () => {
      const from = $('trFrom')?.value || '';
      const to = $('trTo')?.value || '';
      if (!from) return;
      try {
        const d = await chamarJogo('/game/transfer/preview', { from, to: to || from, amount: 0 });
        const saldo = Number(d?.saldoOrigem) || 0;
        if (saldo < 200) { const elPrev = $('trPreview'); if (elPrev) elPrev.textContent = 'Saldo de origem abaixo do mínimo (200).'; return; }
        const input = $('trAmount');
        if (input) input.value = String(saldo);
        atualizarPreviewTransferencia();
      } catch (_) { /* mantém o valor atual */ }
    });
    $('btnTransfer')?.addEventListener('click', executarTransferencia);
    $('tigrinhoGrupo')?.addEventListener('change', atualizarSaldoTigrinho);
    document.querySelectorAll('#modalTigrinho [data-aposta]').forEach((b) => b.addEventListener('click', () => {
      const input = $('tigrinhoBet');
      if (!input) return;
      const v = b.dataset.aposta;
      if (v === 'ALL') input.value = String(saldoGrupoJogo($('tigrinhoGrupo')?.value || ''));
      else input.value = String(Number(v) || 100);
    }));
    $('btnGirar')?.addEventListener('click', girarTigrinho);
    $('btnSairJogo')?.addEventListener('click', () => {
      credsJogo = null;
      const jogo = $('tigrinhoJogo');
      if (jogo) jogo.hidden = true;
      renderLoginJogo('tigrinhoLoginSlot', () => {
        if (jogo) jogo.hidden = false;
        preencherGrupoTigrinho();
      });
    });
    document.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Escape') return;
      const perfil = $('modalPerfil');
      if (perfil && !perfil.hidden) { fecharModalPerfil(); return; }
      for (const id of ['modalComprar', 'modalTransferir', 'modalTigrinho']) {
        const m = $(id);
        if (m && !m.hidden) { fecharGoldsModal(id); return; }
      }
    });
    // Reage a login/logout feitos em outra aba (o v51 já escuta 'storage').
    window.addEventListener('storage', (e) => {
      if (e.key === 'fabi_session' || e.key === 'neconecta_user_session') { destinosCompraCache = null; carregarMeuPerfil(); }
    });
    carregarMeuPerfil();
  }

  function init() {
    bindDirectory(); bindPreview();
    // Estado ativo do menu inferior (mesmo padrão do v51: aria-current).
    const navAtivo = (id) => { for (const b of document.querySelectorAll('.fabi-bottom-nav__item')) { if (b.id === id) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); } };
    // Lote v5: o carrossel saiu do topo, mas os dados do Top 10 continuam
    // sendo carregados na abertura e a cada 60 s — o modal Top 10 (aba
    // Pessoas) e a posição no perfil usam os mesmos dados. Antes, o fetch
    // inicial era disparado por renderCarrosselPessoas(); sem o trilho no
    // DOM ela retornaria cedo e o fetch nunca aconteceria até abrir o modal.
    setInterval(carregarTopPessoas, 60000);
    carregarTopPessoas();
    initMeuPerfil();
    const trilho = $('carrosselPessoas');
    if (trilho) {
      trilho.addEventListener('scroll', atualizarCarrosselProgresso);
      let arrastando = false, inicioX = 0, inicioScroll = 0, arrastou = false;
      trilho.addEventListener('pointerdown', (ev) => { arrastando = true; arrastou = false; inicioX = ev.clientX || 0; inicioScroll = trilho.scrollLeft || 0; trilho.classList.add('pressionado'); });
      trilho.addEventListener('pointermove', (ev) => { if (!arrastando) return; const dx = (ev.clientX || 0) - inicioX; if (Math.abs(dx) > 8) arrastou = true; trilho.scrollLeft = inicioScroll - dx; });
      const soltar = () => { if (!arrastando) return; arrastando = false; trilho.classList.remove('pressionado'); atualizarCarrosselProgresso(); };
      trilho.addEventListener('pointerup', soltar);
      trilho.addEventListener('pointerleave', soltar);
      // Clicar no card abre o detalhe da pessoa — mas não depois de arrastar.
      trilho.addEventListener('click', (ev) => {
        if (arrastou) return;
        const t = ev.target;
        const card = t && typeof t.closest === 'function' ? t.closest('.fg53-pessoa-card') : null;
        if (!card || !card.dataset || card.dataset.pessoaIdx === undefined) return;
        const dados = window.__fabiTopPessoas;
        const p = dados && Array.isArray(dados.pessoas) ? dados.pessoas[Number(card.dataset.pessoaIdx)] : null;
        if (p) abrirModalPessoa(p);
      });
      trilho.addEventListener('keydown', (ev) => {
        if (ev.key === 'ArrowRight') { rolarCarrossel(1); ev.preventDefault(); }
        if (ev.key === 'ArrowLeft') { rolarCarrossel(-1); ev.preventDefault(); }
      });
    }
    const ant = $('carrosselPessoasAnt'), prox = $('carrosselPessoasProx');
    if (ant) ant.addEventListener('click', () => rolarCarrossel(-1));
    if (prox) prox.addEventListener('click', () => rolarCarrossel(1));
    const btnCompleto = $('btnTop10Pessoas');
    if (btnCompleto) btnCompleto.addEventListener('click', () => { abrirModalTop10(); trocarAbaTop10('pessoas'); });
    // Lote v5: menu inferior — Rank abre o modal Top 10 (3 abas) e Perfil
    // abre o modal do perfil (para anônimos, o modal mostra o convite de
    // login). O botão do carrossel acima não existe mais; estas são as
    // novas entradas do Top 10 e do perfil.
    // Lote topo-perfil: Rank abre direto na aba Pessoas — é o Top 10 que o
    // Gabriel (e quem toca em Rank) quer ver; grupos continuam nas outras
    // abas, a um toque.
    const navRank = $('navRank');
    if (navRank) navRank.addEventListener('click', () => { navAtivo('navRank'); abrirModalTop10(); trocarAbaTop10('pessoas'); });
    const navPerfil = $('navPerfil');
    if (navPerfil) navPerfil.addEventListener('click', () => { navAtivo('navPerfil'); abrirModalPerfil(); });
    // Modal Top 10 do dia.
    const abaA = $('abaTop10Ativos'), abaG = $('abaTop10Golds'), abaP = $('abaTop10Pessoas');
    if (abaA) abaA.addEventListener('click', () => trocarAbaTop10('ativos'));
    if (abaG) abaG.addEventListener('click', () => trocarAbaTop10('golds'));
    if (abaP) abaP.addEventListener('click', () => trocarAbaTop10('pessoas'));
    document.querySelectorAll('[data-fechar-top10]').forEach(n => n.addEventListener('click', fecharModalTop10));
    // Clicar na linha de pessoa do Top 10 abre o detalhe (na aba de grupos, não).
    const listaTop10 = $('listaTop10');
    if (listaTop10) listaTop10.addEventListener('click', (ev) => {
      if (abaTop10Atual !== 'pessoas') return;
      if (ev.target && ev.target.closest && ev.target.closest('a,button')) return;
      const t = ev.target;
      const li = t && typeof t.closest === 'function' ? t.closest('.fg53-top10-linha') : null;
      if (!li || !li.dataset || li.dataset.pessoaIdx === undefined) return;
      const dados = window.__fabiTopPessoas;
      const p = dados && Array.isArray(dados.pessoas) ? dados.pessoas[Number(li.dataset.pessoaIdx)] : null;
      if (p) abrirModalPessoa(p);
    });
    document.querySelectorAll('[data-fechar-pessoa]').forEach(n => n.addEventListener('click', fecharModalPessoa));
    document.addEventListener('keydown', (ev) => {
      const pessoa = $('modalPessoa');
      if (ev.key === 'Escape' && pessoa && !pessoa.hidden) { fecharModalPessoa(); return; }
      if (ev.key === 'Escape') fecharModalTop10();
      const modal = $('modalTop10');
      if (modal && !modal.hidden && (!pessoa || pessoa.hidden) && (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight')) {
        const ordem = ['ativos', 'golds', 'pessoas'];
        const i = ordem.indexOf(abaTop10Atual);
        const prox = ordem[(i + (ev.key === 'ArrowRight' ? 1 : ordem.length - 1)) % ordem.length];
        trocarAbaTop10(prox);
      }
    });
    const start = () => {
      const groups = window.FabiGruposPublic?.groups;
      if (Array.isArray(groups) && groups.length) { updateHero(groups); }
      else setTimeout(start, 160);
    };
    start();
    // O V51 carrega os grupos de forma assíncrona; observa a contagem para atualizar os módulos.
    const total = $('totalGroups');
    if (total && 'MutationObserver' in window) {
      let last = '';
      new MutationObserver(() => {
        const value = total.textContent;
        if (value !== last && value && value !== '—') { last = value; const groups = window.FabiGruposPublic?.groups; if (Array.isArray(groups)) { updateHero(groups); } }
      }).observe(total, { childList: true, characterData: true, subtree: true });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
