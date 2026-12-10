/* Fabi Grupos V53 — diretório + prévia automática da Fabi. */
'use strict';
(() => {
  const API = '/api/fabi-grupos';
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const node = document.createElement(tag); if (cls) node.className = cls; if (text !== undefined) node.textContent = String(text); return node; };
  const safeUrl = (url) => { try { const u = new URL(String(url || '').trim()); return u.protocol === 'https:' ? u.href : null; } catch { return null; } };
  const niceInt = (n) => Number(n || 0).toLocaleString('pt-BR');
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
      const media=el('div','fg53-hero-featured-media');const url=safeUrl(g.photo);
      if(url){const img=document.createElement('img');img.src=url;img.alt='';img.loading='lazy';img.onerror=()=>img.remove();media.append(img)}
      const isRich = g.freeHighlight === 'Mais rico';
      media.append(el('span','fg53-hero-featured-symbol',isRich?'★':'⚡'));
      const copy=el('div','fg53-hero-featured-copy');copy.append(el('span','fg53-hero-featured-kind',isRich?'MAIS RICO':'MAIS ATIVO HOJE'),el('strong','',g.name||'Comunidade'));
      const line=el('div','fg53-hero-featured-line');line.append(el('span','',g.members>0?'👥 '+niceInt(g.members):'👥 Comunidade'),el('span','','👁 '+niceInt(g.views||g.clicks||0)));copy.append(line);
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
      const photo=el('div','fg53-featured-photo');const url=safeUrl(g.photo);
      if(url){const img=document.createElement('img');img.src=url;img.alt='';img.loading='lazy';img.onerror=()=>img.remove();photo.append(img)}
      const isRich = g.freeHighlight === 'Mais rico';
      photo.append(el('span','fg53-featured-star',isRich?'★':'⚡'));
      const copy=el('div','fg53-featured-copy');copy.append(el('span','fg53-featured-label',isRich?'★ MAIS RICO':'⚡ MAIS ATIVO HOJE'),el('h3','',g.name||'Comunidade'));
      const meta=el('div','fg53-featured-meta');meta.append(el('span','',g.members>0?'👥 '+niceInt(g.members)+' membros':'👥 Comunidade ativa'),el('span','','👁 '+niceInt(g.views||g.clicks||0)));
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
      const card=el('article','fg53-recent-card');const media=el('div','fg53-recent-photo');const url=safeUrl(g.photo);
      if(url){const img=document.createElement('img');img.src=url;img.alt='';img.loading='lazy';img.onerror=()=>img.remove();media.append(img)}
      const copy=el('div','fg53-recent-copy');copy.append(el('span','fg53-recent-tag','NOVO NO CATÁLOGO'),el('h3','',g.name||'Comunidade'));
      const meta=el('div','fg53-recent-meta');meta.append(el('span','',g.members>0?'👥 '+niceInt(g.members):'👥 Comunidade'),el('span','','👁 '+niceInt(g.views||g.clicks||0)));copy.append(meta);
      card.append(media,copy);card.addEventListener('click',()=>openFeatured(g));root.append(card);
    });
  }
  function renderTrending() {
    const root = $('fg53Trending'); if (!root) return;
    const pair=featuredPair();
    const freeBump=g=>Date.parse(g.freeBumpUntil||0)>Date.now()?Date.parse(g.freeBumpAt||0):0;
    const sorted = [...publicGroups].filter(g=>!pair.some(x=>String(x.id)===String(g.id))).sort((a,b) => Number(Boolean(b.boostUntil))-Number(Boolean(a.boostUntil)) || Number(freeBump(b)>0)-Number(freeBump(a)>0) || freeBump(b)-freeBump(a) || Number(b.members||0)-Number(a.members||0) || Date.parse(b.updatedAt||0)-Date.parse(a.updatedAt||0)).slice(0, 8);
    root.replaceChildren();
    if (!sorted.length) { root.append(el('div','fg53-trend-card','Mais comunidades chegando em breve.')); return; }
    sorted.forEach((g,index) => {
      const card = el('article', 'fg53-trend-card'); const cover = el('div', 'fg53-trend-cover'); const photo = safeUrl(g.photo);
      if (photo) { const img = document.createElement('img'); img.src = photo; img.alt = ''; img.loading = 'lazy'; img.onerror = () => img.remove(); cover.append(img); }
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
      if (/^data:image\//i.test(photo)) { const img = document.createElement('img'); img.src = photo; img.alt = 'Foto do grupo'; cover.append(img); }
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
      window.fabiLastSubmission = { kind: invite.type, name, free: body.requestFree, autoPublished: Boolean(data.autoPublished), status: data.status || '', existing: Boolean(data.existing) };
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
  function cartaoCampeao(row, rotulo) {
    const article = el('article', 'fg53-card');
    if (!row) {
      const body = el('div', 'fg53-card-body');
      body.append(el('span', 'fg53-kicker', rotulo), el('h3', '', 'Sem líder ainda'), el('p', '', 'Ninguém assumiu a liderança hoje.'));
      article.append(body);
      return article;
    }
    // Resolve a linha para o grupo do catálogo: só o id do catálogo (24 hex)
    // abre no /r/; o JID do ranking não resolve nem no proxy nem no backend.
    const g = adaptarLinhaRanking(row, rotulo);
    const media = el('div', 'fg53-card-media');
    const foto = safeUrl(g.photo);
    if (foto) {
      const img = document.createElement('img');
      img.src = foto; img.alt = 'Foto de ' + (g.name || 'comunidade'); img.loading = 'lazy'; img.decoding = 'async'; img.referrerPolicy = 'no-referrer';
      img.onerror = () => { img.remove(); media.prepend(el('div', 'fg53-card-fallback', iniciaisCampeao(g.name))); };
      media.append(img);
    } else media.append(el('div', 'fg53-card-fallback', iniciaisCampeao(g.name)));
    media.append(el('span', 'fg53-card-cat', g.category || 'Comunidade'));
    const flags = el('div', 'fg53-card-flags');
    flags.append(el('span', 'fg53-vip', row.posicao === 1 ? '#1 ' + (rotulo.includes('ATIVO') ? '🔥' : '💎') : '#' + row.posicao));
    media.append(flags);
    article.append(media);
    const body = el('div', 'fg53-card-body');
    body.append(el('span', 'fg53-kicker', rotulo));
    const titulo = el('h3', '');
    const linkNome = document.createElement('a');
    linkNome.href = '#'; linkNome.textContent = g.name || 'Comunidade'; linkNome.style.color = 'inherit'; linkNome.style.textDecoration = 'none';
    linkNome.addEventListener('click', ev => { ev.preventDefault(); abrirCampeao(row); });
    titulo.append(linkNome);
    body.append(titulo);
    const membros = Number(g.members || 0) > 0 ? '👥 ' + niceInt(g.members) + ' membros · ' : '';
    body.append(el('p', '', membros + textoTendencia(row)));
    article.append(body);
    const foot = el('div', 'fg53-card-foot');
    const entrar = document.createElement('a');
    if (g._rankOnly && g.link) { entrar.href = g.link; }
    else entrar.href = window.FabiGruposPublic?.joinUrl ? window.FabiGruposPublic.joinUrl({ id: g.id }, 'campeao-dia') : API + '/r/' + encodeURIComponent(g.id) + '?src=campeao-dia';
    entrar.target = '_blank'; entrar.rel = 'noopener noreferrer'; entrar.className = 'fg53-join'; entrar.innerHTML = 'Entrar no grupo <span aria-hidden="true">↗</span>';
    armarBotaoEntrar(entrar);
    const ver = document.createElement('button');
    ver.type = 'button'; ver.className = 'fg53-btn-detalhes'; ver.textContent = 'Detalhes'; ver.title = 'Ver detalhes'; ver.setAttribute('aria-label', 'Ver detalhes de ' + String(g.name || 'grupo'));
    ver.addEventListener('click', () => abrirCampeao(row));
    foot.append(entrar, ver);
    article.append(foot);
    const abrirSeNaoForBotao = (ev) => { if (!ev.target.closest('a,button')) abrirCampeao(row); };
    media.addEventListener('click', abrirSeNaoForBotao);
    body.addEventListener('click', abrirSeNaoForBotao);
    return article;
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
  function abrirCampeao(row) {
    if (!row) return;
    const g = adaptarLinhaRanking(row, 'detalhe');
    if (!g) return;
    if (g._rankOnly && g.link) window.open(g.link, '_blank', 'noopener,noreferrer');
    else if (window.FabiGruposPublic?.openDetails) window.FabiGruposPublic.openDetails(g.id, false, 'campeao-dia');
    else if (g.link) window.open(g.link, '_blank', 'noopener,noreferrer');
  }
  function renderCampeaoDia(ativos0, golds0, atualizadoEm) {
    const wrap = $('campeaoDiaCards');
    if (!wrap) return;
    wrap.replaceChildren(cartaoCampeao(ativos0, '🔥 MAIS ATIVO HOJE'), cartaoCampeao(golds0, '💎 MAIS RICO HOJE'));
    const periodo = $('campeaoDiaPeriodo');
    if (periodo) { periodo.textContent = 'Os líderes de hoje, atualizados em tempo real · o dia vira às 22h'; periodo.dataset.ok = '1'; }
    const atualizado = $('campeaoDiaAtualizado');
    if (atualizado) {
      const d = atualizadoEm ? new Date(atualizadoEm) : new Date();
      const hhmm = isNaN(d) ? null : d.toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });
      atualizado.textContent = hhmm ? 'Atualizado às ' + hhmm : 'Atualizado agora';
    }
  }
  // Último ranking do dia recebido (para re-renderizar o campeão quando o
  // catálogo carregar: a primeira renderização pode acontecer antes dele).
  let ultimoRankingDia = null;
  function reRenderCampeaoDia() {
    if (ultimoRankingDia) renderCampeaoDia(ultimoRankingDia.ativos, ultimoRankingDia.golds, ultimoRankingDia.atualizadoEm);
  }
  async function carregarCampeaoDia() {
    const section = $('campeao-dia');
    if (!section) return;
    try {
      const response = await fetch(API + '/live-ranking', { headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const data = await response.json();
      const ativos = Array.isArray(data.ativos) ? data.ativos : [];
      const golds = Array.isArray(data.golds) ? data.golds : [];
      if (!ativos.length && !golds.length) throw new Error('ranking vazio');
      ultimoRankingDia = { ativos: ativos[0] || null, golds: golds[0] || null, atualizadoEm: data.atualizadoEm };
      renderCampeaoDia(ultimoRankingDia.ativos, ultimoRankingDia.golds, ultimoRankingDia.atualizadoEm);
    } catch (_) {
      // Mantém o último conteúdo (ou o "Carregando…"); a próxima volta tenta de novo.
      const periodo = $('campeaoDiaPeriodo');
      if (periodo && !periodo.dataset.ok) periodo.textContent = 'O ranking do dia aparece aqui assim que a Fabi atualizar.';
    }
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
      img.src = url; img.alt = 'Foto de ' + (g.name || 'comunidade'); img.loading = 'lazy'; img.referrerPolicy = 'no-referrer';
      img.onerror = () => { img.remove(); foto.textContent = iniciaisCampeao(g.name); };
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
  function linhaTop10Pessoa(p) {
    const li = el('li', 'fg53-top10-linha' + (p.posicao === 1 ? ' is-ouro' : p.posicao === 2 ? ' is-prata' : p.posicao === 3 ? ' is-bronze' : ''));
    li.append(el('span', 'fg53-top10-pos', '#' + p.posicao));
    const foto = el('div', 'fg53-top10-foto');
    const url = safeUrl(p.foto);
    if (url) {
      const img = document.createElement('img');
      img.src = url; img.alt = 'Foto de ' + (p.nome || 'pessoa'); img.loading = 'lazy'; img.referrerPolicy = 'no-referrer';
      img.onerror = () => { img.remove(); foto.textContent = (p.inicial || iniciaisCampeao(p.nome)); };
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
  function cartaoPessoa(p) {
    const card = el('article', 'fg53-pessoa-card' + (p.posicao === 1 ? ' is-ouro' : p.posicao === 2 ? ' is-prata' : p.posicao === 3 ? ' is-bronze' : ''));
    card.append(el('span', 'fg53-pessoa-selo', (p.posicao === 1 ? '👑 ' : '') + '#' + p.posicao));
    const foto = el('div', 'fg53-pessoa-foto');
    const url = safeUrl(p.foto);
    if (url) {
      const img = document.createElement('img');
      img.src = url; img.alt = 'Foto de ' + (p.nome || 'pessoa'); img.loading = 'lazy'; img.referrerPolicy = 'no-referrer';
      img.onerror = () => { img.remove(); foto.textContent = (p.inicial || iniciaisCampeao(p.nome)); };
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
      trilho.replaceChildren(el('article', 'fg53-pessoa-card fg53-pessoa-vazio', 'O Top 10 de pessoas entra no ar depois do restart do bot.'));
      return;
    }
    if (!dados.pessoas.length) {
      trilho.replaceChildren(el('article', 'fg53-pessoa-card fg53-pessoa-vazio', 'Ainda não há Golds suficientes para montar o Top 10 de pessoas.'));
      return;
    }
    trilho.replaceChildren();
    for (const p of dados.pessoas.slice(0, 10)) trilho.append(cartaoPessoa(p));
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
        lista.append(el('li', 'fg53-top10-vazio', 'O Top 10 de pessoas entra no ar depois do restart do bot.'));
        return;
      }
      if (!dados.pessoas.length) { lista.append(el('li', 'fg53-top10-vazio', 'Ainda não há Golds suficientes para montar o Top 10 de pessoas.')); return; }
      for (const p of dados.pessoas.slice(0, 10)) lista.append(linhaTop10Pessoa(p));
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
    document.body.style.overflow = '';
  }
  function init() {
    bindDirectory(); bindPreview();
    // Campeão do dia: renderiza com o ranking que o loadLiveFeatured já
    // buscou (evento), busca direto na abertura e atualiza a cada 60s.
    window.addEventListener('fabi-live-ranking', (ev) => {
      const d = ev?.detail || {};
      ultimoRankingDia = { ativos: (d.ativos || [])[0] || null, golds: (d.golds || [])[0] || null, atualizadoEm: d.atualizadoEm };
      renderCampeaoDia(ultimoRankingDia.ativos, ultimoRankingDia.golds, ultimoRankingDia.atualizadoEm);
    });
    carregarCampeaoDia();
    setInterval(() => { carregarCampeaoDia(); carregarTopPessoas(); }, 60000);
    // Carrossel Top 10 pessoas: carrega na abertura e atualiza junto (60s).
    renderCarrosselPessoas();
    const trilho = $('carrosselPessoas');
    if (trilho) {
      trilho.addEventListener('scroll', atualizarCarrosselProgresso);
      let arrastando = false, inicioX = 0, inicioScroll = 0;
      trilho.addEventListener('pointerdown', (ev) => { arrastando = true; inicioX = ev.clientX || 0; inicioScroll = trilho.scrollLeft || 0; trilho.classList.add('pressionado'); });
      trilho.addEventListener('pointermove', (ev) => { if (!arrastando) return; trilho.scrollLeft = inicioScroll - ((ev.clientX || 0) - inicioX); });
      const soltar = () => { if (!arrastando) return; arrastando = false; trilho.classList.remove('pressionado'); atualizarCarrosselProgresso(); };
      trilho.addEventListener('pointerup', soltar);
      trilho.addEventListener('pointerleave', soltar);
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
    const tickContagem = () => { const n = $('campeaoDiaContagem'); if (n) n.textContent = textoContagem(); };
    tickContagem();
    setInterval(tickContagem, 1000);
    // Modal Top 10 do dia.
    const btnTop10 = $('btnVerTop10');
    if (btnTop10) btnTop10.addEventListener('click', abrirModalTop10);
    const abaA = $('abaTop10Ativos'), abaG = $('abaTop10Golds'), abaP = $('abaTop10Pessoas');
    if (abaA) abaA.addEventListener('click', () => trocarAbaTop10('ativos'));
    if (abaG) abaG.addEventListener('click', () => trocarAbaTop10('golds'));
    if (abaP) abaP.addEventListener('click', () => trocarAbaTop10('pessoas'));
    document.querySelectorAll('[data-fechar-top10]').forEach(n => n.addEventListener('click', fecharModalTop10));
    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') fecharModalTop10();
      const modal = $('modalTop10');
      if (modal && !modal.hidden && (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight')) {
        const ordem = ['ativos', 'golds', 'pessoas'];
        const i = ordem.indexOf(abaTop10Atual);
        const prox = ordem[(i + (ev.key === 'ArrowRight' ? 1 : ordem.length - 1)) % ordem.length];
        trocarAbaTop10(prox);
      }
    });
    const start = () => {
      const groups = window.FabiGruposPublic?.groups;
      if (Array.isArray(groups) && groups.length) { updateHero(groups); reRenderCampeaoDia(); }
      else setTimeout(start, 160);
    };
    start();
    // O V51 carrega os grupos de forma assíncrona; observa a contagem para atualizar os módulos.
    const total = $('totalGroups');
    if (total && 'MutationObserver' in window) {
      let last = '';
      new MutationObserver(() => {
        const value = total.textContent;
        if (value !== last && value && value !== '—') { last = value; const groups = window.FabiGruposPublic?.groups; if (Array.isArray(groups)) { updateHero(groups); reRenderCampeaoDia(); } }
      }).observe(total, { childList: true, characterData: true, subtree: true });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
